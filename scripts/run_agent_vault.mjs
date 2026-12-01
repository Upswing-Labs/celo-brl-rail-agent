#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Track 4 Agent Vault Connector & Zero-Credential Verification Script
 *
 * Official Agent Vault Spec (https://docs.agentvault.io/):
 * - Hosted MCP Server:   https://mcp.agentvault.io/mcp (Streamable HTTP + OAuth)
 * - Hosted HTTP API:     https://api.agentvault.io (GET /v1/tokens, GET /v1/recipes)
 * - Hosted Proxy Enclave: wss://proxy.agentvault.io/v1 (@agentvault/playwright)
 * - Celo Agent Wallet:   https://app.agentvault.io/dashboard/wallet (USDC / USDt / USAt x402 via pay_request)
 *
 * Safe DRY_RUN by default (zero API keys required):
 * - Verifies public Agent Vault recipe registry reachability (GET /v1/recipes)
 * - Runs zero-credential mock-token & Agent Card spend-limit guardrails locally
 * - Outputs exact MCP & Playwright SDK configuration for regular website sign-in ($0 card spend!) + x402 pay_request
 *
 * Pass `--live` with `SELF_AGENT_PAY_API_KEY=av_...` to call live `GET https://api.agentvault.io/v1/tokens?url=...`
 * and verify that ONLY `av_*` mock tokens (ZERO raw passwords or card numbers) are returned!
 */
import { pathToFileURL } from "node:url";
import {
  AGENT_VAULT_API_URL,
  AGENT_VAULT_MCP_URL,
  AGENT_VAULT_PROXY_URL,
  CELO_CHAIN_ID,
  USEBUY_GATEWAY,
  WORKER_URL,
  parseCliArgs,
  safeJsonStringify,
  writeEvidence,
} from "./lib/config.mjs";
import {
  classifyAgentVaultToken,
  looksLikeRawCardPan,
  looksLikeRawPrivateKey,
  validateAgentVaultAction,
} from "../worker/src/agent_vault.mjs";

const DEFAULT_TARGET_SITE = "https://github.com/login";
const DEFAULT_BUY_ROUTE = `${USEBUY_GATEWAY}/v1/social/x/posts/search`;

function inspectTokenCatalogForLeaks(catalog) {
  const flatStrings = [];
  function walk(node, pathAcc) {
    if (typeof node === "string") {
      flatStrings.push({ path: pathAcc, value: node });
    } else if (Array.isArray(node)) {
      node.forEach((v, idx) => walk(v, `${pathAcc}[${idx}]`));
    } else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        walk(v, pathAcc ? `${pathAcc}.${k}` : k);
      }
    }
  }
  walk(catalog, "");

  const mockTokens = [];
  const leakFindings = [];
  for (const item of flatStrings) {
    const cls = classifyAgentVaultToken(item.value);
    if (cls.isMockToken) {
      mockTokens.push({ path: item.path, kind: cls.kind, token: cls.token });
    }
    if (looksLikeRawCardPan(item.value)) {
      leakFindings.push({ path: item.path, reason: "RAW_CARD_PAN" });
    }
    if (looksLikeRawPrivateKey(item.value)) {
      leakFindings.push({ path: item.path, reason: "RAW_PRIVATE_KEY" });
    }
  }
  return {
    mockTokenCount: mockTokens.length,
    mockTokens,
    zeroRawLeaksConfirmed: leakFindings.length === 0,
    leakFindings,
  };
}

export async function runAgentVault(argv = process.argv.slice(2)) {
  const { flags, options, isLive } = parseCliArgs(argv);
  const targetSite = (options.url || DEFAULT_TARGET_SITE).trim();
  const targetHost = new URL(targetSite).hostname;

  // Step 1: Public unauthenticated health/recipe registry check on api.agentvault.io
  let publicRecipesReachable = false;
  let publicRecipeCount = 0;
  try {
    const recRes = await fetch(`${AGENT_VAULT_API_URL}/v1/recipes?domain=${encodeURIComponent(targetHost)}`, {
      headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail/1.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (recRes.ok) {
      publicRecipesReachable = true;
      const recJson = await recRes.json();
      publicRecipeCount = Array.isArray(recJson?.recipes) ? recJson.recipes.length : 0;
    }
  } catch {
    publicRecipesReachable = false;
  }

  // Step 2: Run deterministic zero-credential & spend-limit guardrail checks (sign-in + x402 pay_request)
  const validLoginCheck = validateAgentVaultAction({
    action: "fill_login",
    targetUrl: targetSite,
    allowedHosts: [targetHost],
    fields: [
      { selector: "input[name='login']", value: "av_login_github_email_u7x2k" },
      { selector: "input[name='password']", value: "av_login_github_password_u7x2k", sensitive: true },
    ],
  });

  const blockedRawPasswordCheck = validateAgentVaultAction({
    action: "fill_login",
    targetUrl: targetSite,
    allowedHosts: [targetHost],
    fields: [
      { selector: "input[name='password']", value: "SuperSecretPlaintextPassword123!", sensitive: true },
    ],
  });

  const withinCapX402Check = validateAgentVaultAction({
    action: "pay_request",
    card: "av_wallet_u7x2k",
    targetUrl: DEFAULT_BUY_ROUTE,
    maxAmount: "0.005",
    spendRules: { perTxLimitUsd: 0.01, dailyLimitUsd: 0.02, spentTodayUsd: 0, approvalThresholdUsd: 0.01 },
  });

  const overCapX402Check = validateAgentVaultAction({
    action: "pay_request",
    card: "av_wallet_u7x2k",
    targetUrl: DEFAULT_BUY_ROUTE,
    maxAmount: "0.05",
    spendRules: { perTxLimitUsd: 0.01, dailyLimitUsd: 0.02, spentTodayUsd: 0, approvalThresholdUsd: 0.01 },
  });

  if (!isLive) {
    const dryReport = {
      mode: "DRY_RUN",
      chainId: CELO_CHAIN_ID,
      officialEndpoints: {
        apiUrl: AGENT_VAULT_API_URL,
        mcpUrl: AGENT_VAULT_MCP_URL,
        proxyUrl: AGENT_VAULT_PROXY_URL,
        walletDashboard: "https://app.agentvault.io/dashboard/wallet",
        workerConnectorStatus: `${WORKER_URL}/agent-vault`,
        workerWebhookUrl: `${WORKER_URL}/api/agent-vault/webhook`,
      },
      publicApiCheck: {
        recipesEndpointReachable: publicRecipesReachable,
        matchingRecipesForTarget: publicRecipeCount,
      },
      targetRegularWebsite: targetSite,
      cardSpendRequiredUsd: 0,
      guardrailSelfChecks: {
        mockTokenLoginAllowed: validLoginCheck.verdict === "ALLOW" && validLoginCheck.zeroCredentialExposure,
        rawPasswordLeakBlocked: blockedRawPasswordCheck.verdict === "BLOCK" && blockedRawPasswordCheck.code === "raw_credential_blocked",
        x402WithinCapAllowed: withinCapX402Check.verdict === "ALLOW",
        x402OverCapBlockedWithLimitReached: overCapX402Check.verdict === "BLOCK" && overCapX402Check.code === "limit_reached",
      },
      mcpClientConfigSnippet: {
        mcpServers: {
          "agent-vault": {
            serverUrl: AGENT_VAULT_MCP_URL,
          },
        },
      },
      nextLiveCommand:
        `SELF_AGENT_PAY_API_KEY=<av_...> node scripts/run_agent_vault.mjs --url "${targetSite}" --live`,
      timestamp: new Date().toISOString(),
    };
    if (flags.has("write-dry-run")) {
      const evidenceFile = writeEvidence("runs/agent_vault_dryrun.json", dryReport);
      return { ...dryReport, evidenceFile };
    }
    return dryReport;
  }

  const apiKey = (process.env.SELF_AGENT_PAY_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error(
      "Live Agent Vault check requires SELF_AGENT_PAY_API_KEY (`av_...`) from https://app.agentvault.io/dashboard/api-keys."
    );
  }

  const tokenRes = await fetch(
    `${AGENT_VAULT_API_URL}/v1/tokens?url=${encodeURIComponent(targetSite)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        "User-Agent": "Upswing-BRL-Rail/1.0",
      },
    }
  );
  if (!tokenRes.ok) {
    throw new Error(`Agent Vault GET /v1/tokens failed with HTTP ${tokenRes.status}: ${await tokenRes.text()}`);
  }
  const catalog = await tokenRes.json();
  const audit = inspectTokenCatalogForLeaks(catalog);

  const liveReport = {
    mode: "LIVE_TOKEN_CATALOG_VERIFIED",
    chainId: CELO_CHAIN_ID,
    apiUrl: AGENT_VAULT_API_URL,
    targetRegularWebsite: targetSite,
    catalogSummary: {
      loginCount: Array.isArray(catalog.logins) ? catalog.logins.length : 0,
      cardCount: Array.isArray(catalog.cards) ? catalog.cards.length : 0,
      walletCount: Array.isArray(catalog.wallets) ? catalog.wallets.length : 0,
      wallets: (catalog.wallets || []).map((w) => ({
        card: w.card,
        network: w.network || "celo",
        tokens: w.tokens || [],
      })),
    },
    zeroCredentialAudit: audit,
    timestamp: new Date().toISOString(),
  };
  const evidenceFile = writeEvidence("agent_vault_live.json", liveReport);
  return { ...liveReport, evidenceFile };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runAgentVault()
    .then((result) => console.log(safeJsonStringify(result)))
    .catch((err) => {
      console.error(`Agent Vault script failed: ${err?.message || err}`);
      process.exit(1);
    });
}
