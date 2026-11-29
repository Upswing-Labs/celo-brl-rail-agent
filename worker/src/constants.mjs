/**
 * Upswing BRL-Rail Agent — Verified Celo Mainnet (42220) Constants, Contracts, x402 Assets & Live Proofs.
 */
import { SELF_CONTRACTS } from "./self_agent_id.mjs";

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
    independentPublicGoodsPayout: {
      recipientName: "Celo Public Goods (CeloPG) Official Multi-Signature Safe",
      recipientAddress: "0x85910bE70D7eBF149918ed96eF8BE175A0639c33",
      token: "USDt",
      amountHuman: "0.10",
      txHash: "0x84ac81342828ec2192468127b173640f507b35131e3961d50ce131992ba96382",
      blockNumber: 84029580,
      erc8021Verified: true,
    },
  },
  track2AltanaSmartWallet: {
    status: "LIVE_CONFIRMED",
    walletAddress: "0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7",
    explorerUrl: "https://explorer.altana.network/account/0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7",
    grantSessionTx: "0xf70a9c2f332892009f9b2ef5c31d887cccca9687404cd95609ba503169250401",
    inCapExecutionTx: "0x301b05e741ea8a45a834b573e7f7b21070baffa8463192f0cb5641be25b98109",
    killSwitchRevokeTx: "0xce2763f4ebf0be12c03b5435d95f269f4c19287fec21638f132535a7d4d68ae1",
    postRevokeBlocked: true,
    productReviewIssue: "https://github.com/altananetwork/altana-sdk/issues/177",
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

