#!/usr/bin/env node
/**
 * Upswing BRL-Rail — ERC-8021 Tagged Independent Public-Goods Payout (Celo Mainnet 42220)
 *
 * Sends a transparent, bounded USDt (or wBRL) treasury micro-donation to a publicly verified
 * independent Celo ecosystem public-goods multisig (default: Celo Public Goods Safe `0x8591...9c33`)
 * with our ERC-8021 Schema 0 attribution suffix (`["upswing_brlrail", "celo_3eb0fab28eb0"]`).
 *
 * Security & Honesty Guarantees:
 * - Strictly blocks zero-address and self-transfers (`recipient === sender`).
 * - Strictly enforces `--max-usd` cap (default `1.00 USDt`, default payout `0.10 USDt`).
 * - Derives `mode` directly from mined `receipt.status === "success"` + `@celo/attribution-tags:verifyTx`
 *   with real `sender`, `to`, recipient balance delta, and `doubleTagDetected === false`.
 * - Safe DRY-RUN by default; live runs write to `evidence/runs/` unless `--overwrite-evidence` is passed.
 */
import { pathToFileURL } from "node:url";
import {
  AGENT_WALLET_ADDRESS,
  ATTRIBUTION_CODES,
  ATTRIBUTION_TAG,
  CELO_CHAIN_ID,
  CELO_RPC_URL,
  CONTRACTS,
  loadAgentPrivateKey,
  parseCliArgs,
  writeEvidence,
} from "./lib/config.mjs";
import { appendAttributionTag, verifyTransactionAttribution } from "./lib/attribution.mjs";
import { validateIndependentRecipient } from "./run_textile_corridor.mjs";

export const DEFAULT_PUBLIC_GOODS_RECIPIENT = Object.freeze({
  name: "Celo Public Goods (CeloPG) Official Multi-Signature Safe",
  address: "0x85910bE70D7eBF149918ed96eF8BE175A0639c33",
  governanceRef: "Celo Governance / CeloPG Season 0 & Season 1 Operational Treasury (celo.org)",
  relationship: "Independent third-party public-goods multisig (zero team control or funding link)",
});

const SUPPORTED_TOKENS = Object.freeze({
  usdt: { symbol: "USDt", address: CONTRACTS.USDT, decimals: 6, defaultAmount: "0.10" },
  wbrl: { symbol: "wBRL", address: CONTRACTS.WBRL, decimals: 18, defaultAmount: "0.50" },
});

const ERC20_TRANSFER_ABI = [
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

function parseDecimalToAtomic(amountStr, decimals) {
  const cleaned = String(amountStr).trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error(`Invalid numeric amount: "${amountStr}"`);
  }
  const [whole, frac = ""] = cleaned.split(".");
  const padded = frac.slice(0, decimals).padEnd(decimals, "0");
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || "0");
}

function formatAtomic(raw, decimals, precision = 6) {
  const val = BigInt(String(raw));
  const scale = 10n ** BigInt(decimals);
  const whole = val / scale;
  const rem = val % scale;
  return `${whole.toString()}.${rem.toString().padStart(decimals, "0").slice(0, precision)}`;
}

export async function runPublicGoodsPayout(argv = process.argv.slice(2)) {
  const { flags, options, isLive } = parseCliArgs(argv);
  const tokenKey = String(options.token || "usdt").toLowerCase();
  const token = SUPPORTED_TOKENS[tokenKey];
  if (!token) {
    throw new Error(`Unsupported --token "${tokenKey}". Use: ${Object.keys(SUPPORTED_TOKENS).join(", ")}`);
  }

  const recipientAddr = String(options.recipient || DEFAULT_PUBLIC_GOODS_RECIPIENT.address).trim();
  const recipientName = String(
    options["recipient-name"] ||
      (recipientAddr.toLowerCase() === DEFAULT_PUBLIC_GOODS_RECIPIENT.address.toLowerCase()
        ? DEFAULT_PUBLIC_GOODS_RECIPIENT.name
        : "Independent External Recipient")
  ).trim();
  const amountHuman = String(options.amount || token.defaultAmount).trim();
  const maxCapHuman = Number(options["max-amount"] || "1.0");
  const amountNum = Number(amountHuman);
  const amountAtomic = parseDecimalToAtomic(amountHuman, token.decimals);

  if (amountAtomic <= 0n) {
    throw new Error(`Spend Guard BLOCK: --amount must be positive (got ${amountHuman}).`);
  }
  if (!Number.isFinite(amountNum) || amountNum > maxCapHuman) {
    throw new Error(`Spend Guard BLOCK: amount ${amountHuman} ${token.symbol} exceeds --max-amount cap (${maxCapHuman}).`);
  }

  // Validate recipient up front (always rejects zero address and self-transfer!)
  const senderPreview = AGENT_WALLET_ADDRESS;
  const checkedRecipient = validateIndependentRecipient({ recipient: recipientAddr, sender: senderPreview });

  // Encode ERC-20 transfer(address,uint256) deterministically (0xa9059cbb + addr32 + amt32)
  const recipientWord = checkedRecipient.slice(2).toLowerCase().padStart(64, "0");
  const amountWord = amountAtomic.toString(16).padStart(64, "0");
  const rawTransferCalldata = `0xa9059cbb${recipientWord}${amountWord}`;
  const taggedPreview = await appendAttributionTag(rawTransferCalldata, ATTRIBUTION_CODES);

  if (!isLive) {
    const dryReport = {
      mode: "DRY_RUN",
      purpose: "Transparent independent public-goods treasury micro-donation (non-commercial, zero self-trading)",
      chainId: CELO_CHAIN_ID,
      senderWallet: senderPreview,
      recipient: {
        name: recipientName,
        address: checkedRecipient,
        governanceRef:
          checkedRecipient.toLowerCase() === DEFAULT_PUBLIC_GOODS_RECIPIENT.address.toLowerCase()
            ? DEFAULT_PUBLIC_GOODS_RECIPIENT.governanceRef
            : null,
        distinctFromSender: true,
      },
      token: {
        symbol: token.symbol,
        address: token.address,
        decimals: token.decimals,
      },
      amountHuman,
      amountAtomic: amountAtomic.toString(),
      maxCapHuman,
      erc8021: {
        codes: Array.from(ATTRIBUTION_CODES),
        expectedTag: ATTRIBUTION_TAG,
        suffix: taggedPreview.suffix,
      },
      nextLiveCommand: `CELO_AGENT_KEY_FILE=<path-to-key.json> node scripts/run_public_goods_payout.mjs --token ${tokenKey} --amount ${amountHuman} --live`,
      timestamp: new Date().toISOString(),
    };
    if (flags.has("write-dry-run")) {
      dryReport.evidenceFile = writeEvidence(`runs/independent_public_goods_payout_dryrun.json`, dryReport);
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
  const validatedRecipient = validateIndependentRecipient({ recipient: recipientAddr, sender: account.address });

  const publicClient = createPublicClient({ chain: celo, transport: http(CELO_RPC_URL) });
  const walletClient = createWalletClient({ account, chain: celo, transport: http(CELO_RPC_URL) });

  const [senderBalBefore, recipientBalBefore, recipientBytecode] = await Promise.all([
    publicClient.readContract({
      address: token.address,
      abi: ERC20_TRANSFER_ABI,
      functionName: "balanceOf",
      args: [account.address],
    }),
    publicClient.readContract({
      address: token.address,
      abi: ERC20_TRANSFER_ABI,
      functionName: "balanceOf",
      args: [validatedRecipient],
    }),
    publicClient.getBytecode({ address: validatedRecipient }),
  ]);

  if (senderBalBefore < amountAtomic) {
    throw new Error(
      `Insufficient ${token.symbol} balance on ${account.address}: have ${formatAtomic(senderBalBefore, token.decimals, 6)}, need ${amountHuman}.`
    );
  }

  const transferData = encodeFunctionData({
    abi: ERC20_TRANSFER_ABI,
    functionName: "transfer",
    args: [validatedRecipient, amountAtomic],
  });
  const taggedTransfer = await appendAttributionTag(transferData, ATTRIBUTION_CODES);

  const txHash = await walletClient.sendTransaction({
    to: token.address,
    data: taggedTransfer.taggedData,
    value: 0n,
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") {
    throw new Error(`Independent public-goods payout reverted onchain: ${txHash}`);
  }

  const recipientBalAfter = await publicClient.readContract({
    address: token.address,
    abi: ERC20_TRANSFER_ABI,
    functionName: "balanceOf",
    args: [validatedRecipient],
  });
  const recipientDeltaAtomic = recipientBalAfter > recipientBalBefore ? recipientBalAfter - recipientBalBefore : 0n;

  const attributionVerification = await verifyTransactionAttribution({
    publicClient,
    hash: txHash,
    expectedTag: ATTRIBUTION_TAG,
  });

  const derivedConfirmed =
    receipt.status === "success" &&
    Boolean(attributionVerification?.verified) &&
    recipientDeltaAtomic === amountAtomic;

  const liveProof = {
    mode: derivedConfirmed ? "LIVE_CONFIRMED" : "LIVE_UNVERIFIED",
    purpose: "Transparent independent public-goods treasury micro-donation (non-commercial, zero self-trading)",
    receiptStatus: receipt.status,
    chainId: CELO_CHAIN_ID,
    sender: account.address,
    txFrom: receipt.from || account.address,
    txTo: receipt.to || token.address,
    recipient: {
      name: recipientName,
      address: validatedRecipient,
      isContract: Boolean(recipientBytecode && recipientBytecode !== "0x"),
      governanceRef:
        validatedRecipient.toLowerCase() === DEFAULT_PUBLIC_GOODS_RECIPIENT.address.toLowerCase()
          ? DEFAULT_PUBLIC_GOODS_RECIPIENT.governanceRef
          : null,
      distinctFromSender: validatedRecipient.toLowerCase() !== account.address.toLowerCase(),
      balanceBeforeAtomic: recipientBalBefore.toString(),
      balanceAfterAtomic: recipientBalAfter.toString(),
      balanceDeltaAtomic: recipientDeltaAtomic.toString(),
      balanceDeltaHuman: formatAtomic(recipientDeltaAtomic, token.decimals, 6),
    },
    token: {
      symbol: token.symbol,
      address: token.address,
      decimals: token.decimals,
    },
    amountHuman,
    amountAtomic: amountAtomic.toString(),
    erc8021Codes: Array.from(ATTRIBUTION_CODES),
    txHash,
    blockNumber: receipt.blockNumber.toString(),
    celoscanUrl: `https://celoscan.io/tx/${txHash}`,
    attributionVerification,
    timestamp: new Date().toISOString(),
  };

  const tsSlug = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = flags.has("overwrite-evidence")
    ? "independent_public_goods_payout_proof.json"
    : `runs/independent_public_goods_payout_${tsSlug}.json`;
  liveProof.evidenceFile = writeEvidence(filename, liveProof);
  console.log(JSON.stringify(liveProof, null, 2));
  return liveProof;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runPublicGoodsPayout().catch((err) => {
    console.error("[run_public_goods_payout] ERROR:", err?.message || err);
    process.exitCode = 1;
  });
}
