/**
 * Upswing BRL-Rail Agent — ERC-8004 Metadata & x402 v2 Challenge Builders.
 */
import { CELO_CAIP2, CONTRACTS, LIVE_MAINNET_PROOFS, SELF_VERIFIED_X402_PRICING, X402_ASSETS } from "./constants.mjs";
import { SELF_API_BASE, SELF_CONTRACTS, SELF_HEADERS } from "./self_agent_id.mjs";
import { AGENT_VAULT_ENDPOINTS } from "./agent_vault.mjs";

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
        name: "altana-smart-wallet",
        endpoint: `${cfg.publicUrl}/altana`,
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
        name: "Live Textile RFQ Preview (Free, Read-Only Edge Proxy)",
        method: "GET",
        url: `${cfg.publicUrl}/api/corridor/preview`,
        pricing: "free",
      },
      {
        name: "Verified Celo Mainnet Proof Ledger (All 4 Loops House Tracks)",
        method: "GET",
        url: `${cfg.publicUrl}/api/proofs`,
        pricing: "free",
      },
      {
        name: "Altana EIP-7702 Smart Agentic Wallet Status & Kill-Switch Proof",
        method: "GET",
        url: `${cfg.publicUrl}/altana`,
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

export function buildAltanaStatus(cfg, nowMs = Date.now(), liveOnChainVerification = null) {
  const proof = LIVE_MAINNET_PROOFS.track2AltanaSmartWallet;
  return {
    service: "upswing-brlrail-agent",
    track: "Smart Agentic Wallets (Altana EIP-7702)",
    chainId: cfg.chainId,
    network: CELO_CAIP2,
    attributionTag: cfg.attributionTag,
    contracts: {
      keyStore: CONTRACTS.ALTANA_KEYSTORE,
      keyStoreController: CONTRACTS.ALTANA_KEYSTORE_CONTROLLER,
      orchestrator: CONTRACTS.ALTANA_ORCHESTRATOR,
      accountImplementation: CONTRACTS.ALTANA_ACCOUNT_IMPL,
    },
    smartWallet: {
      address: proof.walletAddress,
      explorerUrl: proof.explorerUrl,
      status: proof.status,
    },
    liveProofs: {
      grantSessionTx: proof.grantSessionTx,
      grantSessionCeloscan: `https://celoscan.io/tx/${proof.grantSessionTx}`,
      inCapExecutionTx: proof.inCapExecutionTx,
      inCapExecutionCeloscan: `https://celoscan.io/tx/${proof.inCapExecutionTx}`,
      inCapExecutionNote: "Allowlisted zero-risk approve(LimitOrderReactor, 0) probe executed via session key.",
      killSwitchRevokeTx: proof.killSwitchRevokeTx,
      killSwitchRevokeCeloscan: `https://celoscan.io/tx/${proof.killSwitchRevokeTx}`,
      postRevokeBlocked: proof.postRevokeBlocked,
      productReviewIssue: proof.productReviewIssue,
    },
    liveOnChainVerification,
    spendGuardPolicy: {
      dailyCaps: { usdt: "5.00", wbrl: "30.00", celo: "0.50" },
      expiryTtl: "24h (expiryUnix 1795979137 / 2026-11-29T19:05:37Z, revoked early via kill-switch)",
      allowlistedContracts: [
        CONTRACTS.USDT,
        CONTRACTS.WBRL,
        CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
        CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR,
        CONTRACTS.PERMIT2,
      ],
      killSwitch: "1-tx revokeSession() on Account + KeyStore",
    },
    checkedAt: new Date(nowMs).toISOString(),
  };
}

function summarizeReceipt(txHash, receipt) {
  if (!receipt || typeof receipt !== "object") {
    return { txHash, verifiedOnChain: false, status: "unavailable" };
  }
  const ok = String(receipt.status || "").toLowerCase() === "0x1";
  return {
    txHash,
    verifiedOnChain: ok,
    status: ok ? "success" : String(receipt.status || "failed"),
    blockNumber: receipt.blockNumber ? Number.parseInt(receipt.blockNumber, 16) : null,
    from: receipt.from || null,
    to: receipt.to || null,
    gasUsed: receipt.gasUsed ? Number.parseInt(receipt.gasUsed, 16) : null,
  };
}

export async function buildAltanaStatusLive(cfg, { fetchFn = fetch, nowMs = Date.now() } = {}) {
  const proof = LIVE_MAINNET_PROOFS.track2AltanaSmartWallet;
  let liveVerification = { source: "unavailable", verifiedCount: 0, totalExpected: 3 };
  try {
    const batch = [
      { jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [proof.walletAddress, "latest"] },
      { jsonrpc: "2.0", id: 2, method: "eth_getTransactionReceipt", params: [proof.grantSessionTx] },
      { jsonrpc: "2.0", id: 3, method: "eth_getTransactionReceipt", params: [proof.inCapExecutionTx] },
      { jsonrpc: "2.0", id: 4, method: "eth_getTransactionReceipt", params: [proof.killSwitchRevokeTx] },
    ];
    const res = await fetchFn(cfg.celoRpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(batch),
    });
    if (res && res.ok) {
      const payload = await res.json();
      const rows = Array.isArray(payload) ? payload : [];
      const byId = new Map(rows.map((r) => [r?.id, r?.result]));
      const codeHex = typeof byId.get(1) === "string" ? byId.get(1) : "";
      const eip7702Delegated = codeHex.toLowerCase().startsWith("0xef0100");
      const delegatedTarget = eip7702Delegated && codeHex.length >= 48 ? `0x${codeHex.slice(8, 48)}` : null;
      const grant = summarizeReceipt(proof.grantSessionTx, byId.get(2));
      const exec = summarizeReceipt(proof.inCapExecutionTx, byId.get(3));
      const revoke = summarizeReceipt(proof.killSwitchRevokeTx, byId.get(4));
      const verifiedCount = [grant, exec, revoke].filter((r) => r.verifiedOnChain).length;
      liveVerification = {
        source: "celo_mainnet_rpc_live",
        rpcUrl: cfg.celoRpcUrl,
        eip7702Delegated,
        delegatedTarget,
        verifiedCount,
        totalExpected: 3,
        allReceiptsConfirmed: verifiedCount === 3,
        receipts: { grantSession: grant, inCapExecution: exec, killSwitchRevoke: revoke },
      };
    }
  } catch (err) {
    liveVerification = { source: "rpc_error", error: String(err?.message || err).slice(0, 140), verifiedCount: 0, totalExpected: 3 };
  }
  return buildAltanaStatus(cfg, nowMs, liveVerification);
}

