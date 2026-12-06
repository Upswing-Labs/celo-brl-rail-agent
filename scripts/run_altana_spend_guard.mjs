#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Altana Smart Agentic Wallet Zero-Ruin Spend Guard Lifecycle
 * (Celo Mainnet 42220 — Loops House Track 2: Altana Smart Agentic Wallets)
 *
 * Full lifecycle implemented with `@altananetwork/sdk@^1.2.0`:
 *   1. Initialize `createClient({ chains: [CELO], appCode: ["upswing_brlrail", "celo_3eb0fab28eb0"] })`
 *   2. Query live Altana KeyStoreController `getRegistrationFeeInWei()` on Celo Mainnet
 *   3. Admin creates/loads EIP-7702 Smart Agentic Wallet + grants scoped Session Key:
 *      - Strict daily spend caps (`5.00 USDt`, `30 wBRL`, `0.50 CELO`)
 *      - Strict contract allowlist (`LimitOrderReactor`, `VaultOrderExecutor`, `Permit2`, `USDt`, `wBRL`)
 *      - Time-bounded UTC expiry (`24h` or `7d`) + `register: true` (KeyStore `0x83b3...d27c`)
 *   4. Agent executes an in-cap allowlisted action strictly using Session Key (never Admin Key)
 *   5. Admin triggers 1-tx emergency Kill-Switch: `revokeSession()`
 *   6. Agent attempts post-revoke spend -> PROVES ONCHAIN REJECTION (`status !== "CONFIRMED"`)!
 *
 * Safe DRY-RUN by default. Pass `--live` with `CELO_AGENT_KEY_FILE` (or `CELO_AGENT_PRIVATE_KEY`)
 * once the wallet holds sufficient CELO (~17.2 CELO for KeyStore registration + gas).
 */
import { pathToFileURL } from "node:url";
import {
  AGENT_WALLET_ADDRESS,
  APP_CODE,
  ATTRIBUTION_TAG,
  CELO_CHAIN_ID,
  CELO_RPC_URL,
  CONTRACTS,
  WORKER_URL,
  loadAgentPrivateKey,
  parseCliArgs,
  safeJsonStringify,
  writeEvidence,
} from "./lib/config.mjs";

const KEYSTORE_CONTROLLER_ABI = [
  {
    name: "getRegistrationFeeInWei",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
];

export function classifyPostRevokeError(err) {
  const message = String(err?.message || err || "");
  const code = err?.code || null;
  const isRevokeOrKeyRejection =
    /key\s*hash\s+0x[0-9a-f]+\s+is\s+unknown|revoked|session.*(invalid|expired|revoked)|invalid\s+session|unauthorized\s+session|not\s+a\s+valid\s+key/i.test(
      message
    ) || /SESSION_REVOKED|KEY_UNKNOWN|UNAUTHORIZED/i.test(String(code || ""));
  return {
    blockedAsExpected: isRevokeOrKeyRejection,
    errorClass: isRevokeOrKeyRejection ? "session_revoked_or_unknown_key" : "network_or_unexpected_error",
    threwError: true,
    errorCode: code,
    message,
  };
}

export function buildZeroRuinSessionPermissions({
  usdtDailyLimit = 5_000_000n, // 5.00 USDt (6 dec)
  wbrlDailyLimit = 30_000_000_000_000_000_000n, // 30 wBRL (18 dec)
  celoDailyLimit = 500_000_000_000_000_000n, // 0.50 CELO (18 dec)
} = {}) {
  return {
    calls: [
      { to: CONTRACTS.USDT, signature: "approve(address,uint256)" },
      { to: CONTRACTS.USDT, signature: "transfer(address,uint256)" },
      { to: CONTRACTS.WBRL, signature: "approve(address,uint256)" },
      { to: CONTRACTS.WBRL, signature: "transfer(address,uint256)" },
      { to: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR },
      { to: CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR },
      { to: CONTRACTS.PERMIT2 },
    ],
    spend: [
      { token: CONTRACTS.USDT, limit: usdtDailyLimit, period: "day" },
      { token: CONTRACTS.WBRL, limit: wbrlDailyLimit, period: "day" },
      { limit: celoDailyLimit, period: "day" },
    ],
  };
}

async function readLiveKeyStoreFeeWei() {
  try {
    // Selector for getRegistrationFeeInWei() = 0x878c6d97
    const res = await fetch(CELO_RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_call",
        params: [{ to: CONTRACTS.ALTANA_KEYSTORE_CONTROLLER, data: "0x878c6d97" }, "latest"],
      }),
    });
    const json = await res.json();
    if (json?.result && /^0x[0-9a-fA-F]+$/.test(json.result)) {
      return BigInt(json.result);
    }
  } catch {
    // ignore offline/network error in dry-run
  }
  return null;
}

function weiToCeloString(wei) {
  if (wei === null || wei === undefined) return "unknown";
  const whole = wei / 10n ** 18n;
  const frac = ((wei % 10n ** 18n) * 10000n) / 10n ** 18n;
  return `${whole.toString()}.${frac.toString().padStart(4, "0")}`;
}

export async function runAltanaSpendGuard(argv = process.argv.slice(2)) {
  const { flags, options, isLive } = parseCliArgs(argv);
  const ttlHours = Number(options["ttl-hours"] || "24");
  const expiry = Math.floor(Date.now() / 1000) + Math.max(1, ttlHours) * 3600;
  const permissions = buildZeroRuinSessionPermissions();
  const liveFeeWei = await readLiveKeyStoreFeeWei();

  if (!isLive) {
    const dryReport = {
      mode: "DRY_RUN",
      chainId: CELO_CHAIN_ID,
      appCode: [APP_CODE, ATTRIBUTION_TAG],
      expectedAdminWallet: AGENT_WALLET_ADDRESS,
      altanaContracts: {
        keyStore: CONTRACTS.ALTANA_KEYSTORE,
        keyStoreController: CONTRACTS.ALTANA_KEYSTORE_CONTROLLER,
        orchestrator: CONTRACTS.ALTANA_ORCHESTRATOR,
      },
      liveKeyStoreRegistrationFee: {
        perKeyWei: liveFeeWei ? liveFeeWei.toString() : "unavailable_offline",
        perKeyCelo: weiToCeloString(liveFeeWei),
        firstGrantTwoKeysCelo: liveFeeWei ? weiToCeloString(liveFeeWei * 2n) : "unavailable_offline",
      },
      zeroRuinSessionPolicy: {
        expiryUnix: expiry,
        expiryIso: new Date(expiry * 1000).toISOString(),
        registerOnKeyStore: true,
        permissions,
      },
      lifecycleStagesPlanned: [
        "1. createClient({ chains: [CELO], appCode: ['upswing_brlrail', 'celo_3eb0fab28eb0'] })",
        "2. admin.grantSession({ permissions, expiry, register: true, x402Tokens: [USDT] })",
        "3. agent.execute(in-cap allowlisted zero-value USDT approve check strictly with session key)",
        "4. admin.revokeSession({ wallet, signer: admin, session }) — 1-tx emergency kill-switch",
        "5. agent.execute(post-revoke USDT transfer attempt) -> MUST FAIL / REVERT ONCHAIN!",
      ],
      nextLiveCommand:
        "CELO_AGENT_KEY_FILE=<path-to-key.json> node scripts/run_altana_spend_guard.mjs --live",
      timestamp: new Date().toISOString(),
    };
    if (flags.has("write-dry-run")) {
      const evidenceFile = writeEvidence("runs/altana_spend_guard_dryrun.json", dryReport);
      dryReport.evidenceFile = evidenceFile;
    }
    console.log(safeJsonStringify(dryReport));
    return dryReport;
  }

  // LIVE EXECUTION PATH (Celo Mainnet 42220)
  const {
    createClient,
    CELO,
    signerFromPrivateKey,
    serializeSession,
    deserializeSession,
  } = await import("@altananetwork/sdk");
  const { encodeFunctionData, erc20Abi, createPublicClient, http } = await import("viem");
  const { celo } = await import("viem/chains");
  const { generatePrivateKey } = await import("viem/accounts");

  const { privateKey: adminPrivateKey } = loadAgentPrivateKey({ required: true });
  const admin = signerFromPrivateKey(adminPrivateKey);

  const client = createClient({
    chains: [CELO],
    appCode: [APP_CODE, ATTRIBUTION_TAG],
    agentIdentity: {
      name: "Upswing BRL-Rail Agent",
      description:
        "Non-custodial Brazilian Real (wBRL) cross-border remittance & FX corridor agent guarded by Altana Zero-Ruin session caps.",
      image: `${WORKER_URL}/icon.svg`,
      endpoint: WORKER_URL,
    },
  });

  const wallet = await client.createWallet({ signer: admin });
  const sessionPrivateKey = generatePrivateKey();
  const sessionSigner = signerFromPrivateKey(sessionPrivateKey);

  // Step 1: Quote exact CELO cost before broadcasting
  const grantQuote = await client.quoteGrantSession({
    wallet,
    signer: admin,
    sessionSigner,
    permissions,
    expiry,
    register: true,
    x402Tokens: [CONTRACTS.USDT],
    feeToken: [CONTRACTS.USDT],
  });

  // Step 2: Grant scoped session key onchain (Account + KeyStore 0x83b3...d27c)
  const granted = await client.grantSession({
    wallet,
    signer: admin,
    sessionSigner,
    permissions,
    expiry,
    register: true,
    x402Tokens: [CONTRACTS.USDT],
    feeToken: [CONTRACTS.USDT],
  });

  // Serialize metadata cleanly (NEVER serialize private key with session metadata!)
  const serializedSession = serializeSession(granted);
  const agentSession = deserializeSession(serializedSession, signerFromPrivateKey(sessionPrivateKey));

  // Step 3: Agent executes an in-cap, allowlisted call strictly with session key
  // Safe zero-spend allowlisted call: approve(LimitOrderReactor, 0n) proves session key works within allowlist
  const inCapCallData = encodeFunctionData({
    abi: erc20Abi,
    functionName: "approve",
    args: [CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR, 0n],
  });
  const inCapExecution = await client.execute({
    session: agentSession,
    calls: [{ to: CONTRACTS.USDT, data: inCapCallData, value: 0n }],
    feeToken: [CONTRACTS.USDT],
  });

  // Step 4: Admin triggers 1-tx Emergency Kill-Switch (`revokeSession`)
  const revokeResult = await client.revokeSession({
    wallet,
    signer: admin,
    session: granted,
  });

  // Step 5: Post-Revoke Proof — agent attempts another allowlisted spend -> MUST FAIL / BE STOPPED!
  const postRevokeCallData = encodeFunctionData({
    abi: erc20Abi,
    functionName: "transfer",
    args: [wallet.address, 1000n],
  });

  let postRevokeOutcome;
  try {
    const attempt = await client.execute({
      session: agentSession,
      calls: [{ to: CONTRACTS.USDT, data: postRevokeCallData, value: 0n }],
    });
    postRevokeOutcome = {
      blockedAsExpected: attempt.status !== "CONFIRMED",
      status: attempt.status,
      statusCode: attempt.statusCode ?? null,
      callsId: attempt.callsId ?? null,
    };
  } catch (err) {
    postRevokeOutcome = classifyPostRevokeError(err);
  }

  // Optional sanity read of KeyStore controller fee for telemetry
  const publicClient = createPublicClient({ chain: celo, transport: http(CELO_RPC_URL) });
  const keyStoreFeeWei = await publicClient
    .readContract({
      address: CONTRACTS.ALTANA_KEYSTORE_CONTROLLER,
      abi: KEYSTORE_CONTROLLER_ABI,
      functionName: "getRegistrationFeeInWei",
    })
    .catch(() => liveFeeWei);

  const liveProof = {
    mode: "LIVE_CONFIRMED",
    chainId: CELO_CHAIN_ID,
    walletAddress: wallet.address,
    appCode: [APP_CODE, ATTRIBUTION_TAG],
    keyStoreFeeCelo: weiToCeloString(keyStoreFeeWei),
    grantQuoteBalances: grantQuote?.balances || null,
    grantSession: {
      txHash: granted.transactionHash || null,
      keyId: granted.keyId || null,
      expiryUnix: expiry,
      celoscanUrl: granted.transactionHash ? `https://celoscan.io/tx/${granted.transactionHash}` : null,
    },
    inCapAgentExecution: {
      status: inCapExecution.status,
      statusCode: inCapExecution.statusCode ?? null,
      txHash: inCapExecution.transactionHash || null,
      celoscanUrl: inCapExecution.transactionHash ? `https://celoscan.io/tx/${inCapExecution.transactionHash}` : null,
    },
    killSwitchRevoke: {
      txHash: revokeResult.transactionHash || null,
      celoscanUrl: revokeResult.transactionHash ? `https://celoscan.io/tx/${revokeResult.transactionHash}` : null,
    },
    postRevokeAgentAttempt: postRevokeOutcome,
    altanaExplorerUrl: `https://explorer.altana.network/account/${wallet.address}`,
    timestamp: new Date().toISOString(),
  };

  const tsSlug = new Date().toISOString().replace(/[:.]/g, "-");
  const targetFilename = flags.has("overwrite-evidence")
    ? "altana_spend_guard_proof.json"
    : `runs/altana_spend_guard_${tsSlug}.json`;
  const evidenceFile = writeEvidence(targetFilename, liveProof);
  liveProof.evidenceFile = evidenceFile;
  console.log(safeJsonStringify(liveProof));
  return liveProof;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runAltanaSpendGuard().catch((err) => {
    console.error("[run_altana_spend_guard] ERROR:", err?.message || err);
    process.exitCode = 1;
  });
}
