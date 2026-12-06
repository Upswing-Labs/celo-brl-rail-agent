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


import {
  ALLOWLISTED_CONTRACTS,
  BLOCKED_FEE_ADAPTERS,
  CELO_CAIP2,
  CELO_CHAIN_ID,
  CONTRACTS,
  DEFAULT_ATTRIBUTION_TAG,
  DEFAULT_ERC8004_AGENT_ID,
  DEFAULT_FACILITATOR_URL,
  DEFAULT_PAY_TO,
  DEFAULT_PUBLIC_URL,
  DEFAULT_REPO_URL,
  DEFAULT_TEXTILE_API,
  LIVE_MAINNET_PROOFS,
  SELF_VERIFIED_X402_PRICING,
  X402_ASSETS,
} from "./constants.mjs";
import {
  computeRemittanceComparison,
  createLiveCorridorFetcher,
  evaluateGuardCheck,
  fetchLiveTextilePreview,
  formatAtomicUnits,
  interpolateCorridorOutput,
  roundNum,
} from "./corridor_fx.mjs";
import { buildAgentMetadata, buildAltanaStatusLive, buildX402Challenge } from "./agent_metadata.mjs";
import { ICON_SVG, renderDashboardHtml } from "./dashboard_html.mjs";
import { handleMcp } from "./mcp.mjs";

export {
  ALLOWLISTED_CONTRACTS,
  BLOCKED_FEE_ADAPTERS,
  CELO_CAIP2,
  CELO_CHAIN_ID,
  CONTRACTS,
  DEFAULT_ATTRIBUTION_TAG,
  DEFAULT_ERC8004_AGENT_ID,
  DEFAULT_FACILITATOR_URL,
  DEFAULT_PAY_TO,
  DEFAULT_PUBLIC_URL,
  DEFAULT_REPO_URL,
  DEFAULT_TEXTILE_API,
  LIVE_MAINNET_PROOFS,
  SELF_VERIFIED_X402_PRICING,
  X402_ASSETS,
  buildAgentMetadata,
  buildX402Challenge,
  computeRemittanceComparison,
  evaluateGuardCheck,
  fetchLiveTextilePreview,
  formatAtomicUnits,
  interpolateCorridorOutput,
  roundNum,
};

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


export function createWorker(deps = {}) {
  const fetchFn = deps.fetchFn || ((input, init) => fetch(input, init));
  const nowFn = deps.now || (() => Date.now());
  const cacheTtlMs = deps.cacheTtlMs ?? 30_000;
  const selfAgentService = createSelfAgentService({ fetchFn, nowFn, cacheTtlMs });
  const agentVaultTelemetry = createAgentVaultTelemetryStore();
  const fetchLiveCorridor = createLiveCorridorFetcher({ fetchFn, nowFn, cacheTtlMs });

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

        if (request.method === "GET" && (path === "/altana" || path === "/api/altana/status")) {
          return jsonResponse(await buildAltanaStatusLive(cfg, { fetchFn, nowMs: nowFn() }), 200, {
            "Cache-Control": "public, max-age=15",
          });
        }

        if (request.method === "GET" && path === "/api/corridor/live") {
          const bypassCache = url.searchParams.get("refresh") === "1";
          const corridor = await fetchLiveCorridor(cfg, { bypassCache });
          return jsonResponse(corridor, 200, {
            "Cache-Control": "public, max-age=15",
          });
        }

        if (request.method === "GET" && path === "/api/corridor/preview") {
          const pairKey = (url.searchParams.get("pair") || "usdt-wbrl").toLowerCase();
          const amountParam = url.searchParams.get("amount") || null;
          try {
            const preview = await fetchLiveTextilePreview(cfg, {
              pairKey,
              amountHuman: amountParam,
              fetchFn,
              contracts: CONTRACTS,
            });
            return jsonResponse(preview, preview.ok ? 200 : 502, {
              "Cache-Control": "no-store",
            });
          } catch (err) {
            return jsonResponse({ error: String(err?.message || err) }, 400);
          }
        }

        if (request.method === "GET" && path === "/") {
          const corridor = await fetchLiveCorridor(cfg);
          return new Response(renderDashboardHtml(cfg, corridor, { CONTRACTS, LIVE_MAINNET_PROOFS }), {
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
            const isMissingNullifier = quotaPeek.code === "self_agent_nullifier_missing";
            return jsonResponse(
              {
                error: isMissingNullifier ? "self_agent_nullifier_missing" : "human_nullifier_quota_exceeded",
                detail: isMissingNullifier
                  ? "Verified agent returned a zero/missing ZK human nullifier (fail-closed denial)."
                  : `Daily subsidized institutional FX quota (${quotaPeek.dailyLimit}/day per verified human, per-isolate in-memory bucket) exhausted for nullifier ${quotaPeek.nullifier}.`,
                selfIdentity: {
                  verified: !isMissingNullifier,
                  agentId: selfCheck.agentId,
                  agentAddress: selfCheck.agentAddress,
                  nullifier: selfCheck.nullifier,
                },
                humanQuota: quotaPeek,
                standardRateRoute: `${cfg.publicUrl}/v1/x402/fx-quote`,
              },
              isMissingNullifier ? 403 : 429,
              {
                "X-Self-Agent-Verified": isMissingNullifier ? "false" : "true",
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
                textileRfqPreview: await fetchLiveTextilePreview(cfg, {
                  pairKey: "usdt-wbrl",
                  amountHuman: String(Math.max(1, Number(amountUsd) || 100)),
                  fetchFn,
                  contracts: CONTRACTS,
                }),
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
              : selfCheck && !selfCheck.valid
                ? {
                    "X-Self-Agent-Verified": "false",
                    "X-Self-Verification-Error": String(selfCheck.code || "self_agent_invalid"),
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
          return handleMcp(request, cfg, { fetchLiveCorridor, selfAgentService, jsonResponse });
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
              "GET /api/proofs",
              "GET /altana",
              "GET /self-agent",
              "GET|POST /api/self-agent/verify",
              "GET /agent-vault",
              "POST /api/agent-vault/validate-tokens",
              "POST /api/agent-vault/webhook",
              "GET /api/corridor/live",
              "GET /api/corridor/preview",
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
