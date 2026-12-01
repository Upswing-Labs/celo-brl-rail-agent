#!/usr/bin/env node
/**
 * Upswing BRL-Rail Textile FX Corridor Executor (Celo Mainnet 42220)
 * Supports `usdt-wbrl` (min 1.00 USDt / 1.05 round-trip), `wbrl-usdt`, and `usdt-celo` (min 0.10 USDt),
 * plus optional post-swap ERC-8021 tagged payout to an independent external recipient (`--recipient`).
 *
 * Security & Attribution Guarantees:
 * - Zero-Ruin Spend Guard: checks max USDt cap, min Textile floor, strict `quote.reactor === txSwap.to`
 *   parity against allowlisted Textile reactors (`LimitOrderReactor` & `VaultOrderExecutor`), AND strict
 *   approval target (`sellToken`) + decoded `approve(address,uint256)` spender/amount validation.
 * - Independent Payout Guard: `--recipient` rejects zero-address and self-transfer (`recipient === sender`).
 * - USDT Non-Zero Allowance Reset: resets non-zero allowance to 0 before approving takerPays.
 * - ERC-8021 Hygiene: sends `includeAttribution: false`, inspects Textile's returned `txSwap.data` for any
 *   upstream suffix, appends `["upswing_brlrail", "celo_3eb0fab28eb0"]` cleanly without double-tagging,
 *   and derives `mode` strictly from the mined receipt + `@celo/attribution-tags:verifyTx`.
 * - Non-Destructive Runs: DRY-RUN prints JSON without mutating `evidence/` unless `--write-dry-run` is set;
 *   `--live` writes timestamped runs to `evidence/runs/` unless `--overwrite-evidence` is explicitly set.
 */
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import {
  AGENT_WALLET_ADDRESS,
  ALLOWLISTED_TEXTILE_REACTORS,
  ALLOWLISTED_TEXTILE_SPENDERS,
  ATTRIBUTION_CODES,
  ATTRIBUTION_TAG,
  CELO_CHAIN_ID,
  CELO_RPC_URL,
  CONTRACTS,
  TEXTILE_API_BASE,
  loadAgentPrivateKey,
  parseCliArgs,
  writeEvidence,
} from "./lib/config.mjs";
import {
  appendAttributionTag,
  decodeAttributionSuffix,
  verifyTransactionAttribution,
} from "./lib/attribution.mjs";

const PAIRS = Object.freeze({
  "usdt-wbrl": {
    label: "USDt -> Ripio wBRL",
    sellToken: CONTRACTS.USDT,
    buyToken: CONTRACTS.WBRL,
    sellDecimals: 6,
    buyDecimals: 18,
    minSellAtomic: 1_000_000n, // 1.00 USDt hard floor
    defaultAmountHuman: "1.10",
  },
  "wbrl-usdt": {
    label: "Ripio wBRL -> USDt",
    sellToken: CONTRACTS.WBRL,
    buyToken: CONTRACTS.USDT,
    sellDecimals: 18,
    buyDecimals: 6,
    minSellAtomic: 5_500_000_000_000_000_000n, // ~5.5 wBRL (~$1.00 USDt floor)
    defaultAmountHuman: "6.00",
  },
  "usdt-celo": {
    label: "USDt -> CELO",
    sellToken: CONTRACTS.USDT,
    buyToken: CONTRACTS.CELO,
    sellDecimals: 6,
    buyDecimals: 18,
    minSellAtomic: 100_000n, // 0.10 USDt verified live floor
    defaultAmountHuman: "0.10",
  },
});

const ERC20_ABI = [
  {
    name: "allowance",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ type: "uint256" }],
  },
  {
    name: "approve",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ type: "bool" }],
  },
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    name: "transfer",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ type: "bool" }],
  },
];

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const ERC20_APPROVE_SELECTOR = "0x095ea7b3";

function isValidAddress(addr) {
  return typeof addr === "string" && /^0x[0-9a-fA-F]{40}$/.test(addr.trim());
}

/**
 * Validates that an optional external payout recipient is a valid non-zero EVM address
 * distinct from the sender/taker wallet (blocks self-transfers).
 */
export function validateIndependentRecipient({ recipient, sender }) {
  if (!isValidAddress(recipient)) {
    throw new Error(`Spend Guard BLOCK: invalid --recipient address "${recipient}".`);
  }
  const normalizedRecipient = recipient.trim().toLowerCase();
  if (normalizedRecipient === ZERO_ADDRESS) {
    throw new Error("Spend Guard BLOCK: --recipient cannot be the zero address.");
  }
  if (isValidAddress(sender) && normalizedRecipient === sender.trim().toLowerCase()) {
    throw new Error(
      `Spend Guard BLOCK: independent recipient (${recipient}) must differ from taker/sender wallet (${sender}).`
    );
  }
  return recipient.trim();
}

/**
 * Strictly validates Textile RFQ execution targets BEFORE signing or broadcasting:
 * 1. `txSwap.to` must be a valid allowlisted Textile reactor.
 * 2. If `quote.reactor` is present, it MUST exactly equal `txSwap.to`.
 * 3. `spender` (`quote.spender || txSwap.to`) MUST be in `ALLOWLISTED_TEXTILE_SPENDERS`.
 * 4. If `txApproval` is returned, `txApproval.to` MUST equal `sellToken`, selector MUST be
 *    ERC-20 `approve(address,uint256)` (`0x095ea7b3`), decoded spender MUST match `spender`
 *    and be allowlisted, and decoded amount MUST not exceed `maxCapAtomic`.
 * 5. `takerPays` MUST not exceed `maxCapAtomic` and `expiresAt` MUST leave >=5s buffer.
 */
export function validateTextileExecutionPlan({
  quote = {},
  txSwap,
  txApproval = null,
  sellToken,
  maxCapAtomic,
  fallbackSellAtomic = 0n,
  nowMs = Date.now(),
}) {
  if (!txSwap || !isValidAddress(txSwap.to) || typeof txSwap.data !== "string" || !txSwap.data.startsWith("0x")) {
    throw new Error("Spend Guard BLOCK: Textile RFQ response missing valid transactions.swap payload.");
  }
  const txSwapTo = txSwap.to.trim().toLowerCase();
  if (!ALLOWLISTED_TEXTILE_REACTORS.has(txSwapTo)) {
    throw new Error(`Spend Guard BLOCK: txSwap.to (${txSwap.to}) is not an allowlisted Textile reactor.`);
  }
  if (quote.reactor !== undefined && quote.reactor !== null && String(quote.reactor).trim() !== "") {
    if (!isValidAddress(String(quote.reactor))) {
      throw new Error(`Spend Guard BLOCK: invalid quote.reactor address "${quote.reactor}".`);
    }
    const quoteReactor = String(quote.reactor).trim().toLowerCase();
    if (quoteReactor !== txSwapTo) {
      throw new Error(
        `Spend Guard BLOCK: reactor mismatch — quote.reactor (${quote.reactor}) !== txSwap.to (${txSwap.to}).`
      );
    }
  }

  const rawSpender = quote.spender ? String(quote.spender).trim() : txSwap.to.trim();
  if (!isValidAddress(rawSpender)) {
    throw new Error(`Spend Guard BLOCK: invalid approval spender address "${rawSpender}".`);
  }
  const spender = rawSpender.toLowerCase();
  if (!ALLOWLISTED_TEXTILE_SPENDERS.has(spender)) {
    throw new Error(`Spend Guard BLOCK: approval spender (${rawSpender}) is not allowlisted.`);
  }

  const takerPays = BigInt(quote.takerPays ?? quote.sellAmount ?? fallbackSellAtomic);
  if (takerPays > maxCapAtomic) {
    throw new Error(`Spend Guard BLOCK: quote.takerPays (${takerPays}) exceeds cap (${maxCapAtomic}).`);
  }
  if (quote.expiresAt && nowMs >= Date.parse(quote.expiresAt) - 5_000) {
    throw new Error(`Quote expired or too close to expiry: ${quote.expiresAt}`);
  }

  const normalizedSellToken = String(sellToken || "").trim().toLowerCase();
  if (!isValidAddress(normalizedSellToken)) {
    throw new Error(`Spend Guard BLOCK: invalid sellToken address "${sellToken}".`);
  }

  let validatedApproval = null;
  if (txApproval) {
    if (!isValidAddress(txApproval.to)) {
      throw new Error(`Spend Guard BLOCK: invalid txApproval.to "${txApproval.to}".`);
    }
    if (txApproval.to.trim().toLowerCase() !== normalizedSellToken) {
      throw new Error(
        `Spend Guard BLOCK: txApproval.to (${txApproval.to}) !== sellToken (${sellToken}).`
      );
    }
    if (txApproval.data !== undefined && txApproval.data !== null) {
      const hex = String(txApproval.data).trim().toLowerCase();
      if (!/^0x[0-9a-f]{136}$/.test(hex) || !hex.startsWith(ERC20_APPROVE_SELECTOR)) {
        throw new Error(
          `Spend Guard BLOCK: txApproval.data is not standard ERC-20 approve(address,uint256).`
        );
      }
      const decodedSpender = `0x${hex.slice(34, 74)}`;
      const decodedAmount = BigInt(`0x${hex.slice(74, 138)}`);
      if (!ALLOWLISTED_TEXTILE_SPENDERS.has(decodedSpender) || decodedSpender !== spender) {
        throw new Error(
          `Spend Guard BLOCK: txApproval spender (${decodedSpender}) mismatch or not allowlisted (expected ${spender}).`
        );
      }
      if (decodedAmount > maxCapAtomic) {
        throw new Error(
          `Spend Guard BLOCK: txApproval amount (${decodedAmount}) exceeds cap (${maxCapAtomic}).`
        );
      }
      validatedApproval = {
        to: sellToken,
        spender: rawSpender,
        amountAtomic: decodedAmount,
        data: txApproval.data,
      };
    } else {
      validatedApproval = { to: sellToken, spender: rawSpender, amountAtomic: takerPays, data: null };
    }
  }

  const upstreamDecoded = decodeAttributionSuffix(txSwap.data);
  return {
    reactor: txSwap.to.trim(),
    txSwapTo: txSwap.to.trim(),
    spender: rawSpender,
    takerPays,
    approveTarget: sellToken,
    validatedApproval,
    textileReturnedSuffix: Boolean(upstreamDecoded),
    textileReturnedCodes: upstreamDecoded?.codes || [],
  };
}

function parseDecimalToAtomic(amountStr, decimals) {
  const cleaned = String(amountStr).trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error(`Invalid numeric amount: "${amountStr}"`);
  }
  const [whole, frac = ""] = cleaned.split(".");
  const paddedFrac = frac.slice(0, decimals).padEnd(decimals, "0");
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(paddedFrac || "0");
}

function formatAtomic(raw, decimals, precision = 6) {
  const val = BigInt(String(raw));
  const scale = 10n ** BigInt(decimals);
  const whole = val / scale;
  const rem = val % scale;
  return `${whole.toString()}.${rem.toString().padStart(decimals, "0").slice(0, precision)}`;
}

/**
 * Evaluates a corridor sell amount against `--max-usd` in USD terms (converting wBRL -> USD
 * via live Textile FX indicative buyAmount/levels when selling wBRL) and derives the exact
 * sell-token atomic spend cap for pre-broadcast validation.
 */
export function evaluateCorridorUsdCap({
  pairKey,
  amountHuman,
  maxCapUsd = 5.0,
  indicativeBuyAtomic = null,
  livePair = null,
}) {
  const pair = PAIRS[String(pairKey || "").toLowerCase()];
  if (!pair) {
    throw new Error(`Unsupported corridor pair "${pairKey}" for USD spend-cap check.`);
  }
  const amountNum = Number(amountHuman);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    throw new Error(`Spend Guard BLOCK: invalid positive sell amount "${amountHuman}".`);
  }

  let estimatedSellUsd;
  let maxCapSellAtomic;

  if (pair.sellToken.toLowerCase() === CONTRACTS.USDT.toLowerCase()) {
    estimatedSellUsd = amountNum;
    maxCapSellAtomic = parseDecimalToAtomic(String(maxCapUsd), pair.sellDecimals);
  } else if (pair.buyToken.toLowerCase() === CONTRACTS.USDT.toLowerCase()) {
    const buyAtomicBig = indicativeBuyAtomic ? BigInt(String(indicativeBuyAtomic)) : 0n;
    if (buyAtomicBig > 0n) {
      estimatedSellUsd = Number(formatAtomic(buyAtomicBig, pair.buyDecimals, 6));
    } else if (livePair?.levels?.[0]) {
      const top = livePair.levels[0];
      const topSell = Number(formatAtomic(top.sellAmount, pair.sellDecimals, 6));
      const topBuy = Number(formatAtomic(top.buyAmount, pair.buyDecimals, 6));
      estimatedSellUsd = topSell > 0 ? (amountNum * topBuy) / topSell : amountNum;
    } else {
      throw new Error(`Spend Guard BLOCK: unable to price ${pair.label} sell amount in USD.`);
    }
    const sellPerUsd = estimatedSellUsd > 0 ? amountNum / estimatedSellUsd : 5.6;
    const maxCapSellHuman = (maxCapUsd * sellPerUsd).toFixed(6);
    maxCapSellAtomic = parseDecimalToAtomic(maxCapSellHuman, pair.sellDecimals);
  } else {
    estimatedSellUsd = amountNum;
    maxCapSellAtomic = parseDecimalToAtomic(String(maxCapUsd), pair.sellDecimals);
  }

  if (estimatedSellUsd > maxCapUsd) {
    throw new Error(
      `Spend Guard BLOCK: ${amountHuman} (${pair.label}, ~$${estimatedSellUsd.toFixed(2)} USD) exceeds --max-usd cap ($${maxCapUsd}).`
    );
  }

  return {
    estimatedSellUsd: Number(estimatedSellUsd.toFixed(6)),
    maxCapUsd,
    maxCapSellAtomic,
  };
}

async function fetchJsonWithTimeout(url, init = {}, timeoutMs = 15_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { ok: res.ok, status: res.status, data: json };
  } finally {
    clearTimeout(timer);
  }
}

export async function runTextileCorridor(argv = process.argv.slice(2)) {
  const { flags, options, isLive } = parseCliArgs(argv);
  const pairKey = (options.pair || "usdt-wbrl").toLowerCase();
  const pair = PAIRS[pairKey];
  if (!pair) {
    throw new Error(`Unsupported --pair "${pairKey}". Use one of: ${Object.keys(PAIRS).join(", ")}`);
  }

  const amountHuman = options.amount || pair.defaultAmountHuman;
  const maxCapUsd = Number(options["max-usd"] || "5.0");
  const maxSlippageBps = Number(options["max-slippage-bps"] || "150");
  const sellAtomic = parseDecimalToAtomic(amountHuman, pair.sellDecimals);
  const rawRecipient = options.recipient ? String(options.recipient).trim() : null;
  const payoutAmountHuman = options["payout-amount"] ? String(options["payout-amount"]).trim() : null;

  // Zero-Ruin Spend Guard Pre-Flight
  const amountNum = Number(amountHuman);
  if (sellAtomic < pair.minSellAtomic) {
    throw new Error(
      `Spend Guard BLOCK: ${amountHuman} is below Textile FX minimum floor (${formatAtomic(pair.minSellAtomic, pair.sellDecimals, 2)}) for ${pair.label}.`
    );
  }
  if (pair.sellToken.toLowerCase() === CONTRACTS.USDT.toLowerCase() && amountNum > maxCapUsd) {
    throw new Error(`Spend Guard BLOCK: ${amountHuman} USDt exceeds --max-usd cap ($${maxCapUsd}).`);
  }
  if (rawRecipient && !isLive) {
    validateIndependentRecipient({ recipient: rawRecipient, sender: AGENT_WALLET_ADDRESS });
  }

  // 1. Fetch live Textile RFQ orderbook levels
  const levelsRes = await fetchJsonWithTimeout(
    `${TEXTILE_API_BASE}/v2/rfq/levels?chainId=${CELO_CHAIN_ID}`,
    { headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail/1.0" } },
    15_000
  );
  if (!levelsRes.ok) {
    throw new Error(`Textile /v2/rfq/levels returned HTTP ${levelsRes.status}`);
  }
  const pairsList = levelsRes.data?.data?.pairs || [];
  const livePair = pairsList.find(
    (p) =>
      p.sellToken?.toLowerCase() === pair.sellToken.toLowerCase() &&
      p.buyToken?.toLowerCase() === pair.buyToken.toLowerCase()
  );
  if (!livePair) {
    throw new Error(`Pair ${pair.label} not found in Textile live levels.`);
  }

  // 2. Fetch free indicative preview quote
  const previewRes = await fetchJsonWithTimeout(
    `${TEXTILE_API_BASE}/v2/rfq/preview`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "Upswing-BRL-Rail/1.0",
      },
      body: JSON.stringify({
        chainId: CELO_CHAIN_ID,
        sellToken: pair.sellToken,
        buyToken: pair.buyToken,
        sellAmount: sellAtomic.toString(),
      }),
    },
    15_000
  );

  const topLevel = livePair.levels?.[0];
  const indicativeBuyAtomic =
    previewRes.data?.data?.buyAmount ||
    previewRes.data?.buyAmount ||
    (topLevel
      ? ((BigInt(topLevel.buyAmount) * sellAtomic) / BigInt(topLevel.sellAmount)).toString()
      : "0");

  // Enforce USD spend cap across all pairs (converting wBRL -> USD via live Textile FX quote!)
  const usdCapCheck = evaluateCorridorUsdCap({
    pairKey,
    amountHuman,
    maxCapUsd,
    indicativeBuyAtomic,
    livePair,
  });

  // Compute simulated tagged calldata preview to verify ERC-8021 single-tag suffix
  const sampleSwapCalldata = "0x12345678";
  const taggedPreview = await appendAttributionTag(sampleSwapCalldata, ATTRIBUTION_CODES);

  if (!isLive) {
    const dryReport = {
      mode: "DRY_RUN",
      chainId: CELO_CHAIN_ID,
      pair: pairKey,
      label: pair.label,
      takerWallet: AGENT_WALLET_ADDRESS,
      sellToken: pair.sellToken,
      buyToken: pair.buyToken,
      sellAmountHuman: amountHuman,
      sellAmountAtomic: sellAtomic.toString(),
      indicativeBuyHuman: formatAtomic(indicativeBuyAtomic, pair.buyDecimals, 6),
      indicativeBuyAtomic: String(indicativeBuyAtomic),
      independentPayoutPlan: rawRecipient
        ? {
            recipient: rawRecipient,
            token: pair.buyToken,
            payoutAmountHuman: payoutAmountHuman || formatAtomic(indicativeBuyAtomic, pair.buyDecimals, 6),
            erc8021Tagged: true,
          }
        : null,
      textileLiveBounds: {
        minSellHuman: formatAtomic(livePair.minSellAmount, pair.sellDecimals, 4),
        maxSellHuman: formatAtomic(livePair.maxSellAmount, pair.sellDecimals, 2),
        levelsCount: livePair.levels?.length || 0,
      },
      spendGuard: {
        estimatedSellUsd: usdCapCheck.estimatedSellUsd,
        maxCapUsd,
        maxSlippageBps,
        allowlistedReactors: Array.from(ALLOWLISTED_TEXTILE_REACTORS),
        allowlistedSpenders: Array.from(ALLOWLISTED_TEXTILE_SPENDERS),
        includeAttributionFlag: false,
        appendedAttributionTag: ATTRIBUTION_TAG,
        erc8021Codes: Array.from(ATTRIBUTION_CODES),
        erc8021SuffixPreview: taggedPreview.suffix,
      },
      nextLiveCommand:
        `CELO_AGENT_KEY_FILE=<path-to-key.json> node scripts/run_textile_corridor.mjs --pair ${pairKey} --amount ${amountHuman}${rawRecipient ? ` --recipient ${rawRecipient}` : ""} --live`,
      timestamp: new Date().toISOString(),
    };
    if (flags.has("write-dry-run")) {
      const evidenceFile = writeEvidence(`runs/textile_corridor_${pairKey}_dryrun.json`, dryReport);
      dryReport.evidenceFile = evidenceFile;
    }
    console.log(JSON.stringify(dryReport, null, 2));
    return dryReport;
  }

  // LIVE EXECUTION PATH (Celo Mainnet 42220)
  const { createPublicClient, createWalletClient, encodeFunctionData, http } = await import("viem");
  const { celo } = await import("viem/chains");
  const { privateKeyToAccount } = await import("viem/accounts");

  const { privateKey } = loadAgentPrivateKey({ required: true });
  const account = privateKeyToAccount(privateKey);
  const validatedRecipient = rawRecipient
    ? validateIndependentRecipient({ recipient: rawRecipient, sender: account.address })
    : null;
  const publicClient = createPublicClient({ chain: celo, transport: http(CELO_RPC_URL) });
  const walletClient = createWalletClient({ account, chain: celo, transport: http(CELO_RPC_URL) });

  const sellBalance = await publicClient.readContract({
    address: pair.sellToken,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: [account.address],
  });
  if (sellBalance < sellAtomic) {
    throw new Error(
      `Insufficient sell-token balance on ${account.address}: have ${formatAtomic(sellBalance, pair.sellDecimals, 6)}, need ${amountHuman}.`
    );
  }

  // 3. Request firm RFQ quote (75s timeout per Textile FX spec; includeAttribution: false to avoid double-tagging!)
  const textileKey = (process.env.TEXTILE_API_KEY || "").trim();
  const rfqHeaders = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent": "Upswing-BRL-Rail/1.0",
  };
  const rfqBody = {
    chainId: CELO_CHAIN_ID,
    sellToken: pair.sellToken,
    buyToken: pair.buyToken,
    sellAmount: sellAtomic.toString(),
    taker: account.address,
    includeAttribution: false, // Request raw calldata so we append our ERC-8021 suffix cleanly once
  };
  const authMode = textileKey ? "api_key" : "eip191_taker_proof";
  if (textileKey) {
    rfqHeaders.Authorization = `Bearer ${textileKey}`;
  } else {
    // Permissionless EIP-191 TakerControl proof_of_control (Textile OpenAPI v2 spec)
    const nonce = `0x${randomBytes(32).toString("hex")}`;
    const issuedAt = Date.now();
    const proofMsg = [
      "Textile Taker Control",
      "Version: 1",
      "",
      "Sign to prove you control this wallet so Textile can request a firm",
      "quote for it. This does not approve any transfer, trade or allowance.",
      "",
      `Wallet: ${account.address.toLowerCase()}`,
      `Chain: ${CELO_CHAIN_ID}`,
      `Nonce: ${nonce.toLowerCase()}`,
      `Issued at: ${issuedAt}`,
    ].join("\n");
    const signature = await account.signMessage({ message: proofMsg });
    rfqBody.takerProof = { nonce, issuedAt, signature, scheme: "eip191" };
  }

  const rfqRes = await fetchJsonWithTimeout(
    `${TEXTILE_API_BASE}/v2/rfq/request`,
    {
      method: "POST",
      headers: rfqHeaders,
      body: JSON.stringify(rfqBody),
    },
    75_000
  );

  const rfqData = rfqRes.data?.data || rfqRes.data;
  if (!rfqRes.ok || rfqData?.status !== "quoted") {
    throw new Error(
      `Textile RFQ did not return quoted status (HTTP ${rfqRes.status}, status=${rfqData?.status || "unknown"}): ${JSON.stringify(rfqData).slice(0, 300)}`
    );
  }

  const quote = rfqData.quote || rfqData;
  const txSwap = rfqData.transactions?.swap || quote.transactions?.swap;
  const txApproval = rfqData.transactions?.approval || quote.transactions?.approval;
  const maxCapAtomic = usdCapCheck.maxCapSellAtomic;

  // Strict Zero-Ruin Reactor, Spender, Approval Target & Cap Verification
  const executionPlan = validateTextileExecutionPlan({
    quote,
    txSwap,
    txApproval,
    sellToken: pair.sellToken,
    maxCapAtomic,
    fallbackSellAtomic: sellAtomic,
  });
  const { spender, takerPays, approveTarget, validatedApproval } = executionPlan;
  const rfqResponseIncludeAttribution =
    rfqData.includeAttribution ?? quote.includeAttribution ?? null;

  // 4. Exact ERC-20 allowance check & non-zero reset to 0 before approving takerPays
  const currentAllowance = await publicClient.readContract({
    address: pair.sellToken,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: [account.address, spender],
  });

  const approvalTxHashes = [];
  if (currentAllowance < takerPays) {
    if (currentAllowance > 0n) {
      const resetData = encodeFunctionData({
        abi: ERC20_ABI,
        functionName: "approve",
        args: [spender, 0n],
      });
      const taggedReset = await appendAttributionTag(resetData, ATTRIBUTION_CODES);
      const resetHash = await walletClient.sendTransaction({
        to: approveTarget,
        data: taggedReset.taggedData,
        value: 0n,
      });
      const resetReceipt = await publicClient.waitForTransactionReceipt({ hash: resetHash });
      if (resetReceipt.status !== "success") {
        throw new Error(`ERC-20 allowance reset reverted onchain: ${resetHash}`);
      }
      approvalTxHashes.push(resetHash);
    }

    const approveData =
      validatedApproval?.data ||
      encodeFunctionData({
        abi: ERC20_ABI,
        functionName: "approve",
        args: [spender, takerPays],
      });
    const taggedApprove = await appendAttributionTag(approveData, ATTRIBUTION_CODES);
    const approveHash = await walletClient.sendTransaction({
      to: approveTarget,
      data: taggedApprove.taggedData,
      value: 0n,
    });
    const approveReceipt = await publicClient.waitForTransactionReceipt({ hash: approveHash });
    if (approveReceipt.status !== "success") {
      throw new Error(`ERC-20 approve reverted onchain: ${approveHash}`);
    }
    approvalTxHashes.push(approveHash);
  }

  // 5. Execute Textile swap verbatim with our single ERC-8021 Schema 0 suffix
  const buyBalanceBefore = validatedRecipient
    ? await publicClient.readContract({
        address: pair.buyToken,
        abi: ERC20_ABI,
        functionName: "balanceOf",
        args: [account.address],
      })
    : 0n;

  const taggedSwap = await appendAttributionTag(txSwap.data, ATTRIBUTION_CODES);
  const swapTxHash = await walletClient.sendTransaction({
    to: executionPlan.txSwapTo,
    data: taggedSwap.taggedData,
    value: BigInt(txSwap.value || 0),
  });
  const swapReceipt = await publicClient.waitForTransactionReceipt({ hash: swapTxHash });
  if (swapReceipt.status !== "success") {
    throw new Error(`Textile swap reverted onchain: ${swapTxHash}`);
  }

  // 6. Submit txHash to Textile for reconciliation
  const rfqId = rfqData.rfqId || quote.rfqId;
  if (rfqId) {
    const submitHeaders = { ...rfqHeaders };
    if (rfqData.claimToken) {
      submitHeaders["X-Rfq-Claim"] = rfqData.claimToken;
    }
    await fetchJsonWithTimeout(
      `${TEXTILE_API_BASE}/v2/rfq/${rfqId}/submit`,
      {
        method: "POST",
        headers: submitHeaders,
        body: JSON.stringify({ txHash: swapTxHash }),
      },
      15_000
    );
  }

  // 7. Post-broadcast ERC-8021 Attribution Self-Audit Gate
  const attributionVerification = await verifyTransactionAttribution({
    publicClient,
    hash: swapTxHash,
    expectedTag: ATTRIBUTION_TAG,
  });

  // 8. Optional post-swap ERC-8021 tagged payout to an independent external recipient
  let independentPayout = null;
  if (validatedRecipient) {
    const buyBalanceAfter = await publicClient.readContract({
      address: pair.buyToken,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [account.address],
    });
    const receivedAtomic = buyBalanceAfter > buyBalanceBefore ? buyBalanceAfter - buyBalanceBefore : 0n;
    const desiredPayoutAtomic = payoutAmountHuman
      ? parseDecimalToAtomic(payoutAmountHuman, pair.buyDecimals)
      : receivedAtomic;
    if (desiredPayoutAtomic <= 0n || desiredPayoutAtomic > buyBalanceAfter) {
      throw new Error(
        `Spend Guard BLOCK: invalid post-swap payout amount (${desiredPayoutAtomic}) for balance (${buyBalanceAfter}).`
      );
    }
    const transferData = encodeFunctionData({
      abi: ERC20_ABI,
      functionName: "transfer",
      args: [validatedRecipient, desiredPayoutAtomic],
    });
    const taggedTransfer = await appendAttributionTag(transferData, ATTRIBUTION_CODES);
    const payoutTxHash = await walletClient.sendTransaction({
      to: pair.buyToken,
      data: taggedTransfer.taggedData,
      value: 0n,
    });
    const payoutReceipt = await publicClient.waitForTransactionReceipt({ hash: payoutTxHash });
    const payoutAttribution = await verifyTransactionAttribution({
      publicClient,
      hash: payoutTxHash,
      expectedTag: ATTRIBUTION_TAG,
    });
    independentPayout = {
      recipient: validatedRecipient,
      token: pair.buyToken,
      amountAtomic: desiredPayoutAtomic.toString(),
      amountHuman: formatAtomic(desiredPayoutAtomic, pair.buyDecimals, 6),
      txHash: payoutTxHash,
      receiptStatus: payoutReceipt.status,
      blockNumber: payoutReceipt.blockNumber.toString(),
      celoscanUrl: `https://celoscan.io/tx/${payoutTxHash}`,
      attributionVerification: payoutAttribution,
    };
  }

  const derivedConfirmed =
    swapReceipt.status === "success" && Boolean(attributionVerification?.verified);

  const liveProof = {
    mode: derivedConfirmed ? "LIVE_CONFIRMED" : "LIVE_UNVERIFIED",
    receiptStatus: swapReceipt.status,
    chainId: CELO_CHAIN_ID,
    pair: pairKey,
    authMode,
    rfqId: rfqId || null,
    taker: account.address,
    txFrom: swapReceipt.from || account.address,
    txTo: swapReceipt.to || executionPlan.txSwapTo,
    reactor: executionPlan.reactor,
    spender,
    takerPaysAtomic: takerPays.toString(),
    buyAmountAtomic: String(quote.buyAmount || ""),
    rfqRequestIncludeAttribution: false,
    rfqResponseIncludeAttribution,
    textileReturnedSuffix: executionPlan.textileReturnedSuffix,
    erc8021Codes: Array.from(ATTRIBUTION_CODES),
    approvalTxHashes,
    swapTxHash,
    blockNumber: swapReceipt.blockNumber.toString(),
    celoscanUrl: `https://celoscan.io/tx/${swapTxHash}`,
    attributionVerification,
    independentPayout,
    timestamp: new Date().toISOString(),
  };

  const tsSlug = new Date().toISOString().replace(/[:.]/g, "-");
  const targetFilename = flags.has("overwrite-evidence")
    ? `textile_corridor_${pairKey}_proof.json`
    : `runs/textile_corridor_${pairKey}_${tsSlug}.json`;
  const evidenceFile = writeEvidence(targetFilename, liveProof);
  liveProof.evidenceFile = evidenceFile;
  console.log(JSON.stringify(liveProof, null, 2));
  return liveProof;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runTextileCorridor().catch((err) => {
    console.error("[run_textile_corridor] ERROR:", err?.message || err);
    process.exitCode = 1;
  });
}
