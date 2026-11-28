/**
 * Upswing BRL-Rail Agent — Cloudflare Worker ($0 Free Tier, Zero-Dependency ESM)
 * Celo Mainnet (chainId 42220) USDt <-> Ripio wBRL Corridor, Altana Zero-Ruin Spend Guard,
 * ERC-8004 Identity Metadata, ERC-8021 Attribution (celo_3eb0fab28eb0), and Native Celo x402 API.
 *
 * Built by Upswing Labs (https://github.com/Upswing-Labs/celo-brl-rail-agent)
 * ZERO private keys live on edge. Only optional `env.X402_API_KEY` secret for api.x402.celo.org.
 */

import {
  DEFAULT_CELO_RPC,
  DEFAULT_HUMAN_DAILY_QUOTA,
  SELF_API_BASE,
  SELF_CONTRACTS,
  SELF_HEADERS,
  SELF_SELECTORS,
  createSelfAgentService,
} from "./self_agent_id.mjs";
import { addressToAgentKey } from "./self_crypto.mjs";
import {
  AGENT_VAULT_ENDPOINTS,
  AGENT_VAULT_WEBHOOK_EVENTS,
  classifyAgentVaultToken,
  computeAgentVaultWebhookSignature,
  createAgentVaultTelemetryStore,
  validateAgentVaultAction,
  verifyAgentVaultWebhookSignature,
} from "./agent_vault.mjs";

export {
  AGENT_VAULT_ENDPOINTS,
  AGENT_VAULT_WEBHOOK_EVENTS,
  SELF_API_BASE,
  SELF_CONTRACTS,
  SELF_HEADERS,
  SELF_SELECTORS,
  classifyAgentVaultToken,
  computeAgentVaultWebhookSignature,
  validateAgentVaultAction,
  verifyAgentVaultWebhookSignature,
};

export const CELO_CHAIN_ID = 42220;
export const CELO_CAIP2 = "eip155:42220";
export const DEFAULT_PAY_TO = "0x4d9E88F9bA578d546cdb620219f8F519fF11B1c0";
export const DEFAULT_ATTRIBUTION_TAG = "celo_3eb0fab28eb0";
export const DEFAULT_ERC8004_AGENT_ID = 10154;
export const DEFAULT_PUBLIC_URL = "https://upswing-brlrail.upswing-labs.workers.dev";
export const DEFAULT_REPO_URL = "https://github.com/Upswing-Labs/celo-brl-rail-agent";
export const DEFAULT_FACILITATOR_URL = "https://api.x402.celo.org";
export const DEFAULT_TEXTILE_API = "https://api.textilecredit.com";

export const LIVE_MAINNET_PROOFS = Object.freeze({
  chainId: CELO_CHAIN_ID,
  network: CELO_CAIP2,
  attributionTag: DEFAULT_ATTRIBUTION_TAG,
  erc8004: {
    agentId: DEFAULT_ERC8004_AGENT_ID,
    txHash: "0x4a999d52f0f6b732605a7c3f4f8c15d5ec8bb2513d59a8a9c9e7642dd881f7a1",
    scanUrl: "https://8004scan.io/agents/celo/10154",
  },
  track1TextileCorridor: {
    status: "LIVE_CONFIRMED",
    usdtToWbrlTx: "0x3eefef659ce588a92c4ab341b87e786e95dd3aa78878e6d001dc5d6283614e45",
    usdtToWbrlBlock: 83991644,
    wbrlToUsdtTx: "0x5d1a7051d8538a1e8bfb269d814fa1b394bcd9c36ff447519a85ea6c5816a061",
    wbrlToUsdtBlock: 83991691,
    usdtToCeloTx: "0x07238caef267c696c2291b0d567c7d3d4ea17465cc92ce9412c7b67e8dbe42d9",
    usdtToCeloBlock: 83991795,
    roundTripSpreadUsd: 0.0018,
    erc8021VerifiedAllThree: true,
  },
  track2AltanaSmartWallet: {
    status: "LIVE_CONFIRMED",
    walletAddress: "0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7",
    explorerUrl: "https://explorer.altana.network/account/0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7",
    grantSessionTx: "0xf70a9c2f332892009f9b2ef5c31d887cccca9687404cd95609ba503169250401",
    inCapExecutionTx: "0x301b05e741ea8a45a834b573e7f7b21070baffa8463192f0cb5641be25b98109",
    killSwitchRevokeTx: "0xce2763f4ebf0be12c03b5435d95f269f4c19287fec21638f132535a7d4d68ae1",
    postRevokeBlocked: true,
  },
  track3SelfAgentId: {
    status: "LIVE_CONFIRMED",
    agentId: 231,
    agentAddress: "0xb2861B3C39B36174956415Ff12c0419cC072D0a0",
    judgeVerifyUrl: "https://agent-api.self.xyz/api/agent/info/42220/231",
    unverifiedHttpStatus: 403,
    verifiedDiscountPct: 60,
    x402SettlementTx: "0xa31c6d467146f22b2b568a20cdb896ee71f734003a8f0a077a777b0ac59e734f",
    x402SettlementBlock: 83992374,
    amountUsd: 0.002,
  },
  track4AgentVault: {
    status: "LIVE_CONFIRMED",
    walletHandle: "av_wallet_37qq8",
    targetLoginSite: "https://github.com/login",
    proxiedLoginFilledKinds: ["login_username", "login_password"],
    postFillEnclaveRedacted: true,
    postFillSnapshotBlockedCode: "sensitive_data_blocked",
    zeroRawLeaksConfirmed: true,
    x402SettlementTx: "0x252a2cdba8fd8547752fa7db894367da8f24c48fad27d85076504a4f90e30ede",
    x402AmountUsd: 0.005,
    overCapLimitBlockedHttp: 403,
    overCapLimitBlockedCode: "limit_reached",
    overCapLimitReason: "per_txn",
  },
});

export const SELF_VERIFIED_X402_PRICING = Object.freeze({
  discountPct: 60,
  usdtAtomic: "2000", // $0.002 USDt (vs $0.005 standard)
  wbrlAtomic: "12000000000000000", // 0.012 wBRL (vs 0.03 wBRL standard)
});

export const CONTRACTS = Object.freeze({
  USDT: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  WBRL: "0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0",
  USDC: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C",
  USAT: "0xD2ab3C9A02DBBAB236BfEC45D1d755DF4267F771",
  CELO: "0x471EcE3750Da237f93B8E339c536989b8978a438",
  ERC8004_IDENTITY: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
  ERC8004_REPUTATION: "0x8004BAa17C55a88189AE136b182e5fdA19dE9b63",
  SELF_AGENT_REGISTRY: SELF_CONTRACTS.REGISTRY,
  SELF_HUMAN_PROOF_PROVIDER: SELF_CONTRACTS.HUMAN_PROOF_PROVIDER,
  SELF_REPUTATION_REGISTRY: SELF_CONTRACTS.REPUTATION_REGISTRY,
  SELF_VALIDATION_REGISTRY: SELF_CONTRACTS.VALIDATION_REGISTRY,
  CELO_AGENT_VISA: SELF_CONTRACTS.CELO_AGENT_VISA,
  TEXTILE_LIMIT_ORDER_REACTOR: "0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3",
  TEXTILE_VAULT_ORDER_EXECUTOR: "0x01b006d5c687bde182aa36F542f1f014144742e2",
  TEXTILE_FEE_CONTROLLER: "0x356f4FBe18893997D2F893AE8860eD6060b4521d",
  PERMIT2: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
  ALTANA_KEYSTORE: "0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c",
  ALTANA_KEYSTORE_CONTROLLER: "0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6",
  ALTANA_ORCHESTRATOR: "0xaf140d0416a994aebb3fa6212b16ce6700f09751",
  ALTANA_ACCOUNT_IMPL: "0x4b5d20cd8a3927b500540d9bccddc27385c9fa79",
  CELO_X402_FACILITATOR_SIGNER: "0x0d74D5Cefd2e7F24E623330ebE3d8D4cB45fFB48",
});

// Celo 18-decimal fee-currency adapters MUST NEVER be used as ERC-20 transfer/swap/x402 tokens
export const BLOCKED_FEE_ADAPTERS = Object.freeze({
  "0x0e2a3e05bc9a16f5292a6170456a710cb89c6f72": "USDt 18-decimal Celo feeCurrency adapter (NOT ERC-20 USDt!)",
  "0x2f25deb3848c207fc8e0c34035b3ba7fc157602b": "USDC 18-decimal Celo feeCurrency adapter (NOT ERC-20 USDC!)",
  "0x0357ee22278c922e1d36cfe6b899269b161880c4": "USAt 18-decimal Celo feeCurrency adapter (NOT ERC-20 USAt!)",
});

export const ALLOWLISTED_CONTRACTS = Object.freeze({
  [CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR.toLowerCase()]: {
    name: "Textile LimitOrderReactor",
    address: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
    role: "Primary Textile FX RFQ settlement reactor (execute / executeBatch)",
  },
  [CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR.toLowerCase()]: {
    name: "Textile VaultOrderExecutor",
    address: CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR,
    role: "Textile Operator Vault fill() settlement executor",
  },
  [CONTRACTS.PERMIT2.toLowerCase()]: {
    name: "Uniswap Canonical Permit2",
    address: CONTRACTS.PERMIT2,
    role: "Signature transfer spender for Ripio wBRL x402 & Permit2 rails",
  },
  [CONTRACTS.USDT.toLowerCase()]: {
    name: "Tether USD (USDt, 6 dec)",
    address: CONTRACTS.USDT,
    role: "Primary USD corridor stablecoin (EIP-3009 + ERC-1271)",
  },
  [CONTRACTS.WBRL.toLowerCase()]: {
    name: "Ripio Real Brasileiro (wBRL, 18 dec)",
    address: CONTRACTS.WBRL,
    role: "Primary BRL corridor stablecoin (Permit2, EIP-712 name 'Real Brasileño')",
  },
  [CONTRACTS.USDC.toLowerCase()]: {
    name: "Circle USDC (6 dec)",
    address: CONTRACTS.USDC,
    role: "USD stablecoin (EIP-3009 + ERC-1271)",
  },
  [CONTRACTS.USAT.toLowerCase()]: {
    name: "Tether America USD (USAt, 6 dec)",
    address: CONTRACTS.USAT,
    role: "USD stablecoin (EIP-3009 + ERC-1271)",
  },
  [CONTRACTS.ALTANA_KEYSTORE.toLowerCase()]: {
    name: "Altana KeyStore",
    address: CONTRACTS.ALTANA_KEYSTORE,
    role: "Onchain session-key verification & revocation registry",
  },
  [CONTRACTS.ALTANA_ORCHESTRATOR.toLowerCase()]: {
    name: "Altana Orchestrator v0.5.5",
    address: CONTRACTS.ALTANA_ORCHESTRATOR,
    role: "EIP-7702 Smart Agentic Wallet intent execution relay",
  },
  [CONTRACTS.SELF_AGENT_REGISTRY.toLowerCase()]: {
    name: "Self Agent ID Registry (Soulbound Proof-of-Human)",
    address: CONTRACTS.SELF_AGENT_REGISTRY,
    role: "ZK passport proof-of-human verification registry on Celo Mainnet",
  },
});

export const X402_ASSETS = Object.freeze({
  USDT: {
    symbol: "USDt",
    asset: CONTRACTS.USDT,
    decimals: 6,
    amount: "5000", // $0.005 USDt
    extra: {
      name: "Tether USD",
      version: "1",
      assetTransferMethod: "eip3009",
    },
  },
  WBRL: {
    symbol: "wBRL",
    asset: CONTRACTS.WBRL,
    decimals: 18,
    amount: "30000000000000000", // 0.03 wBRL
    // CRITICAL: On-chain wBRL.name() is Spanish "Real Brasileño" (UTF-8 ñ), NOT "wBRL"
    extra: {
      name: "Real Brasileño",
      version: "1",
      assetTransferMethod: "permit2",
    },
  },
  USDC: {
    symbol: "USDC",
    asset: CONTRACTS.USDC,
    decimals: 6,
    amount: "5000", // $0.005 USDC
    extra: {
      name: "USDC",
      version: "2",
      assetTransferMethod: "eip3009",
    },
  },
  USAT: {
    symbol: "USAt",
    asset: CONTRACTS.USAT,
    decimals: 6,
    amount: "5000", // $0.005 USAt
    extra: {
      name: "Tether America USD",
      version: "1",
      assetTransferMethod: "eip3009",
    },
  },
});

// Fallback corridor snapshot used ONLY if live Textile RFQ upstream hiccups
const FALLBACK_CORRIDOR = Object.freeze({
  source: "cached_fallback",
  chainId: CELO_CHAIN_ID,
  asOf: "2026-11-26T20:20:00Z",
  textileTakerFeeBps: 2,
  usdtToWbrl: {
    sellToken: CONTRACTS.USDT,
    buyToken: CONTRACTS.WBRL,
    sellDecimals: 6,
    buyDecimals: 18,
    minSellAmount: "1000000",
    maxSellAmount: "7174363509",
    minSellHuman: 1.0,
    maxSellHuman: 7174.363509,
    effectiveRate: 5.735958,
    levels: [
      { sellHuman: 1.0, buyHuman: 5.735958, rate: 5.735958 },
      { sellHuman: 71.743635, buyHuman: 411.518109, rate: 5.735953 },
      { sellHuman: 358.718175, buyHuman: 2057.590524, rate: 5.735953 },
      { sellHuman: 1793.590877, buyHuman: 10284.476195, rate: 5.734015 },
      { sellHuman: 7174.363509, buyHuman: 41131.152754, rate: 5.733073 },
    ],
  },
  wbrlToUsdt: {
    sellToken: CONTRACTS.WBRL,
    buyToken: CONTRACTS.USDT,
    sellDecimals: 18,
    buyDecimals: 6,
    minSellAmount: "5733900000000000000",
    maxSellAmount: "95880864551762849430",
    minSellHuman: 5.7339,
    maxSellHuman: 95.880865,
    effectiveRate: 0.174208,
    impliedBrlPerUsd: 5.740249,
    levels: [
      { sellHuman: 5.7339, buyHuman: 0.998894, rate: 0.174208, impliedBrlPerUsd: 5.740249 },
      { sellHuman: 23.970216, buyHuman: 4.175815, rate: 0.174208, impliedBrlPerUsd: 5.740249 },
      { sellHuman: 95.880865, buyHuman: 16.698601, rate: 0.17416, impliedBrlPerUsd: 5.74185 },
    ],
  },
  usdtToCelo: {
    sellToken: CONTRACTS.USDT,
    buyToken: CONTRACTS.CELO,
    sellDecimals: 6,
    buyDecimals: 18,
    minSellAmount: "100000",
    maxSellAmount: "23433237576",
    minSellHuman: 0.1,
    maxSellHuman: 23433.237576,
    effectiveRate: 17.28,
    levels: [],
  },
  midRateBrlPerUsd: 5.738104,
  roundTripSpreadBps: 7.48,
  recommendedRoundTripMinUsdt: 1.05,
});

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="Upswing BRL-Rail Agent Logo">
  <defs>
    <radialGradient id="bg" cx="50%" cy="50%" r="65%">
      <stop offset="0%" stop-color="#131D30"/>
      <stop offset="100%" stop-color="#070B14"/>
    </radialGradient>
    <clipPath id="squircle"><rect x="28" y="28" width="456" height="456" rx="90"/></clipPath>
  </defs>
  <rect width="512" height="512" fill="#090D16"/>
  <rect x="28" y="28" width="456" height="456" rx="90" fill="url(#bg)"/>
  <g clip-path="url(#squircle)" stroke="#FFFFFF" stroke-opacity="0.06" stroke-width="1">
    <path d="M64 28V484M128 28V484M192 28V484M256 28V484M320 28V484M384 28V484M448 28V484"/>
    <path d="M28 64H484M28 128H484M28 192H484M28 256H484M28 320H484M28 384H484M28 448H484"/>
  </g>
  <rect x="28" y="28" width="456" height="456" rx="90" fill="none" stroke="#FCFF52" stroke-opacity="0.35" stroke-width="3"/>
  <rect x="34" y="34" width="444" height="444" rx="86" fill="none" stroke="#10B981" stroke-opacity="0.35" stroke-width="1.5"/>
  <circle cx="256" cy="256" r="151" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="1.5"/>
  <path d="M 88 201 A 176 176 0 0 1 430 232" fill="none" stroke="#FCFF52" stroke-width="11" stroke-linecap="round"/>
  <path d="M 424 311 A 176 176 0 0 1 82 280" fill="none" stroke="#10B981" stroke-width="11" stroke-linecap="round"/>
  <circle cx="88" cy="201" r="10" fill="#090D16" stroke="#FCFF52" stroke-width="4"/>
  <circle cx="430" cy="232" r="10" fill="#090D16" stroke="#FCFF52" stroke-width="4"/>
  <circle cx="424" cy="311" r="10" fill="#090D16" stroke="#10B981" stroke-width="4"/>
  <circle cx="82" cy="280" r="10" fill="#090D16" stroke="#10B981" stroke-width="4"/>
  <rect x="228" y="130" width="19" height="32" rx="7" fill="#FCFF52"/>
  <rect x="228" y="350" width="19" height="32" rx="7" fill="#10B981"/>
  <path d="M164 154h128a16 16 0 0 1 16 16v62a16 16 0 0 1-16 16H164v-28h116v-38H164z" fill="#FCFF52"/>
  <path d="M164 265h160a16 16 0 0 1 16 16v62a16 16 0 0 1-16 16H164v-28h148v-38H164z" fill="#10B981"/>
  <rect x="164" y="154" width="29" height="205" rx="10" fill="#F4F8FF"/>
  <path d="M323 214 L362 175" stroke="#FCFF52" stroke-width="14" stroke-linecap="round"/>
  <polygon points="371,166 332,166 371,205" fill="#FCFF52"/>
</svg>`;

export function utf8ToBase64(input) {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToUtf8(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function formatAtomicUnits(raw, decimals, precision = 6) {
  try {
    const val = BigInt(String(raw));
    const scale = 10n ** BigInt(decimals);
    const whole = val / scale;
    const rem = val % scale;
    const fracStr = rem.toString().padStart(decimals, "0").slice(0, precision);
    return Number(`${whole.toString()}.${fracStr}`);
  } catch {
    return 0;
  }
}

export function roundNum(n, digits = 6) {
  if (!Number.isFinite(n)) return 0;
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
}

export function buildCorsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-PAYMENT, PAYMENT-SIGNATURE, X-Payment-Signature, X-API-Key, x-self-agent-address, x-self-agent-signature, x-self-agent-timestamp, x-self-agent-keytype, x-self-agent-key, X-AgentPay-Signature",
    "Access-Control-Expose-Headers":
      "PAYMENT-REQUIRED, X-Payment-Required, PAYMENT-RESPONSE, X-Payment-Response, X-Upswing-Attribution, X-Self-Agent-Verified, X-Self-Agent-Id, X-Self-Discount-Applied, X-Self-Human-Quota-Remaining",
  };
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Upswing-Attribution": DEFAULT_ATTRIBUTION_TAG,
      ...buildCorsHeaders(),
      ...extraHeaders,
    },
  });
}

function resolveRuntimeConfig(env, requestUrl) {
  const origin = (env?.PUBLIC_BASE_URL || "").trim() || new URL(requestUrl).origin;
  const parsedAgentId = Number.parseInt(env?.ERC8004_AGENT_ID ?? String(DEFAULT_ERC8004_AGENT_ID), 10);
  const parsedSelfId = Number.parseInt(env?.SELF_AGENT_ID || "0", 10);
  const parsedSybil = Number.parseInt(env?.SELF_SYBIL_LIMIT || "0", 10);
  const parsedQuota = Number.parseInt(env?.SELF_DAILY_QUOTA_PER_HUMAN || String(DEFAULT_HUMAN_DAILY_QUOTA), 10);
  return {
    chainId: Number.parseInt(env?.CHAIN_ID || String(CELO_CHAIN_ID), 10) || CELO_CHAIN_ID,
    celoRpcUrl: (env?.CELO_RPC_URL || DEFAULT_CELO_RPC).trim(),
    payTo: (env?.PAY_TO_ADDRESS || DEFAULT_PAY_TO).trim(),
    attributionTag: (env?.ATTRIBUTION_TAG || DEFAULT_ATTRIBUTION_TAG).trim(),
    erc8004Registry: (env?.ERC8004_IDENTITY_REGISTRY || CONTRACTS.ERC8004_IDENTITY).trim(),
    erc8004Reputation: (env?.ERC8004_REPUTATION_REGISTRY || CONTRACTS.ERC8004_REPUTATION).trim(),
    erc8004AgentId: Number.isFinite(parsedAgentId) ? parsedAgentId : DEFAULT_ERC8004_AGENT_ID,
    selfAgentRegistry: (env?.SELF_AGENT_REGISTRY || CONTRACTS.SELF_AGENT_REGISTRY).trim(),
    selfHumanProofProvider: (env?.SELF_HUMAN_PROOF_PROVIDER || CONTRACTS.SELF_HUMAN_PROOF_PROVIDER).trim(),
    selfAgentId: Number.isFinite(parsedSelfId) && parsedSelfId > 0 ? parsedSelfId : 0,
    selfAgentAddress: (env?.SELF_AGENT_ADDRESS || "").trim(),
    selfSybilLimit: Number.isFinite(parsedSybil) && parsedSybil >= 0 ? parsedSybil : 0,
    selfDailyQuotaPerHuman: Number.isFinite(parsedQuota) && parsedQuota > 0 ? parsedQuota : DEFAULT_HUMAN_DAILY_QUOTA,
    agentVaultApiUrl: ((env?.AGENT_VAULT_API_URL || AGENT_VAULT_ENDPOINTS.API_URL).trim()).replace(/\/+$/, ""),
    agentVaultMcpUrl: (env?.AGENT_VAULT_MCP_URL || AGENT_VAULT_ENDPOINTS.MCP_URL).trim(),
    agentVaultTargetSite: (env?.AGENT_VAULT_TARGET_SITE || "https://github.com/login").trim(),
    agentVaultWebhookSecret: (env?.AGENT_VAULT_WEBHOOK_SECRET || "").trim(),
    agentVaultWalletAddress: (env?.AGENT_VAULT_WALLET_ADDRESS || "").trim(),
    facilitatorUrl: ((env?.X402_FACILITATOR_URL || DEFAULT_FACILITATOR_URL).trim()).replace(/\/+$/, ""),
    textileApiBase: ((env?.TEXTILE_API_BASE || DEFAULT_TEXTILE_API).trim()).replace(/\/+$/, ""),
    publicUrl: origin.replace(/\/+$/, ""),
    repoUrl: (env?.REPO_URL || DEFAULT_REPO_URL).trim(),
    x402ApiKey: (env?.X402_API_KEY || "").trim(),
  };
}

function parseTextilePair(pair, isReverse = false) {
  if (!pair) return null;
  const sellDec = Number(pair.sellDecimals ?? 6);
  const buyDec = Number(pair.buyDecimals ?? 18);
  const minSellHuman = formatAtomicUnits(pair.minSellAmount || "0", sellDec, 6);
  const maxSellHuman = formatAtomicUnits(pair.maxSellAmount || "0", sellDec, 6);
  const levels = (pair.levels || []).map((lvl) => {
    const sellHuman = formatAtomicUnits(lvl.sellAmount, sellDec, 6);
    const buyHuman = formatAtomicUnits(lvl.buyAmount, buyDec, 6);
    const rate = sellHuman > 0 ? roundNum(buyHuman / sellHuman, 6) : 0;
    const entry = {
      sellAmount: String(lvl.sellAmount),
      buyAmount: String(lvl.buyAmount),
      sellHuman,
      buyHuman,
      rate,
    };
    if (isReverse && buyHuman > 0) {
      entry.impliedBrlPerUsd = roundNum(sellHuman / buyHuman, 6);
    }
    return entry;
  });

  const top = levels[0];
  const effectiveRate = top ? top.rate : 0;
  const result = {
    sellToken: pair.sellToken,
    buyToken: pair.buyToken,
    sellDecimals: sellDec,
    buyDecimals: buyDec,
    minSellAmount: String(pair.minSellAmount || "0"),
    maxSellAmount: String(pair.maxSellAmount || "0"),
    minSellHuman,
    maxSellHuman,
    effectiveRate,
    levels,
  };
  if (isReverse && top?.impliedBrlPerUsd) {
    result.impliedBrlPerUsd = top.impliedBrlPerUsd;
  }
  return result;
}

export function interpolateCorridorOutput(levels, sellHuman, fallbackRate) {
  if (!Number.isFinite(sellHuman) || sellHuman <= 0) {
    return { outputHuman: 0, effectiveRate: fallbackRate, depthWarning: "invalid_amount" };
  }
  if (!Array.isArray(levels) || levels.length === 0) {
    return {
      outputHuman: roundNum(sellHuman * fallbackRate, 6),
      effectiveRate: roundNum(fallbackRate, 6),
      depthWarning: null,
    };
  }
  const sorted = [...levels].sort((a, b) => a.sellHuman - b.sellHuman);
  if (sellHuman <= sorted[0].sellHuman) {
    const rate = sorted[0].rate || fallbackRate;
    return {
      outputHuman: roundNum(sellHuman * rate, 6),
      effectiveRate: roundNum(rate, 6),
      depthWarning: sellHuman < sorted[0].sellHuman ? "below_min_rfq_size" : null,
    };
  }
  const last = sorted[sorted.length - 1];
  if (sellHuman >= last.sellHuman) {
    const rate = last.rate || fallbackRate;
    return {
      outputHuman: roundNum(sellHuman * rate, 6),
      effectiveRate: roundNum(rate, 6),
      depthWarning: sellHuman > last.sellHuman ? "exceeds_instant_rfq_depth" : null,
    };
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const lo = sorted[i];
    const hi = sorted[i + 1];
    if (sellHuman >= lo.sellHuman && sellHuman <= hi.sellHuman) {
      const span = hi.sellHuman - lo.sellHuman;
      const weight = span > 0 ? (sellHuman - lo.sellHuman) / span : 0;
      const rate = lo.rate + (hi.rate - lo.rate) * weight;
      return {
        outputHuman: roundNum(sellHuman * rate, 6),
        effectiveRate: roundNum(rate, 6),
        depthWarning: null,
      };
    }
  }
  return {
    outputHuman: roundNum(sellHuman * fallbackRate, 6),
    effectiveRate: roundNum(fallbackRate, 6),
    depthWarning: null,
  };
}

export function computeRemittanceComparison(amountUsd, corridor) {
  const amt = Math.max(0.01, Number(amountUsd) || 100);
  const fwd = corridor.usdtToWbrl;
  const quote = interpolateCorridorOutput(fwd.levels, amt, fwd.effectiveRate || 5.7359);
  const midRate = corridor.midRateBrlPerUsd || quote.effectiveRate;

  // Textile FX already folds 2 bps (0.02%) taker fee into buyAmount
  const textileFeeUsd = roundNum(amt * 0.0002, 6);
  const celoGasUsd = 0.0015;
  const netWbrl = quote.outputHuman;

  // Traditional Brazil wire / PayPal / legacy remittance benchmark: 4.5% total FX spread + wire + IOF
  const legacyFeePct = 0.045;
  const legacyNetBrl = roundNum(amt * midRate * (1 - legacyFeePct), 2);
  const savingsBrl = roundNum(netWbrl - legacyNetBrl, 2);
  const savingsUsd = midRate > 0 ? roundNum(savingsBrl / midRate, 2) : 0;
  const effectiveSpreadBps =
    midRate > 0 ? roundNum(((midRate - quote.effectiveRate) / midRate) * 10000, 2) : corridor.roundTripSpreadBps;

  return {
    amountUsd: roundNum(amt, 6),
    direction: "USDT_TO_WBRL",
    textileRateBrlPerUsd: quote.effectiveRate,
    midRateBrlPerUsd: roundNum(midRate, 6),
    effectiveSpreadBps: Math.max(0, effectiveSpreadBps),
    textileTakerFeeBps: 2,
    textileFeeUsd,
    estimatedCeloGasUsd: celoGasUsd,
    estimatedNetWbrl: netWbrl,
    legacyBankWireBenchmark: {
      assumedTotalCostPct: 4.5,
      estimatedNetBrl: legacyNetBrl,
      settlementTime: "1-3 business days",
    },
    upswingCeloRail: {
      estimatedNetBrl: roundNum(netWbrl, 2),
      settlementTime: "~2 seconds atomic (Celo 1s block + Ripio PIX off-ramp)",
      savingsBrl,
      savingsUsd,
    },
    minRfqSwapUsdt: fwd.minSellHuman || 1.0,
    recommendedRoundTripMinUsdt: corridor.recommendedRoundTripMinUsdt || 1.05,
    maxInstantDepthUsdt: fwd.maxSellHuman || 0,
    depthWarning: quote.depthWarning,
    ripioPixOfframpUrl: `https://ramp.ripio.com/?country=BR&chain=42220&token=WBRL&amount=${Math.max(1, Math.floor(netWbrl))}`,
    recommendedAction:
      amt < (fwd.minSellHuman || 1.0)
        ? "INCREASE_ABOVE_1_USDT_FLOOR"
        : quote.depthWarning === "exceeds_instant_rfq_depth"
          ? "SPLIT_ORDER_FOR_RFQ_DEPTH"
          : "EXECUTE_VIA_ALTANA_SESSION",
  };
}

export function buildX402Challenge({ resourceUrl, description, payTo, attributionTag, usdtAmount = "5000", wbrlAmount = "30000000000000000" }) {
  return {
    x402Version: 2,
    error: "Payment Required",
    resource: {
      url: resourceUrl,
      description,
      mimeType: "application/json",
    },
    accepts: [
      {
        scheme: "exact",
        network: CELO_CAIP2,
        amount: String(usdtAmount),
        maxAmountRequired: String(usdtAmount),
        asset: X402_ASSETS.USDT.asset,
        payTo,
        maxTimeoutSeconds: 300,
        extra: {
          ...X402_ASSETS.USDT.extra,
          symbol: "USDt",
          decimals: 6,
        },
      },
      {
        scheme: "exact",
        network: CELO_CAIP2,
        amount: String(wbrlAmount),
        maxAmountRequired: String(wbrlAmount),
        asset: X402_ASSETS.WBRL.asset,
        payTo,
        maxTimeoutSeconds: 300,
        extra: {
          ...X402_ASSETS.WBRL.extra,
          symbol: "wBRL",
          decimals: 18,
        },
      },
      {
        scheme: "exact",
        network: CELO_CAIP2,
        amount: String(usdtAmount),
        maxAmountRequired: String(usdtAmount),
        asset: X402_ASSETS.USDC.asset,
        payTo,
        maxTimeoutSeconds: 300,
        extra: {
          ...X402_ASSETS.USDC.extra,
          symbol: "USDC",
          decimals: 6,
        },
      },
      {
        scheme: "exact",
        network: CELO_CAIP2,
        amount: String(usdtAmount),
        maxAmountRequired: String(usdtAmount),
        asset: X402_ASSETS.USAT.asset,
        payTo,
        maxTimeoutSeconds: 300,
        extra: {
          ...X402_ASSETS.USAT.extra,
          symbol: "USAt",
          decimals: 6,
        },
      },
    ],
    extensions: {
      eip2612GasSponsoring: {
        info: {
          description: "The facilitator sponsors the EIP-2612 permit to Permit2.",
          version: "1",
        },
      },
      "builder-code": {
        info: {
          a: attributionTag,
        },
      },
    },
  };
}

export function buildAgentMetadata(cfg) {
  return {
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: "Upswing BRL-Rail Agent",
    description:
      "Non-custodial Brazilian Real (Ripio wBRL) <-> USDt cross-border remittance agent, live Textile FX corridor intelligence API, and Altana Smart Agentic Wallet Zero-Ruin Spend Guard on Celo Mainnet (chainId 42220).",
    image: `${cfg.publicUrl}/icon.svg`,
    active: true,
    x402Support: true,
    organization: "Upswing Labs",
    repository: cfg.repoUrl,
    payTo: cfg.payTo,
    chainId: cfg.chainId,
    network: CELO_CAIP2,
    attribution: {
      standard: "ERC-8021",
      schemaId: 0,
      code: cfg.attributionTag,
      appCodes: ["upswing_brlrail", cfg.attributionTag],
    },
    services: [
      {
        name: "web",
        endpoint: cfg.publicUrl,
      },
      {
        name: "x402",
        endpoint: `${cfg.publicUrl}/v1/x402/fx-quote`,
      },
      {
        name: "x402-guard",
        endpoint: `${cfg.publicUrl}/v1/x402/guard-check`,
      },
      {
        name: "x402-verified-human",
        endpoint: `${cfg.publicUrl}/v1/x402/verified-fx-quote`,
      },
      {
        name: "self-agent-id",
        endpoint: `${cfg.publicUrl}/self-agent`,
      },
      {
        name: "agent-vault",
        endpoint: `${cfg.publicUrl}/agent-vault`,
      },
      {
        name: "MCP",
        endpoint: `${cfg.publicUrl}/mcp`,
        version: "2025-06-18",
      },
      {
        name: "A2A",
        endpoint: `${cfg.publicUrl}/.well-known/agent-card.json`,
        version: "0.3.0",
      },
    ],
    endpoints: [
      {
        name: "Live Corridor Telemetry (Free)",
        method: "GET",
        url: `${cfg.publicUrl}/api/corridor/live`,
        pricing: "free",
      },
      {
        name: "Institutional BRL FX Corridor Quote (x402 — 60% discount with Self Agent ID)",
        method: "GET",
        url: `${cfg.publicUrl}/v1/x402/fx-quote`,
        pricing: "$0.005 USDt / 0.03 wBRL ($0.002 USDt / 0.012 wBRL for Self-verified agents)",
      },
      {
        name: "Self-Verified Human-Backed BRL FX Corridor Tier (Self Agent ID + x402)",
        method: "GET",
        url: `${cfg.publicUrl}/v1/x402/verified-fx-quote`,
        pricing: "$0.002 USDt / 0.012 wBRL (requires valid Self Agent ID proof on Celo Mainnet; per-human nullifier quota)",
      },
      {
        name: "Zero-Ruin Pre-Trade Contract & Spend Guard Check (x402)",
        method: "GET",
        url: `${cfg.publicUrl}/v1/x402/guard-check`,
        pricing: "$0.005 USDt / 0.03 wBRL",
      },
      {
        name: "Self Agent ID Live Proof-of-Human Status & Badge",
        method: "GET",
        url: `${cfg.publicUrl}/self-agent`,
        pricing: "free",
      },
      {
        name: "Agent Vault Zero-Credential Connector Status & Guardrail",
        method: "GET",
        url: `${cfg.publicUrl}/agent-vault`,
        pricing: "free",
      },
      {
        name: "Agent Vault Mock-Token & Spend-Rule Validator",
        method: "POST",
        url: `${cfg.publicUrl}/api/agent-vault/validate-tokens`,
        pricing: "free",
      },
      {
        name: "Agent Vault Signed Card Webhook Receiver (X-AgentPay-Signature)",
        method: "POST",
        url: `${cfg.publicUrl}/api/agent-vault/webhook`,
        pricing: "signed-webhook",
      },
      {
        name: "Health & Corridor Status",
        method: "GET",
        url: `${cfg.publicUrl}/health`,
        pricing: "free",
      },
    ],
    registrations: [
      {
        agentId: cfg.erc8004AgentId,
        agentRegistry: `eip155:${cfg.chainId}:${cfg.erc8004Registry}`,
      },
    ],
    supportedTrust: [
      "reputation",
      "altana-keystore-session-guard",
      "self-agent-id-zk-passport",
      "agent-vault-mock-token-proxy",
    ],
    selfAgentId: {
      registry: cfg.selfAgentRegistry,
      humanProofProvider: cfg.selfHumanProofProvider,
      reputationRegistry: CONTRACTS.SELF_REPUTATION_REGISTRY,
      validationRegistry: CONTRACTS.SELF_VALIDATION_REGISTRY,
      celoAgentVisa: CONTRACTS.CELO_AGENT_VISA,
      agentId: cfg.selfAgentId > 0 ? cfg.selfAgentId : null,
      status: cfg.selfAgentId > 0 ? "configured" : "pending_passport_scan",
      judgeVerifyUrl: cfg.selfAgentId > 0 ? `${SELF_API_BASE}/api/agent/info/${cfg.chainId}/${cfg.selfAgentId}` : null,
      verifiedEndpoint: `${cfg.publicUrl}/v1/x402/verified-fx-quote`,
      verifiedDiscountPct: SELF_VERIFIED_X402_PRICING.discountPct,
      perHumanDailySubsidizedQuota: cfg.selfDailyQuotaPerHuman,
    },
    agentVault: {
      mcpEndpoint: cfg.agentVaultMcpUrl,
      apiEndpoint: cfg.agentVaultApiUrl,
      proxyEndpoint: AGENT_VAULT_ENDPOINTS.PROXY_URL,
      targetSignInWebsite: cfg.agentVaultTargetSite,
      zeroCredentialExposure: true,
      walletRail: "Celo Mainnet x402 (USDC / USDt / USAt via Agent Vault pay_request)",
      statusEndpoint: `${cfg.publicUrl}/agent-vault`,
      validateEndpoint: `${cfg.publicUrl}/api/agent-vault/validate-tokens`,
      webhookEndpoint: `${cfg.publicUrl}/api/agent-vault/webhook`,
    },
    x402: {
      version: 2,
      facilitator: cfg.facilitatorUrl,
      network: CELO_CAIP2,
      payTo: cfg.payTo,
      extensions: ["eip2612GasSponsoring", "builder-code"],
      acceptedAssets: [
        {
          symbol: "USDt",
          asset: X402_ASSETS.USDT.asset,
          decimals: 6,
          priceAtomic: X402_ASSETS.USDT.amount,
          transferMethod: "eip3009",
          eip712Name: "Tether USD",
          eip712Version: "1",
        },
        {
          symbol: "wBRL",
          asset: X402_ASSETS.WBRL.asset,
          decimals: 18,
          priceAtomic: X402_ASSETS.WBRL.amount,
          transferMethod: "permit2",
          eip712Name: "Real Brasileño",
          eip712Version: "1",
          gasSponsoring: "eip2612GasSponsoring",
        },
        {
          symbol: "USDC",
          asset: X402_ASSETS.USDC.asset,
          decimals: 6,
          priceAtomic: X402_ASSETS.USDC.amount,
          transferMethod: "eip3009",
          eip712Name: "USDC",
          eip712Version: "2",
        },
        {
          symbol: "USAt",
          asset: X402_ASSETS.USAT.asset,
          decimals: 6,
          priceAtomic: X402_ASSETS.USAT.amount,
          transferMethod: "eip3009",
          eip712Name: "Tether America USD",
          eip712Version: "1",
        },
      ],
    },
  };
}

export function evaluateGuardCheck({
  targetContract,
  amountUsd = 10,
  dailyCapUsd = 50,
  maxSlippageBps = 75,
  roundTrip = false,
  corridor,
  selfAgentVerification = null,
}) {
  const normalizedTarget = (targetContract || CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR).trim();
  const targetLower = normalizedTarget.toLowerCase();
  const isValidHexAddress = /^0x[0-9a-f]{40}$/i.test(normalizedTarget);

  const checks = [];
  const riskFlags = [];

  if (!isValidHexAddress) {
    riskFlags.push("INVALID_EVM_ADDRESS");
    checks.push({ id: "address_format", passed: false, detail: "Target is not a valid 20-byte EVM address." });
  } else {
    checks.push({ id: "address_format", passed: true, detail: "Valid 20-byte Celo Mainnet address format." });
  }

  const blockedReason = BLOCKED_FEE_ADAPTERS[targetLower];
  if (blockedReason) {
    riskFlags.push("CELO_FEE_CURRENCY_ADAPTER_TRAP");
    checks.push({ id: "fee_adapter_trap", passed: false, detail: blockedReason });
  } else {
    checks.push({ id: "fee_adapter_trap", passed: true, detail: "Target is not a 18-decimal Celo feeCurrency adapter." });
  }

  const allowEntry = ALLOWLISTED_CONTRACTS[targetLower];
  if (allowEntry) {
    checks.push({
      id: "contract_allowlist",
      passed: true,
      detail: `Verified allowlisted contract: ${allowEntry.name} (${allowEntry.role})`,
    });
  } else {
    riskFlags.push("UNALLOWLISTED_TARGET_CONTRACT");
    checks.push({
      id: "contract_allowlist",
      passed: false,
      detail: "Target contract is NOT in the Upswing Zero-Ruin Celo Mainnet allowlist.",
    });
  }

  const amt = Number(amountUsd);
  const cap = Number(dailyCapUsd);
  const minFloor = roundTrip ? 1.05 : corridor.usdtToWbrl?.minSellHuman || 1.0;

  if (!Number.isFinite(amt) || amt <= 0) {
    riskFlags.push("INVALID_AMOUNT");
    checks.push({ id: "amount_positive", passed: false, detail: "Amount must be positive." });
  } else if (amt < minFloor) {
    riskFlags.push("BELOW_TEXTILE_RFQ_FLOOR");
    checks.push({
      id: "textile_min_floor",
      passed: false,
      detail: `Amount $${amt} is below Textile FX ${roundTrip ? "round-trip" : "forward"} floor ($${minFloor} USDt).`,
    });
  } else {
    checks.push({
      id: "textile_min_floor",
      passed: true,
      detail: `Amount $${amt} satisfies Textile FX minimum floor ($${minFloor} USDt).`,
    });
  }

  if (Number.isFinite(amt) && Number.isFinite(cap) && amt > cap) {
    riskFlags.push("EXCEEDS_ALTANA_SPEND_CAP");
    checks.push({
      id: "altana_spend_cap",
      passed: false,
      detail: `Amount $${amt} exceeds Altana session daily cap ($${cap} USDt).`,
    });
  } else {
    checks.push({
      id: "altana_spend_cap",
      passed: true,
      detail: `Amount $${amt} is within Altana session daily cap ($${cap} USDt).`,
    });
  }

  const liveSpreadBps = corridor.roundTripSpreadBps ?? 10;
  const maxSlip = Number(maxSlippageBps) || 75;
  if (liveSpreadBps > maxSlip) {
    riskFlags.push("SPREAD_EXCEEDS_SLIPPAGE_GUARD");
    checks.push({
      id: "corridor_spread_guard",
      passed: false,
      detail: `Live corridor spread (${liveSpreadBps} bps) exceeds maxSlippageBps (${maxSlip} bps).`,
    });
  } else {
    checks.push({
      id: "corridor_spread_guard",
      passed: true,
      detail: `Live corridor spread (${liveSpreadBps} bps) is within maxSlippageBps (${maxSlip} bps).`,
    });
  }

  const selfVerified = Boolean(selfAgentVerification?.valid);
  const effectiveCap = selfVerified ? Math.max(cap, cap * 2) : cap;
  const verdict = riskFlags.length === 0 ? "ALLOW" : "BLOCK";
  const capAtomicUsdt = String(Math.max(1, Math.round(effectiveCap * 1_000_000)));
  const capAtomicWbrl = String(BigInt(Math.max(1, Math.ceil(effectiveCap * (corridor.midRateBrlPerUsd || 5.8)))) * 10n ** 18n);

  return {
    verdict,
    safeToExecute: verdict === "ALLOW",
    chainId: CELO_CHAIN_ID,
    targetContract: normalizedTarget,
    matchedAllowlistEntry: allowEntry || null,
    selfAgentTrustTier: selfVerified ? "HUMAN_VERIFIED_INSTITUTIONAL" : "STANDARD_UNVERIFIED",
    selfAgentAttestation: selfVerified
      ? {
          verified: true,
          agentId: selfAgentVerification.agentId,
          agentAddress: selfAgentVerification.agentAddress,
          nullifier: selfAgentVerification.nullifier,
          proofExpiresAt: selfAgentVerification.proofExpiresAt,
          capMultiplier: 2,
        }
      : {
          verified: false,
          capMultiplier: 1,
          note: "Sign request with @selfxyz/agent-sdk (Self Agent ID) to unlock 2x institutional guard headroom and 60% x402 fee discount.",
        },
    riskFlags,
    checks,
    corridorSnapshot: {
      source: corridor.source,
      usdtToWbrlRate: corridor.usdtToWbrl?.effectiveRate,
      roundTripSpreadBps: liveSpreadBps,
      maxInstantDepthUsdt: corridor.usdtToWbrl?.maxSellHuman,
    },
    recommendedAltanaSessionPolicy: {
      chainId: CELO_CHAIN_ID,
      keyStore: CONTRACTS.ALTANA_KEYSTORE,
      register: true,
      ttlSeconds: 86400,
      killSwitch: "revokeSession(wallet, admin, session)",
      permissions: {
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
          { token: CONTRACTS.USDT, symbol: "USDt", limit: capAtomicUsdt, period: "day" },
          { token: CONTRACTS.WBRL, symbol: "wBRL", limit: capAtomicWbrl, period: "day" },
          { symbol: "CELO", limit: "500000000000000000", period: "day" },
        ],
      },
    },
  };
}

function renderDashboardHtml(cfg, corridor) {
  const fwd = corridor.usdtToWbrl;
  const rev = corridor.wbrlToUsdt;
  const rateStr = (fwd?.effectiveRate || 5.7359).toFixed(4);
  const revRateStr = (rev?.impliedBrlPerUsd || 5.7402).toFixed(4);
  const spreadStr = (corridor.roundTripSpreadBps ?? 7.5).toFixed(2);
  const depthStr = Math.round(fwd?.maxSellHuman || 7174).toLocaleString("en-US");
  const isLive = corridor.source === "live_textile_rfq";
  const initialCorridorJson = JSON.stringify(corridor).replace(/</g, "\\u003c");
  const configJson = JSON.stringify({
    publicUrl: cfg.publicUrl,
    payTo: cfg.payTo,
    attributionTag: cfg.attributionTag,
    erc8004Registry: cfg.erc8004Registry,
    repoUrl: cfg.repoUrl,
  }).replace(/</g, "\\u003c");

  const fwdRows = (fwd?.levels || [])
    .slice(0, 6)
    .map(
      (l) =>
        `<tr><td>$${Number(l.sellHuman).toFixed(2)} USDt</td><td>R$ ${Number(l.buyHuman).toFixed(2)} wBRL</td><td class="mono accent-y">${Number(l.rate).toFixed(4)}</td></tr>`
    )
    .join("");

  const revRows = (rev?.levels || [])
    .slice(0, 6)
    .map(
      (l) =>
        `<tr><td>R$ ${Number(l.sellHuman).toFixed(2)} wBRL</td><td>$${Number(l.buyHuman).toFixed(2)} USDt</td><td class="mono accent-g">${Number(l.impliedBrlPerUsd || 0).toFixed(4)}</td></tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Upswing BRL-Rail Agent — Celo Mainnet USDt ↔ wBRL Corridor & Altana Spend Guard</title>
<link rel="icon" type="image/svg+xml" href="/icon.svg"/>
<style>
  :root{
    --bg:#090D16; --panel:#0F1624; --panel-2:#131D31; --border:rgba(255,255,255,.09);
    --text:#E8EEF8; --muted:#8FA1BC; --celo:#FCFF52; --emerald:#10B981; --danger:#F43F5E;
    --mono:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;
    --sans:system-ui,-apple-system,Segoe UI,Roboto,Inter,sans-serif;
  }
  *{box-sizing:border-box}
  body{
    margin:0; font-family:var(--sans); color:var(--text);
    background:radial-gradient(1200px 600px at 15% -10%, rgba(252,255,82,.08), transparent 60%),
               radial-gradient(900px 500px at 90% 0%, rgba(16,185,129,.10), transparent 55%),
               var(--bg);
    line-height:1.5;
  }
  .wrap{max-width:1200px;margin:0 auto;padding:28px 20px 64px}
  .topbar{
    display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;
    padding:16px 20px;border:1px solid var(--border);border-radius:16px;
    background:rgba(15,22,36,.85);backdrop-filter:blur(10px);margin-bottom:24px;
  }
  .brand{display:flex;align-items:center;gap:14px}
  .brand img{width:44px;height:44px;border-radius:10px;border:1px solid rgba(252,255,82,.3)}
  .brand h1{margin:0;font-size:1.15rem;letter-spacing:-.01em}
  .brand .sub{font-size:.82rem;color:var(--muted)}
  .badges{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  .pill{
    display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;
    font-family:var(--mono);font-size:.74rem;border:1px solid var(--border);background:var(--panel-2);
    color:var(--text);text-decoration:none;
  }
  .pill.live{border-color:rgba(16,185,129,.45);color:#6EE7B7}
  .pill.celo{border-color:rgba(252,255,82,.45);color:var(--celo)}
  .dot{width:8px;height:8px;border-radius:50%;background:var(--emerald);box-shadow:0 0 10px var(--emerald)}
  .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:22px}
  .kpi{
    background:var(--panel);border:1px solid var(--border);border-radius:14px;padding:16px 18px;
  }
  .kpi .label{font-size:.75rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
  .kpi .val{font-family:var(--mono);font-size:1.55rem;font-weight:700;margin:6px 0 4px}
  .kpi .meta{font-size:.78rem;color:var(--muted)}
  .accent-y{color:var(--celo)} .accent-g{color:var(--emerald)} .accent-r{color:var(--danger)}
  .mono{font-family:var(--mono)}
  .grid{display:grid;grid-template-columns:1.15fr .85fr;gap:18px;margin-bottom:18px}
  @media (max-width:920px){.grid{grid-template-columns:1fr}}
  .card{
    background:var(--panel);border:1px solid var(--border);border-radius:16px;padding:20px;
  }
  .card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
  .card h2{margin:0;font-size:1rem;letter-spacing:-.01em}
  .tag{font-family:var(--mono);font-size:.72rem;padding:3px 8px;border-radius:6px;background:rgba(255,255,255,.06);color:var(--muted)}
  table{width:100%;border-collapse:collapse;font-size:.84rem}
  th,td{padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);text-align:left}
  th{color:var(--muted);font-weight:600;font-size:.74rem;text-transform:uppercase;letter-spacing:.04em}
  .sim-row{display:flex;gap:10px;align-items:center;margin:12px 0}
  input[type=number],input[type=range]{accent-color:var(--celo)}
  .num-input{
    width:130px;padding:10px 12px;border-radius:10px;border:1px solid var(--border);
    background:#090D16;color:var(--text);font-family:var(--mono);font-size:1rem;font-weight:700;
  }
  .sim-box{
    display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px;
  }
  .sim-stat{background:#0B111E;border:1px solid var(--border);border-radius:12px;padding:12px 14px}
  .sim-stat .k{font-size:.73rem;color:var(--muted);text-transform:uppercase}
  .sim-stat .v{font-family:var(--mono);font-size:1.22rem;font-weight:700;margin-top:4px}
  .guard-list{display:grid;gap:10px}
  .guard-item{
    display:flex;justify-content:space-between;align-items:center;gap:10px;
    padding:10px 12px;border-radius:10px;background:#0B111E;border:1px solid var(--border);
    font-size:.82rem;
  }
  .killswitch{
    margin-top:14px;padding:12px 14px;border-radius:12px;
    border:1px solid rgba(244,63,94,.45);background:rgba(244,63,94,.08);
    display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
  }
  .btn{
    cursor:pointer;border:none;border-radius:10px;padding:8px 13px;font-family:var(--mono);
    font-size:.78rem;font-weight:700;background:var(--celo);color:#090D16;text-decoration:none;
    display:inline-flex;align-items:center;gap:6px;
  }
  .btn.ghost{background:transparent;color:var(--text);border:1px solid var(--border)}
  .btn.emerald{background:var(--emerald);color:#06130E}
  pre{
    margin:10px 0 0;padding:12px 14px;border-radius:10px;background:#070A12;
    border:1px solid var(--border);overflow-x:auto;font-family:var(--mono);font-size:.77rem;color:#C9D7EC;
  }
  .api-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}
  @media (max-width:920px){.api-grid{grid-template-columns:1fr}}
  .foot{
    margin-top:26px;padding-top:16px;border-top:1px solid var(--border);
    display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;font-size:.8rem;color:var(--muted);
  }
  .foot a{color:var(--celo);text-decoration:none}
</style>
</head>
<body>
<div class="wrap">
  <header class="topbar">
    <div class="brand">
      <img src="/icon.svg" alt="Upswing BRL-Rail"/>
      <div>
        <h1>Upswing BRL-Rail Agent</h1>
        <div class="sub">Celo Mainnet (42220) · USDt ↔ Ripio wBRL Stablecoin Corridor · Altana Zero-Ruin Spend Guard</div>
      </div>
    </div>
    <div class="badges">
      <span class="pill live" id="liveBadge"><span class="dot"></span>${isLive ? "TEXTILE RFQ LIVE" : "CACHED FALLBACK"}</span>
      <span class="pill celo">ERC-8021: ${cfg.attributionTag}</span>
      <a class="pill" href="/agent.json" target="_blank">ERC-8004 agent.json</a>
      <a class="pill" href="${cfg.repoUrl}" target="_blank">GitHub ↗</a>
    </div>
  </header>

  <section class="kpis">
    <div class="kpi">
      <div class="label">Live USDt → wBRL Rate</div>
      <div class="val accent-y" id="kpiFwd">R$ ${rateStr}</div>
      <div class="meta">Textile FX RFQ (2 bps fee folded in)</div>
    </div>
    <div class="kpi">
      <div class="label">Reverse wBRL → USDt Implied</div>
      <div class="val accent-g" id="kpiRev">R$ ${revRateStr}</div>
      <div class="meta">Round-trip spread: <span class="mono" id="kpiSpread">${spreadStr}</span> bps</div>
    </div>
    <div class="kpi">
      <div class="label">Instant Corridor Depth</div>
      <div class="val" id="kpiDepth">$${depthStr}</div>
      <div class="meta">Min RFQ: $1.00 USDt ($1.05 round-trip)</div>
    </div>
    <div class="kpi">
      <div class="label">x402 Machine-Payable Rail</div>
      <div class="val accent-g">$0.005</div>
      <div class="meta">USDt (EIP-3009) or 0.03 wBRL (Permit2)</div>
    </div>
  </section>

  <section class="card" style="margin-bottom:22px;border-color:rgba(252,255,82,.25)">
    <div class="card-head">
      <h2>Live Mainnet Proof Ledger · All 4 Loops House Tracks Executed on Celo (42220)</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <span class="pill live"><span class="dot"></span>8 VERIFIED MAINNET TXs</span>
        <a class="pill" href="/api/proofs" target="_blank">/api/proofs JSON ↗</a>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
      <div class="sim-stat" style="border-color:rgba(252,255,82,.25)">
        <div class="k">Track 1 · Textile FX Corridor</div>
        <div style="font-weight:700;margin:4px 0" class="accent-y">1.10 USDt ↔ 6.194 wBRL · $0.0018 Spread</div>
        <div style="font-size:.76rem;color:var(--muted);margin-bottom:8px">Full round-trip + CELO gas top-up · 3/3 TXs ERC-8021 <span class="mono">celo_3eb0fab28eb0</span> verified.</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track1TextileCorridor.usdtToWbrlTx}" target="_blank">USDt→wBRL ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track1TextileCorridor.wbrlToUsdtTx}" target="_blank">wBRL→USDt ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track1TextileCorridor.usdtToCeloTx}" target="_blank">USDt→CELO ↗</a>
        </div>
      </div>
      <div class="sim-stat" style="border-color:rgba(16,185,129,.25)">
        <div class="k">Track 2 · Altana EIP-7702 Smart Wallet</div>
        <div style="font-weight:700;margin:4px 0" class="accent-g">Grant → Exec → 1-Tx Kill-Switch Blocked</div>
        <div style="font-size:.76rem;color:var(--muted);margin-bottom:8px">Wallet <span class="mono">0xcF1E...64a7</span> · Post-revoke attempt rejected (<span class="mono">Key hash unknown</span>).</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <a class="pill" href="${LIVE_MAINNET_PROOFS.track2AltanaSmartWallet.explorerUrl}" target="_blank">Altana Explorer ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track2AltanaSmartWallet.grantSessionTx}" target="_blank">Grant ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track2AltanaSmartWallet.inCapExecutionTx}" target="_blank">Exec ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track2AltanaSmartWallet.killSwitchRevokeTx}" target="_blank">Revoke ↗</a>
        </div>
      </div>
      <div class="sim-stat" style="border-color:rgba(16,185,129,.35)">
        <div class="k">Track 3 · Self Agent ID #231 (ZK-Passport)</div>
        <div style="font-weight:700;margin:4px 0" class="accent-g">403 Unverified → 60% Off ($0.002) Settled</div>
        <div style="font-size:.76rem;color:var(--muted);margin-bottom:8px">Passport strength 100 · Shared human nullifier quota · Settled via <span class="mono">api.x402.celo.org</span>.</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <a class="pill" href="${LIVE_MAINNET_PROOFS.track3SelfAgentId.judgeVerifyUrl}" target="_blank">Self API #231 ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track3SelfAgentId.x402SettlementTx}" target="_blank">x402 TX ↗</a>
          <a class="pill" href="/self-agent" target="_blank">/self-agent ↗</a>
        </div>
      </div>
      <div class="sim-stat" style="border-color:rgba(252,255,82,.35)">
        <div class="k">Track 4 · Agent Vault (Zero-Credential Proxy)</div>
        <div style="font-weight:700;margin:4px 0" class="accent-y">Proxied Login + $0.005 Paid + 403 Cap Block</div>
        <div style="font-size:.76rem;color:var(--muted);margin-bottom:8px"><span class="mono">github.com/login</span> redacted enclave + live <span class="mono">limit_reached (per_txn)</span> on $0.019 call.</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track4AgentVault.x402SettlementTx}" target="_blank">x402 TX ↗</a>
          <a class="pill" href="/agent-vault" target="_blank">/agent-vault ↗</a>
        </div>
      </div>
    </div>
  </section>

  <section class="grid">
    <div class="card">
      <div class="card-head">
        <h2>Brazilian Freelancer / Creator Remittance Simulator</h2>
        <span class="tag">USDt → Ripio wBRL → PIX</span>
      </div>
      <div class="sub" style="color:var(--muted);font-size:.84rem">
        Compute exact onchain Ripio <span class="mono">wBRL</span> output from live Textile FX orderbook tiers versus a 4.5% traditional international bank/PIX wire.
      </div>
      <div class="sim-row">
        <label for="usdAmt" class="mono" style="font-size:.84rem;color:var(--muted)">Payout (USDt):</label>
        <input id="usdAmt" class="num-input" type="number" min="1" max="7000" step="1" value="100"/>
        <input id="usdRange" type="range" min="1" max="1000" step="1" value="100" style="flex:1"/>
      </div>
      <div class="sim-box">
        <div class="sim-stat">
          <div class="k">Upswing Celo Rail Output</div>
          <div class="v accent-g" id="simNetWbrl">R$ 573.60 wBRL</div>
          <div style="font-size:.76rem;color:var(--muted)" id="simRateNote">Rate 5.7360 · 2 bps Textile fee · ~2s finality</div>
        </div>
        <div class="sim-stat">
          <div class="k">Traditional 4.5% Bank / PIX Wire</div>
          <div class="v" id="simLegacy">R$ 547.99 BRL</div>
          <div style="font-size:.76rem;color:var(--muted)">4.5% FX + SWIFT + IOF · 1–3 business days</div>
        </div>
        <div class="sim-stat">
          <div class="k">Net Freelancer Savings</div>
          <div class="v accent-y" id="simSavings">+R$ 25.61 (+$4.46)</div>
          <div style="font-size:.76rem;color:var(--muted)">Saved per payout via Celo Mainnet</div>
        </div>
        <div class="sim-stat">
          <div class="k">Ripio PIX Off-Ramp</div>
          <div style="margin-top:8px"><a id="ripioLink" class="btn emerald" href="https://ramp.ripio.com/?country=BR&chain=42220&token=WBRL&amount=573" target="_blank" rel="noopener">Open Ripio PIX Off-Ramp ↗</a></div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2>Zero-Ruin Spend Guard (Altana Session Policy)</h2>
        <span class="tag">EIP-7702 + KeyStore</span>
      </div>
      <div class="guard-list">
        <div class="guard-item">
          <span><strong>Onchain Daily Spend Cap</strong><br/><span style="color:var(--muted)">Enforced by Altana EIP-7702 Account &amp; x402 SDK</span></span>
          <span class="mono accent-y">5.00 USDt / 30 wBRL / 0.50 CELO</span>
        </div>
        <div class="guard-item">
          <span><strong>Allowlisted Contracts Only</strong><br/><span class="mono" style="color:var(--muted);font-size:.74rem">LimitOrderReactor · VaultOrderExecutor · Permit2 · USDt · wBRL</span></span>
          <span class="mono accent-g">STRICT</span>
        </div>
        <div class="guard-item">
          <span><strong>Session TTL Expiry</strong><br/><span style="color:var(--muted)">Auto-expires with zero tx needed</span></span>
          <span class="mono">7d Rolling Window</span>
        </div>
        <div class="guard-item">
          <span><strong>Altana KeyStore Registry</strong><br/><span class="mono" style="color:var(--muted);font-size:.74rem">${CONTRACTS.ALTANA_KEYSTORE}</span></span>
          <a class="pill" href="https://celoscan.io/address/${CONTRACTS.ALTANA_KEYSTORE}" target="_blank">Celoscan ↗</a>
        </div>
      </div>
      <div class="killswitch">
        <div>
          <strong class="accent-r">1-Tx Emergency Kill-Switch: <span class="mono">revokeSession()</span></strong>
          <div style="font-size:.78rem;color:var(--muted)">Admin revokes compromised agent session atomically on Account + KeyStore. Subsequent agent spends REVERT onchain.</div>
        </div>
        <span class="tag" style="color:#FDA4AF;border:1px solid rgba(244,63,94,.4)">MONOTONIC</span>
      </div>
    </div>
  </section>

  <section class="grid">
    <div class="card">
      <div class="card-head">
        <h2>Live Textile FX Orderbook (USDt → wBRL)</h2>
        <button class="btn ghost" id="refreshBtn" type="button">↻ Refresh Live</button>
      </div>
      <table>
        <thead><tr><th>Sell Size</th><th>Receive (Net of 2 bps)</th><th>Rate (wBRL/USDt)</th></tr></thead>
        <tbody id="fwdBody">${fwdRows}</tbody>
      </table>
    </div>
    <div class="card">
      <div class="card-head">
        <h2>Reverse Liquidity (wBRL → USDt)</h2>
        <span class="tag">Min: ${(rev?.minSellHuman || 5.73).toFixed(2)} wBRL</span>
      </div>
      <table>
        <thead><tr><th>Sell Size</th><th>Receive USDt</th><th>Implied BRL/USD</th></tr></thead>
        <tbody id="revBody">${revRows}</tbody>
      </table>
    </div>
  </section>

  <section class="card">
    <div class="card-head">
      <h2>x402 Machine-Payable API Catalog (USDt EIP-3009 &amp; Ripio wBRL Permit2)</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" id="probeFxBtn" type="button">Probe 402: /v1/x402/fx-quote</button>
        <button class="btn ghost" id="probeGuardBtn" type="button">Probe 402: /v1/x402/guard-check</button>
      </div>
    </div>
    <div class="api-grid">
      <div>
        <div style="font-size:.84rem;color:var(--muted)">
          Accepts gasless <strong>USDt</strong> (<span class="mono">eip3009</span>), <strong>Ripio wBRL</strong> (<span class="mono">permit2</span> + <span class="mono">Real Brasileño</span> + <span class="mono">eip2612GasSponsoring</span>), <strong>USDC</strong>, and <strong>USAt</strong> settled via <span class="mono">api.x402.celo.org</span> directly to PayTo <span class="mono">${cfg.payTo}</span>.
        </div>
        <pre># Inspect live HTTP 402 x402 v2 payment challenge
curl -i "${cfg.publicUrl}/v1/x402/fx-quote?amountUsd=100"

# Pay &amp; execute via Celo @celo/buy CLI ($0.005 USDt)
npx --yes @celo/buy@0.8.8 curl --token USDT --max-amount 0.01 \\
  "${cfg.publicUrl}/v1/x402/fx-quote?amountUsd=100"

# Pre-trade Zero-Ruin safety verification for autonomous agents
curl -i "${cfg.publicUrl}/v1/x402/guard-check?target=${CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR}&amp;amountUsd=25"</pre>
      </div>
      <div>
        <div style="font-size:.82rem;color:var(--muted);display:flex;justify-content:space-between">
          <span>Live x402 Probe Output</span>
          <span class="mono" id="probeStatus">Ready — click a Probe button</span>
        </div>
        <pre id="probeOutput" style="max-height:215px;overflow:auto">{
  "payTo": "${cfg.payTo}",
  "attributionTag": "${cfg.attributionTag}",
  "erc8004Registry": "${cfg.erc8004Registry}",
  "x402Facilitator": "${cfg.facilitatorUrl}",
  "wBRLDomainName": "Real Brasileño",
  "extensions": ["eip2612GasSponsoring", "builder-code"]
}</pre>
      </div>
    </div>
  </section>

  <section class="grid" style="margin-top:18px">
    <div class="card">
      <div class="card-head">
        <h2>Track 3 · Self Agent ID (ZK Passport Proof-of-Human)</h2>
        <span class="tag">${cfg.selfAgentId > 0 ? `AGENT #${cfg.selfAgentId}` : "PENDING PASSPORT SCAN"}</span>
      </div>
      <div style="font-size:.83rem;color:var(--muted);margin-bottom:12px">
        Cryptographic <span class="mono">x-self-agent-*</span> signature recovery + live Celo Mainnet <span class="mono">SelfAgentRegistry</span> reads gate institutional corridor discounts &amp; shared per-human nullifier quotas.
      </div>
      <div class="guard-list">
        <div class="guard-item">
          <span><strong>SelfAgentRegistry (Celo 42220)</strong><br/><span class="mono" style="color:var(--muted);font-size:.73rem">${cfg.selfAgentRegistry}</span></span>
          <a class="pill" href="https://celoscan.io/address/${cfg.selfAgentRegistry}" target="_blank">Celoscan ↗</a>
        </div>
        <div class="guard-item">
          <span><strong>Verified-Human x402 Tier</strong><br/><span style="color:var(--muted)">60% fee discount + shared nullifier quota (${cfg.selfDailyQuotaPerHuman}/human/day)</span></span>
          <span class="mono accent-g">$0.002 USDt</span>
        </div>
        <div class="guard-item">
          <span><strong>Unverified Agent Gate</strong><br/><span style="color:var(--muted)">Unsigned or unverified agents rejected on <span class="mono">/v1/x402/verified-fx-quote</span></span></span>
          <span class="mono accent-r">HTTP 403</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn ghost" id="probeSelfStatusBtn" type="button">Inspect /self-agent</button>
        <button class="btn ghost" id="probeSelfGateBtn" type="button">Test 403 Gate (/verified-fx-quote)</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2>Track 4 · Agent Vault (Zero-Credential Proxy + x402 Wallet)</h2>
        <span class="tag">MOCK TOKENS ONLY</span>
      </div>
      <div style="font-size:.83rem;color:var(--muted);margin-bottom:12px">
        Agents sign in to regular websites (e.g. <span class="mono">${cfg.agentVaultTargetSite}</span>) using <span class="mono">av_login_*</span> mock tokens inside Agent Vault&rsquo;s URL-locked enclave and pay x402 on Celo via <span class="mono">av_wallet_*</span> &mdash; zero passwords or card numbers ever touch LLM context.
      </div>
      <div class="guard-list">
        <div class="guard-item">
          <span><strong>Hosted MCP &amp; API</strong><br/><span class="mono" style="color:var(--muted);font-size:.73rem">${cfg.agentVaultMcpUrl}</span></span>
          <span class="mono accent-y">OAuth / Bearer</span>
        </div>
        <div class="guard-item">
          <span><strong>Zero-Credential Validator</strong><br/><span style="color:var(--muted)">Blocks raw PANs, passwords &amp; private keys before fill</span></span>
          <span class="mono accent-g">ACTIVE</span>
        </div>
        <div class="guard-item">
          <span><strong>Signed Webhook Receiver</strong><br/><span class="mono" style="color:var(--muted);font-size:.73rem">POST /api/agent-vault/webhook (X-AgentPay-Signature)</span></span>
          <span class="mono">${cfg.agentVaultWebhookSecret ? "BOUND" : "READY"}</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn ghost" id="probeVaultBtn" type="button">Inspect /agent-vault</button>
      </div>
    </div>
  </section>

  <footer class="foot">
    <div>Built by <strong>Upswing Labs</strong> · PayTo <a href="https://celoscan.io/address/${cfg.payTo}" target="_blank" class="mono">${cfg.payTo}</a> · ERC-8004 <a href="https://8004scan.io/agents/celo/${cfg.erc8004AgentId}" target="_blank" class="mono">#${cfg.erc8004AgentId}</a></div>
    <div>
      <a href="/health">/health</a> ·
      <a href="/agent.json">/agent.json</a> ·
      <a href="/self-agent">/self-agent</a> ·
      <a href="/agent-vault">/agent-vault</a> ·
      <a href="/api/corridor/live">/api/corridor/live</a> ·
      <a href="${cfg.repoUrl}" target="_blank">Upswing-Labs/celo-brl-rail-agent</a>
    </div>
  </footer>
</div>

<script>
const CFG = ${configJson};
let CORRIDOR = ${initialCorridorJson};

function interpRate(levels, amt, fallback) {
  if (!levels || !levels.length) return fallback;
  const s = [...levels].sort((a, b) => a.sellHuman - b.sellHuman);
  if (amt <= s[0].sellHuman) return s[0].rate || fallback;
  if (amt >= s[s.length - 1].sellHuman) return s[s.length - 1].rate || fallback;
  for (let i = 0; i < s.length - 1; i++) {
    if (amt >= s[i].sellHuman && amt <= s[i + 1].sellHuman) {
      const w = (amt - s[i].sellHuman) / Math.max(1e-9, s[i + 1].sellHuman - s[i].sellHuman);
      return s[i].rate + (s[i + 1].rate - s[i].rate) * w;
    }
  }
  return fallback;
}

function updateSim(val) {
  const amt = Math.max(1, Number(val) || 100);
  const fwd = CORRIDOR.usdtToWbrl || {};
  const rate = interpRate(fwd.levels, amt, fwd.effectiveRate || 5.7359);
  const mid = CORRIDOR.midRateBrlPerUsd || rate;
  const netWbrl = amt * rate;
  const legacyBrl = amt * mid * 0.955;
  const saveBrl = netWbrl - legacyBrl;
  const saveUsd = mid > 0 ? saveBrl / mid : 0;
  document.getElementById("simNetWbrl").textContent = "R$ " + netWbrl.toFixed(2) + " wBRL";
  document.getElementById("simRateNote").textContent = "Rate " + rate.toFixed(4) + " · 2 bps Textile fee · ~2s finality";
  document.getElementById("simLegacy").textContent = "R$ " + legacyBrl.toFixed(2) + " BRL";
  document.getElementById("simSavings").textContent = "+R$ " + saveBrl.toFixed(2) + " (+$" + saveUsd.toFixed(2) + ")";
  document.getElementById("ripioLink").href = "https://ramp.ripio.com/?country=BR&chain=42220&token=WBRL&amount=" + Math.max(1, Math.floor(netWbrl));
}

const numEl = document.getElementById("usdAmt");
const rngEl = document.getElementById("usdRange");
numEl.addEventListener("input", () => { rngEl.value = Math.min(1000, Number(numEl.value) || 1); updateSim(numEl.value); });
rngEl.addEventListener("input", () => { numEl.value = rngEl.value; updateSim(rngEl.value); });
updateSim(100);

document.getElementById("refreshBtn").addEventListener("click", async () => {
  const btn = document.getElementById("refreshBtn");
  btn.textContent = "Refreshing...";
  try {
    const r = await fetch("/api/corridor/live");
    CORRIDOR = await r.json();
    document.getElementById("kpiFwd").textContent = "R$ " + Number(CORRIDOR.usdtToWbrl.effectiveRate).toFixed(4);
    document.getElementById("kpiRev").textContent = "R$ " + Number(CORRIDOR.wbrlToUsdt.impliedBrlPerUsd).toFixed(4);
    document.getElementById("kpiSpread").textContent = Number(CORRIDOR.roundTripSpreadBps).toFixed(2);
    document.getElementById("kpiDepth").textContent = "$" + Math.round(CORRIDOR.usdtToWbrl.maxSellHuman).toLocaleString("en-US");
    updateSim(numEl.value);
  } finally {
    btn.textContent = "↻ Refresh Live";
  }
});

async function probe(path) {
  const st = document.getElementById("probeStatus");
  const out = document.getElementById("probeOutput");
  st.textContent = "Fetching " + path + "...";
  try {
    const r = await fetch(path);
    const body = await r.json();
    st.textContent = "HTTP " + r.status + " · PAYMENT-REQUIRED=" + (r.headers.get("PAYMENT-REQUIRED") ? "present" : "none");
    out.textContent = JSON.stringify(body, null, 2);
  } catch (e) {
    st.textContent = "Error";
    out.textContent = String(e);
  }
}
document.getElementById("probeFxBtn").addEventListener("click", () => probe("/v1/x402/fx-quote?amountUsd=" + encodeURIComponent(numEl.value)));
document.getElementById("probeGuardBtn").addEventListener("click", () => probe("/v1/x402/guard-check?target=${CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR}&amountUsd=" + encodeURIComponent(numEl.value)));
document.getElementById("probeSelfStatusBtn").addEventListener("click", () => probe("/self-agent"));
document.getElementById("probeSelfGateBtn").addEventListener("click", () => probe("/v1/x402/verified-fx-quote?amountUsd=" + encodeURIComponent(numEl.value)));
document.getElementById("probeVaultBtn").addEventListener("click", () => probe("/agent-vault"));
</script>
</body>
</html>`;
}

export function createWorker(deps = {}) {
  const fetchFn = deps.fetchFn || ((input, init) => fetch(input, init));
  const nowFn = deps.now || (() => Date.now());
  const cacheTtlMs = deps.cacheTtlMs ?? 30_000;
  const selfAgentService = createSelfAgentService({ fetchFn, nowFn, cacheTtlMs });
  const agentVaultTelemetry = createAgentVaultTelemetryStore();

  let corridorCache = null;
  let corridorCacheExpiresAt = 0;

  async function fetchLiveCorridor(cfg, { bypassCache = false } = {}) {
    const now = nowFn();
    if (!bypassCache && corridorCache && now < corridorCacheExpiresAt) {
      return { ...corridorCache, cached: true };
    }

    const url = `${cfg.textileApiBase}/v2/rfq/levels?chainId=${cfg.chainId}`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      let res;
      try {
        res = await fetchFn(url, {
          headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail/1.0" },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      if (!res.ok) {
        throw new Error(`Textile upstream HTTP ${res.status}`);
      }
      const payload = await res.json();
      const pairs = payload?.data?.pairs || payload?.pairs || [];
      const usdtLower = CONTRACTS.USDT.toLowerCase();
      const wbrlLower = CONTRACTS.WBRL.toLowerCase();
      const celoLower = CONTRACTS.CELO.toLowerCase();

      const fwdRaw = pairs.find(
        (p) => p.sellToken?.toLowerCase() === usdtLower && p.buyToken?.toLowerCase() === wbrlLower
      );
      const revRaw = pairs.find(
        (p) => p.sellToken?.toLowerCase() === wbrlLower && p.buyToken?.toLowerCase() === usdtLower
      );
      const celoRaw = pairs.find(
        (p) => p.sellToken?.toLowerCase() === usdtLower && p.buyToken?.toLowerCase() === celoLower
      );

      if (!fwdRaw || !revRaw) {
        throw new Error("USDt <-> wBRL pairs missing from Textile levels response");
      }

      const usdtToWbrl = parseTextilePair(fwdRaw, false);
      const wbrlToUsdt = parseTextilePair(revRaw, true);
      const usdtToCelo = parseTextilePair(celoRaw, false) || FALLBACK_CORRIDOR.usdtToCelo;

      const fwdRate = usdtToWbrl.effectiveRate;
      const revImplied = wbrlToUsdt.impliedBrlPerUsd || (wbrlToUsdt.effectiveRate > 0 ? 1 / wbrlToUsdt.effectiveRate : fwdRate);
      const midRateBrlPerUsd = roundNum((fwdRate + revImplied) / 2, 6);
      const roundTripSpreadBps =
        midRateBrlPerUsd > 0 ? roundNum(Math.abs((revImplied - fwdRate) / midRateBrlPerUsd) * 10000, 2) : 0;

      const snapshot = {
        source: "live_textile_rfq",
        chainId: cfg.chainId,
        asOf: payload?.data?.asOf || new Date(now).toISOString(),
        textileTakerFeeBps: 2,
        usdtToWbrl,
        wbrlToUsdt,
        usdtToCelo,
        midRateBrlPerUsd,
        roundTripSpreadBps,
        recommendedRoundTripMinUsdt: 1.05,
        cached: false,
      };
      corridorCache = snapshot;
      corridorCacheExpiresAt = now + cacheTtlMs;
      return snapshot;
    } catch (err) {
      if (corridorCache) {
        return { ...corridorCache, source: "cached_fallback", cached: true, upstreamError: String(err?.message || err) };
      }
      return { ...FALLBACK_CORRIDOR, cached: false, upstreamError: String(err?.message || err) };
    }
  }

  function decodePaymentHeader(rawHeader) {
    const trimmed = rawHeader.trim();
    try {
      if (trimmed.startsWith("{")) {
        return JSON.parse(trimmed);
      }
      return JSON.parse(base64ToUtf8(trimmed));
    } catch {
      return null;
    }
  }

  async function handlePaidX402({
    request,
    cfg,
    description,
    computePayload,
    usdtAmount = X402_ASSETS.USDT.amount,
    wbrlAmount = X402_ASSETS.WBRL.amount,
    extraResponseHeaders = {},
    onSettled = null,
  }) {
    const challenge = buildX402Challenge({
      resourceUrl: request.url,
      description,
      payTo: cfg.payTo,
      attributionTag: cfg.attributionTag,
      usdtAmount,
      wbrlAmount,
    });
    const encodedChallenge = utf8ToBase64(JSON.stringify(challenge));
    const challengeHeaders = {
      "PAYMENT-REQUIRED": encodedChallenge,
      "X-Payment-Required": encodedChallenge,
      ...extraResponseHeaders,
    };

    const rawPayment =
      request.headers.get("PAYMENT-SIGNATURE") ||
      request.headers.get("X-PAYMENT") ||
      request.headers.get("X-Payment-Signature");

    if (!rawPayment) {
      return jsonResponse(challenge, 402, challengeHeaders);
    }

    const paymentPayload = decodePaymentHeader(rawPayment);
    if (!paymentPayload || typeof paymentPayload !== "object") {
      return jsonResponse(
        {
          ...challenge,
          error: "Malformed X-PAYMENT / PAYMENT-SIGNATURE header (expected base64 or JSON x402 payload).",
        },
        402,
        challengeHeaders
      );
    }

    // Compute upstream response BEFORE settling so payers are NEVER charged if upstream fails
    let businessResult;
    try {
      businessResult = await computePayload();
    } catch (err) {
      return jsonResponse(
        {
          error: "upstream_unavailable",
          detail: String(err?.message || err),
          settled: false,
        },
        502
      );
    }

    const requestedAsset = String(
      paymentPayload?.accepted?.asset || paymentPayload?.asset || paymentPayload?.payload?.asset || ""
    ).toLowerCase();

    const matchedRequirement =
      challenge.accepts.find((a) => a.asset.toLowerCase() === requestedAsset) || challenge.accepts[0];

    const facilitatorHeaders = {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Upswing-BRL-Rail/1.0",
    };
    if (cfg.x402ApiKey) {
      facilitatorHeaders["X-API-Key"] = cfg.x402ApiKey;
    }

    const verifyBody = JSON.stringify({
      x402Version: paymentPayload.x402Version ?? 2,
      paymentPayload,
      paymentRequirements: matchedRequirement,
    });

    const verifyRes = await fetchFn(`${cfg.facilitatorUrl}/verify`, {
      method: "POST",
      headers: facilitatorHeaders,
      body: verifyBody,
    });

    let verifyData = {};
    try {
      verifyData = await verifyRes.json();
    } catch {
      verifyData = {};
    }

    if (!verifyRes.ok || !verifyData.isValid) {
      return jsonResponse(
        {
          ...challenge,
          error: verifyData.invalidReason || `Facilitator verification failed (HTTP ${verifyRes.status})`,
        },
        402,
        challengeHeaders
      );
    }

    if (!cfg.x402ApiKey) {
      return jsonResponse(
        {
          error: "facilitator_api_key_not_configured",
          detail:
            "Payment signature verified, but X402_API_KEY secret is not yet bound on this Worker to invoke api.x402.celo.org/settle.",
          settled: false,
        },
        503
      );
    }

    const settleRes = await fetchFn(`${cfg.facilitatorUrl}/settle`, {
      method: "POST",
      headers: facilitatorHeaders,
      body: verifyBody,
    });

    let settleData = {};
    try {
      settleData = await settleRes.json();
    } catch {
      settleData = {};
    }

    if (!settleRes.ok || !settleData.success) {
      return jsonResponse(
        {
          ...challenge,
          error: settleData.errorReason || `Facilitator settlement failed (HTTP ${settleRes.status})`,
        },
        402,
        challengeHeaders
      );
    }

    const receipt = {
      success: true,
      transaction: settleData.transaction || settleData.txHash || null,
      network: settleData.network || CELO_CAIP2,
      payer: settleData.payer || verifyData.payer || null,
      payTo: cfg.payTo,
      asset: matchedRequirement.asset,
      amount: matchedRequirement.amount,
      blockNumber: settleData.extra?.blockNumber ?? null,
      attributionTag: cfg.attributionTag,
    };
    const encodedReceipt = utf8ToBase64(JSON.stringify(receipt));
    const postSettle = onSettled ? await onSettled(receipt) : null;

    return jsonResponse(
      {
        ...businessResult,
        ...(postSettle?.bodyPatch || {}),
        settlement: receipt,
      },
      200,
      {
        "PAYMENT-RESPONSE": encodedReceipt,
        "X-Payment-Response": encodedReceipt,
        ...extraResponseHeaders,
        ...(postSettle?.headers || {}),
      }
    );
  }

  async function handleMcp(request, cfg) {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    const id = body?.id ?? null;
    const method = body?.method;

    if (method === "initialize") {
      return jsonResponse({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-06-18",
          serverInfo: { name: "upswing-brlrail-agent", version: "1.0.0" },
          capabilities: { tools: {} },
        },
      });
    }

    if (method === "tools/list") {
      return jsonResponse({
        jsonrpc: "2.0",
        id,
        result: {
          tools: [
            {
              name: "get_corridor_live",
              description: "Fetch live Celo Mainnet USDt <-> Ripio wBRL orderbook and spread from Textile FX.",
              inputSchema: { type: "object", properties: {} },
            },
            {
              name: "get_x402_pricing",
              description: "Return x402 v2 payment requirements for USDt (EIP-3009) and Ripio wBRL (Permit2).",
              inputSchema: { type: "object", properties: {} },
            },
            {
              name: "check_self_agent_status",
              description: "Query live Celo Mainnet SelfAgentRegistry (0xaC3D...5944) proof-of-human status for an EVM agent address.",
              inputSchema: {
                type: "object",
                properties: {
                  address: { type: "string", description: "Optional EVM address (defaults to Upswing BRL-Rail agent wallet)" },
                },
              },
            },
            {
              name: "validate_agent_vault_tokens",
              description: "Validate an Agent Vault fill_login / pay_request payload against mock-token grammar, URL locking, and spend limits.",
              inputSchema: {
                type: "object",
                properties: {
                  action: { type: "string", enum: ["fill_login", "fill_checkout", "pay_request"] },
                  targetUrl: { type: "string" },
                  fields: { type: "array" },
                },
              },
            },
          ],
        },
      });
    }

    if (method === "tools/call") {
      const toolName = body?.params?.name;
      const toolArgs = body?.params?.arguments || {};
      if (toolName === "get_corridor_live") {
        const corridor = await fetchLiveCorridor(cfg);
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(corridor, null, 2) }] },
        });
      }
      if (toolName === "get_x402_pricing") {
        const challenge = buildX402Challenge({
          resourceUrl: `${cfg.publicUrl}/v1/x402/fx-quote`,
          description: "Live Celo USDt <-> Ripio wBRL institutional FX quote",
          payTo: cfg.payTo,
          attributionTag: cfg.attributionTag,
        });
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(challenge, null, 2) }] },
        });
      }
      if (toolName === "check_self_agent_status") {
        const targetAddr = String(toolArgs.address || cfg.payTo).trim();
        const onChain = await selfAgentService.readOnChainStatus(addressToAgentKey(targetAddr), {
          rpcUrl: cfg.celoRpcUrl,
          registryAddress: cfg.selfAgentRegistry,
        });
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(onChain, null, 2) }] },
        });
      }
      if (toolName === "validate_agent_vault_tokens") {
        const report = validateAgentVaultAction(toolArgs);
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(report, null, 2) }] },
        });
      }
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${toolName}` } }, 404);
    }

    return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } }, 404);
  }

  return {
    async fetch(request, env = {}) {
      try {
        if (request.method === "OPTIONS") {
          return new Response(null, { status: 204, headers: buildCorsHeaders() });
        }

        const url = new URL(request.url);
        const path = url.pathname.replace(/\/+$/, "") || "/";
        const cfg = resolveRuntimeConfig(env, request.url);

        if (request.method === "GET" && path === "/icon.svg") {
          return new Response(ICON_SVG, {
            status: 200,
            headers: {
              "Content-Type": "image/svg+xml; charset=utf-8",
              "Cache-Control": "public, max-age=86400",
              ...buildCorsHeaders(),
            },
          });
        }

        if (
          request.method === "GET" &&
          (path === "/agent.json" ||
            path === "/.well-known/agent-card.json" ||
            path === "/.well-known/agent-registration.json")
        ) {
          return jsonResponse(buildAgentMetadata(cfg), 200, {
            "Cache-Control": "public, max-age=300",
          });
        }

        if (request.method === "GET" && path === "/health") {
          const corridor = await fetchLiveCorridor(cfg);
          return jsonResponse({
            status: "ok",
            service: "upswing-brlrail-agent",
            organization: "Upswing Labs",
            chain_id: cfg.chainId,
            network: CELO_CAIP2,
            pay_to: cfg.payTo,
            attribution_tag: cfg.attributionTag,
            erc8004_agent_id: cfg.erc8004AgentId,
            erc8004_registry: cfg.erc8004Registry,
            erc8004_reputation_registry: cfg.erc8004Reputation,
            self_agent_id: {
              registry: cfg.selfAgentRegistry,
              human_proof_provider: cfg.selfHumanProofProvider,
              agent_id: cfg.selfAgentId > 0 ? cfg.selfAgentId : null,
              status: cfg.selfAgentId > 0 ? "configured" : "pending_passport_scan",
              verified_discount_pct: SELF_VERIFIED_X402_PRICING.discountPct,
              per_human_daily_quota: cfg.selfDailyQuotaPerHuman,
            },
            agent_vault: {
              mcp_url: cfg.agentVaultMcpUrl,
              api_url: cfg.agentVaultApiUrl,
              target_website: cfg.agentVaultTargetSite,
              webhook_configured: Boolean(cfg.agentVaultWebhookSecret),
              wallet_configured: Boolean(cfg.agentVaultWalletAddress),
              zero_credential_exposure: true,
            },
            x402_facilitator: cfg.facilitatorUrl,
            x402_api_key_configured: Boolean(cfg.x402ApiKey),
            corridor: {
              status: corridor.source === "live_textile_rfq" ? "live" : "degraded_fallback",
              source: corridor.source,
              usdt_to_wbrl_rate: corridor.usdtToWbrl?.effectiveRate,
              wbrl_to_usdt_implied_brl: corridor.wbrlToUsdt?.impliedBrlPerUsd,
              spread_bps: corridor.roundTripSpreadBps,
              min_usdt_swap: corridor.usdtToWbrl?.minSellHuman,
              as_of: corridor.asOf,
            },
            timestamp: new Date(nowFn()).toISOString(),
          });
        }

        if (request.method === "GET" && (path === "/self-agent" || path === "/api/self-agent/status")) {
          const explicitAddress = (url.searchParams.get("address") || "").trim();
          const queryAddress = (explicitAddress || cfg.selfAgentAddress || cfg.payTo).trim();
          const queryAgentId = url.searchParams.get("agentId") || (cfg.selfAgentId > 0 ? String(cfg.selfAgentId) : "");
          const bypassCache = url.searchParams.get("refresh") === "1";

          if (!/^0x[0-9a-fA-F]{40}$/.test(queryAddress)) {
            return jsonResponse({ error: "invalid_address", detail: "Expected 20-byte EVM address." }, 400);
          }

          let onChain = null;
          let rpcError = null;
          try {
            onChain = await selfAgentService.readOnChainStatus(addressToAgentKey(queryAddress), {
              rpcUrl: cfg.celoRpcUrl,
              registryAddress: cfg.selfAgentRegistry,
              bypassCache,
            });
          } catch (err) {
            rpcError = String(err?.message || err);
          }

          let effectiveAgentId =
            (onChain && onChain.agentId !== "0" ? onChain.agentId : "") ||
            (/^[1-9][0-9]*$/.test(queryAgentId) ? queryAgentId : "");
          const selfApiInfo = effectiveAgentId
            ? await selfAgentService.fetchSelfApiAgentInfo(effectiveAgentId, { chainId: cfg.chainId })
            : null;

          // Linked/wallet-free registrations mint an agent signing address distinct from the human owner wallet.
          // If no explicit ?address= override was passed and we have a configured SELF_AGENT_ID, verify it directly on-chain!
          if (!explicitAddress && effectiveAgentId && (!onChain || !onChain.isVerified)) {
            try {
              onChain = await selfAgentService.readOnChainStatusByAgentId(effectiveAgentId, {
                rpcUrl: cfg.celoRpcUrl,
                registryAddress: cfg.selfAgentRegistry,
                agentKey: selfApiInfo?.agentKey || null,
              });
              rpcError = null;
              if (onChain.agentId && onChain.agentId !== "0") {
                effectiveAgentId = onChain.agentId;
              }
            } catch (err) {
              rpcError = rpcError || String(err?.message || err);
            }
          }

          const resolvedAddress =
            !explicitAddress && selfApiInfo?.agentAddress && /^0x[0-9a-fA-F]{40}$/.test(selfApiInfo.agentAddress)
              ? selfApiInfo.agentAddress
              : queryAddress;
          const verifiedLive = Boolean(
            onChain?.isVerified && onChain?.isProofFresh && onChain?.providerMatchesSelf
          );
          const isSelfWallet =
            !explicitAddress ||
            queryAddress.toLowerCase() === cfg.payTo.toLowerCase() ||
            (Boolean(cfg.selfAgentAddress) && queryAddress.toLowerCase() === cfg.selfAgentAddress.toLowerCase());

          return jsonResponse({
            service: "upswing-brlrail-agent",
            track: "Track 3 — Verified Agent Payments (Self Agent ID)",
            chainId: cfg.chainId,
            network: CELO_CAIP2,
            contracts: {
              selfAgentRegistry: cfg.selfAgentRegistry,
              selfHumanProofProvider: cfg.selfHumanProofProvider,
              selfReputationRegistry: CONTRACTS.SELF_REPUTATION_REGISTRY,
              selfValidationRegistry: CONTRACTS.SELF_VALIDATION_REGISTRY,
              celoAgentVisa: CONTRACTS.CELO_AGENT_VISA,
            },
            queriedAddress: resolvedAddress,
            humanOwnerWallet: cfg.payTo,
            isOwnAgentWallet: isSelfWallet,
            verificationState: verifiedLive
              ? "verified_onchain"
              : rpcError
                ? "rpc_unavailable"
                : isSelfWallet
                  ? "pending_passport_scan"
                  : "unverified_agent",
            verifiedOnChain: verifiedLive,
            onChain,
            rpcError,
            selfApiInfo,
            judgeVerifyUrl: effectiveAgentId
              ? `${SELF_API_BASE}/api/agent/info/${cfg.chainId}/${effectiveAgentId}`
              : `${SELF_API_BASE}/api/agent/info/${cfg.chainId}/<agentId>`,
            identityGatedCapabilities: {
              strictVerifiedRoute: `${cfg.publicUrl}/v1/x402/verified-fx-quote`,
              unverifiedBehavior: "HTTP 403 Forbidden (rejected prior to x402 payment or quote)",
              verifiedX402DiscountPct: SELF_VERIFIED_X402_PRICING.discountPct,
              verifiedPriceUsdtAtomic: SELF_VERIFIED_X402_PRICING.usdtAtomic,
              verifiedPriceWbrlAtomic: SELF_VERIFIED_X402_PRICING.wbrlAtomic,
              standardPriceUsdtAtomic: X402_ASSETS.USDT.amount,
              perHumanNullifierDailyQuota: cfg.selfDailyQuotaPerHuman,
              sybilLimitSetting: cfg.selfSybilLimit,
              requiredHeaders: [SELF_HEADERS.SIGNATURE, SELF_HEADERS.TIMESTAMP, SELF_HEADERS.ADDRESS],
            },
            checkedAt: new Date(nowFn()).toISOString(),
          });
        }

        if ((request.method === "GET" || request.method === "POST") && path === "/api/self-agent/verify") {
          const rawBody = request.method === "POST" ? await request.text() : "";
          const verification = await selfAgentService.verifySignedRequest({
            request,
            rawBody,
            rpcUrl: cfg.celoRpcUrl,
            registryAddress: cfg.selfAgentRegistry,
            sybilLimit: cfg.selfSybilLimit,
          });
          return jsonResponse(verification, verification.valid ? 200 : 403, {
            "X-Self-Agent-Verified": verification.valid ? "true" : "false",
            ...(verification.agentId ? { "X-Self-Agent-Id": String(verification.agentId) } : {}),
          });
        }

        if (request.method === "GET" && (path === "/agent-vault" || path === "/api/agent-vault/status")) {
          const recentWebhooks = agentVaultTelemetry.getRecentEvents();
          return jsonResponse({
            service: "upswing-brlrail-agent",
            track: "Track 4 — Online & Onchain Checkout (Agent Vault)",
            chainId: cfg.chainId,
            network: CELO_CAIP2,
            integrationStatus: {
              connectorReady: true,
              zeroCredentialExposureEnforced: true,
              webhookSecretConfigured: Boolean(cfg.agentVaultWebhookSecret),
              agentVaultWalletConfigured: Boolean(cfg.agentVaultWalletAddress),
              agentVaultWalletAddress: cfg.agentVaultWalletAddress || null,
            },
            officialEndpoints: {
              mcpServer: cfg.agentVaultMcpUrl,
              httpApi: cfg.agentVaultApiUrl,
              proxyEnclaveWs: AGENT_VAULT_ENDPOINTS.PROXY_URL,
              walletDashboard: AGENT_VAULT_ENDPOINTS.WALLET_DASHBOARD_URL,
              playwrightSdkTarball: AGENT_VAULT_ENDPOINTS.PLAYWRIGHT_SDK_TARBALL,
            },
            workflow: {
              targetRegularWebsite: cfg.agentVaultTargetSite,
              cardSpendUsd: 0,
              web2AuthFlow: "Agent signs into regular website via fill_login with av_login_<label>_(email|password)_<uid> mock tokens inside URL-locked proxy enclave (zero passwords exposed to LLM context/logs).",
              onchainX402Flow: "Agent Vault Celo Mainnet wallet (av_wallet_<uid>) calls pay_request on https://gateway.usebuy.ai ($0.005 USDt) inside Agent Card spending rules.",
              spendLimitRuleDemo: {
                perTxLimitUsd: 0.01,
                dailyLimitUsd: 0.02,
                withinCapExampleUsd: 0.005,
                overCapExampleUsd: 0.05,
                expectedRefusalCode: "limit_reached",
              },
            },
            workerEndpoints: {
              status: `${cfg.publicUrl}/agent-vault`,
              tokenAndSpendValidator: `${cfg.publicUrl}/api/agent-vault/validate-tokens`,
              signedWebhookReceiver: `${cfg.publicUrl}/api/agent-vault/webhook`,
            },
            webhookTelemetry: {
              signatureHeader: "X-AgentPay-Signature",
              supportedEvents: AGENT_VAULT_WEBHOOK_EVENTS,
              recentEventCount: recentWebhooks.length,
              recentEvents: recentWebhooks,
            },
            checkedAt: new Date(nowFn()).toISOString(),
          });
        }

        if (request.method === "POST" && path === "/api/agent-vault/validate-tokens") {
          let payload;
          try {
            payload = await request.json();
          } catch {
            return jsonResponse({ error: "invalid_json", detail: "Expected JSON body." }, 400);
          }
          const report = validateAgentVaultAction(payload);
          return jsonResponse(report, report.verdict === "BLOCK" ? 403 : 200);
        }

        if (request.method === "POST" && path === "/api/agent-vault/webhook") {
          const rawBody = await request.text();
          if (!cfg.agentVaultWebhookSecret) {
            return jsonResponse(
              {
                error: "webhook_secret_not_configured",
                detail: "Bind AGENT_VAULT_WEBHOOK_SECRET (`whsec_...`) via `npx wrangler secret put AGENT_VAULT_WEBHOOK_SECRET`.",
              },
              503
            );
          }
          const sigHeader = request.headers.get("X-AgentPay-Signature");
          const sigCheck = await verifyAgentVaultWebhookSignature({
            rawBody,
            signatureHeader: sigHeader,
            secret: cfg.agentVaultWebhookSecret,
            nowMs: nowFn(),
          });
          if (!sigCheck.valid) {
            return jsonResponse({ error: sigCheck.code, detail: sigCheck.error }, 401);
          }
          let event;
          try {
            event = JSON.parse(rawBody);
          } catch {
            return jsonResponse({ error: "invalid_json", detail: "Signed webhook body is not valid JSON." }, 400);
          }
          const recorded = agentVaultTelemetry.recordEvent(event);
          return jsonResponse({ received: true, ...recorded }, 200);
        }

        if (request.method === "GET" && path === "/api/proofs") {
          return jsonResponse(LIVE_MAINNET_PROOFS, 200, {
            "Cache-Control": "public, max-age=60",
          });
        }

        if (request.method === "GET" && path === "/api/corridor/live") {
          const bypassCache = url.searchParams.get("refresh") === "1";
          const corridor = await fetchLiveCorridor(cfg, { bypassCache });
          return jsonResponse(corridor, 200, {
            "Cache-Control": "public, max-age=15",
          });
        }

        if (request.method === "GET" && path === "/") {
          const corridor = await fetchLiveCorridor(cfg);
          return new Response(renderDashboardHtml(cfg, corridor), {
            status: 200,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "X-Content-Type-Options": "nosniff",
              "Cache-Control": "public, max-age=15",
              ...buildCorsHeaders(),
            },
          });
        }

        // Track 3 STRICT Self Agent ID-gated x402 institutional corridor tier:
        // Unverified agents are turned away (HTTP 403); verified human-backed agents get 60% off x402 fee
        // and share a per-human ZK nullifier daily quota across all agents backed by the same person!
        if (request.method === "GET" && path === "/v1/x402/verified-fx-quote") {
          const selfCheck = await selfAgentService.verifySignedRequest({
            request,
            rawBody: "",
            rpcUrl: cfg.celoRpcUrl,
            registryAddress: cfg.selfAgentRegistry,
            sybilLimit: cfg.selfSybilLimit,
          });
          if (!selfCheck.valid) {
            return jsonResponse(
              {
                error: selfCheck.code,
                detail: selfCheck.error,
                access: "DENIED_UNVERIFIED_AGENT",
                selfAgentRegistry: cfg.selfAgentRegistry,
                howToVerify: "Register your agent with Self Agent ID on Celo Mainnet (https://docs.self.xyz/docs/agent-id/quickstart/) and sign requests via @selfxyz/agent-sdk.",
                unverifiedFallbackRoute: `${cfg.publicUrl}/v1/x402/fx-quote`,
              },
              403,
              { "X-Self-Agent-Verified": "false" }
            );
          }

          const quotaPeek = selfAgentService.checkAndConsumeHumanQuota({
            nullifier: selfCheck.nullifier,
            agentId: selfCheck.agentId,
            agentAddress: selfCheck.agentAddress,
            dailyLimit: cfg.selfDailyQuotaPerHuman,
            consume: false,
          });
          if (!quotaPeek.allowed) {
            return jsonResponse(
              {
                error: "human_nullifier_quota_exceeded",
                detail: `Daily subsidized institutional FX quota (${quotaPeek.dailyLimit}/day per verified human) exhausted across agents sharing human nullifier ${quotaPeek.nullifier}.`,
                selfIdentity: {
                  verified: true,
                  agentId: selfCheck.agentId,
                  agentAddress: selfCheck.agentAddress,
                  nullifier: selfCheck.nullifier,
                },
                humanQuota: quotaPeek,
                standardRateRoute: `${cfg.publicUrl}/v1/x402/fx-quote`,
              },
              429,
              {
                "X-Self-Agent-Verified": "true",
                "X-Self-Agent-Id": String(selfCheck.agentId),
                "X-Self-Human-Quota-Remaining": "0",
              }
            );
          }

          const amountUsd = Number(url.searchParams.get("amountUsd") || "100");
          const strict = url.searchParams.get("strict") === "1";

          return handlePaidX402({
            request,
            cfg,
            usdtAmount: SELF_VERIFIED_X402_PRICING.usdtAtomic,
            wbrlAmount: SELF_VERIFIED_X402_PRICING.wbrlAtomic,
            description:
              "Self-Verified Human-Backed Institutional BRL FX Corridor Quote (60% x402 fee discount, shared per-human ZK nullifier quota).",
            extraResponseHeaders: {
              "X-Self-Agent-Verified": "true",
              "X-Self-Agent-Id": String(selfCheck.agentId),
              "X-Self-Discount-Applied": `${SELF_VERIFIED_X402_PRICING.discountPct}%`,
              "X-Self-Human-Quota-Remaining": String(quotaPeek.remaining),
            },
            computePayload: async () => {
              const corridor = await fetchLiveCorridor(cfg);
              if (strict && corridor.source !== "live_textile_rfq") {
                throw new Error("Live Textile RFQ corridor unavailable in strict mode");
              }
              return {
                service: "upswing-brlrail-agent",
                endpoint: "/v1/x402/verified-fx-quote",
                tier: "SELF_HUMAN_VERIFIED_INSTITUTIONAL",
                discountPct: SELF_VERIFIED_X402_PRICING.discountPct,
                chainId: cfg.chainId,
                attributionTag: cfg.attributionTag,
                corridorSource: corridor.source,
                asOf: corridor.asOf,
                selfIdentity: {
                  verified: true,
                  agentId: selfCheck.agentId,
                  agentAddress: selfCheck.agentAddress,
                  nullifier: selfCheck.nullifier,
                  agentCountForHuman: selfCheck.agentCountForHuman,
                  proofExpiresAt: selfCheck.proofExpiresAt,
                  proofProvider: selfCheck.proofProvider,
                  judgeVerifyUrl: selfCheck.judgeVerifyUrl,
                },
                quote: computeRemittanceComparison(amountUsd, corridor),
                textileContracts: {
                  limitOrderReactor: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
                  vaultOrderExecutor: CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR,
                  feeController: CONTRACTS.TEXTILE_FEE_CONTROLLER,
                },
                generatedAt: new Date(nowFn()).toISOString(),
              };
            },
            onSettled: async () => {
              const consumed = selfAgentService.checkAndConsumeHumanQuota({
                nullifier: selfCheck.nullifier,
                agentId: selfCheck.agentId,
                agentAddress: selfCheck.agentAddress,
                dailyLimit: cfg.selfDailyQuotaPerHuman,
                consume: true,
              });
              return {
                bodyPatch: { humanQuota: consumed },
                headers: { "X-Self-Human-Quota-Remaining": String(consumed.remaining) },
              };
            },
          });
        }

        if (request.method === "GET" && (path === "/v1/x402/fx-quote" || path === "/api/v1/brl-signal")) {
          const amountUsd = Number(url.searchParams.get("amountUsd") || "100");
          const strict = url.searchParams.get("strict") === "1";

          // Optional Self Agent ID upgrade: if valid x-self-agent-* headers are provided and within human quota,
          // automatically apply the 60% verified-human x402 fee discount!
          let selfCheck = null;
          let discountApplied = false;
          if (request.headers.get(SELF_HEADERS.SIGNATURE) && request.headers.get(SELF_HEADERS.TIMESTAMP)) {
            selfCheck = await selfAgentService.verifySignedRequest({
              request,
              rawBody: "",
              rpcUrl: cfg.celoRpcUrl,
              registryAddress: cfg.selfAgentRegistry,
              sybilLimit: cfg.selfSybilLimit,
            });
            if (selfCheck.valid) {
              const quotaPeek = selfAgentService.checkAndConsumeHumanQuota({
                nullifier: selfCheck.nullifier,
                agentId: selfCheck.agentId,
                agentAddress: selfCheck.agentAddress,
                dailyLimit: cfg.selfDailyQuotaPerHuman,
                consume: false,
              });
              discountApplied = quotaPeek.allowed;
            }
          }

          return handlePaidX402({
            request,
            cfg,
            usdtAmount: discountApplied ? SELF_VERIFIED_X402_PRICING.usdtAtomic : X402_ASSETS.USDT.amount,
            wbrlAmount: discountApplied ? SELF_VERIFIED_X402_PRICING.wbrlAtomic : X402_ASSETS.WBRL.amount,
            description:
              "Live Celo Mainnet USDt <-> Ripio wBRL institutional FX corridor quote, depth-interpolated rate, Ripio PIX off-ramp link, and traditional wire savings breakdown.",
            extraResponseHeaders: discountApplied
              ? {
                  "X-Self-Agent-Verified": "true",
                  "X-Self-Agent-Id": String(selfCheck.agentId),
                  "X-Self-Discount-Applied": `${SELF_VERIFIED_X402_PRICING.discountPct}%`,
                }
              : {},
            computePayload: async () => {
              const corridor = await fetchLiveCorridor(cfg);
              if (strict && corridor.source !== "live_textile_rfq") {
                throw new Error("Live Textile RFQ corridor unavailable in strict mode");
              }
              return {
                service: "upswing-brlrail-agent",
                endpoint: "/v1/x402/fx-quote",
                tier: discountApplied ? "SELF_HUMAN_VERIFIED_DISCOUNT" : "STANDARD",
                discountPct: discountApplied ? SELF_VERIFIED_X402_PRICING.discountPct : 0,
                chainId: cfg.chainId,
                attributionTag: cfg.attributionTag,
                corridorSource: corridor.source,
                asOf: corridor.asOf,
                ...(discountApplied
                  ? {
                      selfIdentity: {
                        verified: true,
                        agentId: selfCheck.agentId,
                        agentAddress: selfCheck.agentAddress,
                        nullifier: selfCheck.nullifier,
                        judgeVerifyUrl: selfCheck.judgeVerifyUrl,
                      },
                    }
                  : {}),
                quote: computeRemittanceComparison(amountUsd, corridor),
                textileContracts: {
                  limitOrderReactor: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
                  vaultOrderExecutor: CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR,
                  feeController: CONTRACTS.TEXTILE_FEE_CONTROLLER,
                },
                generatedAt: new Date(nowFn()).toISOString(),
              };
            },
            onSettled: discountApplied
              ? async () => {
                  const consumed = selfAgentService.checkAndConsumeHumanQuota({
                    nullifier: selfCheck.nullifier,
                    agentId: selfCheck.agentId,
                    agentAddress: selfCheck.agentAddress,
                    dailyLimit: cfg.selfDailyQuotaPerHuman,
                    consume: true,
                  });
                  return {
                    bodyPatch: { humanQuota: consumed },
                    headers: { "X-Self-Human-Quota-Remaining": String(consumed.remaining) },
                  };
                }
              : null,
          });
        }

        if (
          (request.method === "GET" || request.method === "POST") &&
          (path === "/v1/x402/guard-check" || path === "/api/v1/remittance-plan")
        ) {
          let params = {
            targetContract: url.searchParams.get("target") || CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
            amountUsd: Number(url.searchParams.get("amountUsd") || "25"),
            dailyCapUsd: Number(url.searchParams.get("dailyCapUsd") || "50"),
            maxSlippageBps: Number(url.searchParams.get("maxSlippageBps") || "75"),
            roundTrip: url.searchParams.get("roundTrip") === "true",
          };
          const rawBody = request.method === "POST" ? await request.text() : "";
          if (request.method === "POST" && rawBody) {
            try {
              const body = JSON.parse(rawBody);
              if (body && typeof body === "object") {
                params = {
                  targetContract: body.target || body.targetContract || params.targetContract,
                  amountUsd: Number(body.amountUsd ?? params.amountUsd),
                  dailyCapUsd: Number(body.dailyCapUsd ?? params.dailyCapUsd),
                  maxSlippageBps: Number(body.maxSlippageBps ?? params.maxSlippageBps),
                  roundTrip: Boolean(body.roundTrip ?? params.roundTrip),
                };
              }
            } catch {
              // ignore non-JSON body and use query defaults
            }
          }

          let selfCheck = null;
          if (request.headers.get(SELF_HEADERS.SIGNATURE) && request.headers.get(SELF_HEADERS.TIMESTAMP)) {
            selfCheck = await selfAgentService.verifySignedRequest({
              request,
              rawBody,
              rpcUrl: cfg.celoRpcUrl,
              registryAddress: cfg.selfAgentRegistry,
              sybilLimit: cfg.selfSybilLimit,
            });
          }

          return handlePaidX402({
            request,
            cfg,
            description:
              "Zero-Ruin pre-trade corridor & contract allowlist safety verifier for Celo Mainnet autonomous agents (validates Textile/Altana/Permit2 allowlist, blocks 18-dec fee-adapter traps, enforces slippage & spend caps).",
            extraResponseHeaders: selfCheck?.valid
              ? {
                  "X-Self-Agent-Verified": "true",
                  "X-Self-Agent-Id": String(selfCheck.agentId),
                }
              : {},
            computePayload: async () => {
              const corridor = await fetchLiveCorridor(cfg);
              return {
                service: "upswing-brlrail-agent",
                endpoint: "/v1/x402/guard-check",
                attributionTag: cfg.attributionTag,
                guard: evaluateGuardCheck({ ...params, corridor, selfAgentVerification: selfCheck }),
                generatedAt: new Date(nowFn()).toISOString(),
              };
            },
          });
        }

        if (request.method === "POST" && path === "/mcp") {
          return handleMcp(request, cfg);
        }

        return jsonResponse(
          {
            error: "not_found",
            path,
            availableEndpoints: [
              "GET /",
              "GET /health",
              "GET /agent.json",
              "GET /.well-known/agent-card.json",
              "GET /self-agent",
              "GET|POST /api/self-agent/verify",
              "GET /agent-vault",
              "POST /api/agent-vault/validate-tokens",
              "POST /api/agent-vault/webhook",
              "GET /api/corridor/live",
              "GET /v1/x402/fx-quote",
              "GET /v1/x402/verified-fx-quote",
              "GET|POST /v1/x402/guard-check",
              "POST /mcp",
            ],
          },
          404
        );
      } catch (err) {
        return jsonResponse(
          {
            error: "internal_error",
            detail: String(err?.message || err),
          },
          500
        );
      }
    },
  };
}

export default createWorker();
