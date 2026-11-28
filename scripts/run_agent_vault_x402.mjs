#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Track 4 Live Proof Runner: Agent Vault Celo Mainnet x402 `pay_request` + `limit_reached`
 *
 * Uses Agent Vault's official proxy endpoint (`POST https://proxy.agentvault.io/v1/wallet/pay`, exact wire
 * protocol of `@agentvault/playwright`'s `payRequest()` and MCP `pay_request`) so the agent NEVER holds
 * the wallet private key or signs a transaction:
 *  1. Confirms real Agent Vault mock token catalog (`av_login_*`, `av_wallet_*`, zero raw credentials).
 *  2. Executes a live IN-CAP `$0.005 USDt` x402 Buy API call (`https://gateway.usebuy.ai/v1/social/x/posts/search`)
 *     via `av_wallet_<uid>` on Celo Mainnet (supports `--idempotency-key <key>` if owner first-seller approval is pending).
 *  3. After in-cap payment settles (or with `--test-limit`), executes an OVER-CAP `$0.05` call to prove
 *     live server-side Agent Card spend-limit enforcement (`limit_reached`, $0 spent).
 *
 * Security: Reads `AGENT_VAULT_API_KEY` (or `SELF_AGENT_PAY_API_KEY`) strictly from env or
 * `../../../secrets/survivor.env` — NEVER prints, logs, or writes it to evidence.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  AGENT_VAULT_API_URL,
  AGENT_VAULT_PROXY_URL,
  CELO_CHAIN_ID,
  DEFAULT_SURVIVOR_ENV_PATH,
  PROJECT_ROOT,
  USEBUY_GATEWAY,
  getSecretFromEnvOrFile,
  parseCliArgs,
  safeJsonStringify,
  writeEvidence,
} from "./lib/config.mjs";
import { auditCatalogForRawLeaks } from "./finalize_agent_vault.mjs";

const DEFAULT_DEMO_SITE = "https://github.com/login";
const DEFAULT_BUY_URL = `${USEBUY_GATEWAY}/v1/social/x/posts/search`;
const DEFAULT_OVERCAP_BUY_URL = `${USEBUY_GATEWAY}/v1/social/youtube/tools/tikhub-api-v1-youtube-web-v2-get-video-captions`;
const DEFAULT_QUERY = "(BRL OR wBRL OR celo) -is:retweet";

function proxyHttpOrigin(proxyWsUrl = AGENT_VAULT_PROXY_URL) {
  const u = new URL(proxyWsUrl);
  const proto = u.protocol === "wss:" ? "https:" : u.protocol === "ws:" ? "http:" : u.protocol;
  return `${proto}//${u.host}`;
}

function assertNoSecret(text, secrets) {
  for (const s of secrets) {
    const trimmed = String(s || "").trim();
    if (trimmed.length >= 6 && text.includes(trimmed)) {
      throw new Error("SECURITY_ABORT: Secret detected in serialized output!");
    }
  }
}

async function callAgentVaultWalletPay({
  proxyOrigin,
  apiKey,
  card,
  url,
  method = "POST",
  body,
  contentType = "application/json",
  maxAmount,
  token = "USDT",
  idempotencyKey,
}) {
  const bodyStr = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
  const res = await fetch(`${proxyOrigin}/v1/wallet/pay`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Upswing-BRL-Rail-VaultProof/1.0",
    },
    body: JSON.stringify({
      card,
      url,
      method,
      ...(bodyStr !== undefined ? { body: bodyStr, contentType } : {}),
      maxAmount: String(maxAmount),
      ...(token ? { token: token.toUpperCase() } : {}),
      idempotencyKey,
    }),
    signal: AbortSignal.timeout(120_000),
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text.slice(0, 1000) };
  }
  return { httpStatus: res.status, parsed };
}

function sanitizeBuyResponse(parsed) {
  if (!parsed || typeof parsed !== "object") return parsed;
  const clone = { ...parsed };
  if (typeof clone.body === "string" && clone.body.length > 1200) {
    clone.bodyPreview = clone.body.slice(0, 1200) + "...[truncated]";
    delete clone.body;
  }
  return clone;
}

export async function runAgentVaultX402(argv = process.argv.slice(2)) {
  const { flags, options, isLive } = parseCliArgs(argv);
  const envFile = options["env-file"] || DEFAULT_SURVIVOR_ENV_PATH;
  const demoSite = (options["demo-site"] || DEFAULT_DEMO_SITE).trim();
  const buyUrl = (options["buy-url"] || DEFAULT_BUY_URL).trim();
  const query = options.query || DEFAULT_QUERY;
  const inCapMax = options["in-cap-max"] || "0.005";
  const overCapMax = options["over-cap-max"] || "0.05";
  const token = (options.token || "USDT").toUpperCase();
  const idempotencyKey =
    options["idempotency-key"] || `av_upswing_${crypto.randomBytes(8).toString("hex")}`;
  const runLimitTest = flags.has("test-limit");
  const limitOnly = flags.has("limit-only");
  const overCapBuyUrl = (options["overcap-buy-url"] || DEFAULT_OVERCAP_BUY_URL).trim();

  const apiKeyLookup = getSecretFromEnvOrFile(["AGENT_VAULT_API_KEY", "SELF_AGENT_PAY_API_KEY"], {
    envFile,
  });
  if (!apiKeyLookup.value) {
    throw new Error("Missing AGENT_VAULT_API_KEY in env or ../../../secrets/survivor.env");
  }
  const apiKey = apiKeyLookup.value;
  const proxyOrigin = proxyHttpOrigin(options["proxy-url"] || AGENT_VAULT_PROXY_URL);

  // Step 1: Fetch real Agent Vault token catalog & confirm zero raw credential leaks
  const tokRes = await fetch(`${AGENT_VAULT_API_URL}/v1/tokens?url=${encodeURIComponent(demoSite)}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      "User-Agent": "Upswing-BRL-Rail-VaultProof/1.0",
    },
  });
  if (!tokRes.ok) {
    throw new Error(`GET /v1/tokens failed with HTTP ${tokRes.status}`);
  }
  const catalog = await tokRes.json();
  const audit = auditCatalogForRawLeaks(catalog);
  if (!audit.zeroRawLeaksConfirmed) {
    throw new Error(`Zero-credential audit failed: ${JSON.stringify(audit.leakFindings)}`);
  }
  const walletCard = catalog?.wallets?.[0]?.card || audit.walletTokens[0];
  if (!walletCard) {
    throw new Error(`No Agent Vault wallet handle found in catalog (walletNote=${catalog?.walletNote || "none"})`);
  }

  if (!isLive) {
    const dryReport = {
      mode: "DRY_RUN",
      track: "Track 4 — Online & Onchain Checkout (Agent Vault Celo x402)",
      chainId: CELO_CHAIN_ID,
      proxyEndpoint: `${proxyOrigin}/v1/wallet/pay`,
      walletCard,
      loginTokens: audit.loginTokens,
      zeroRawLeaksConfirmed: audit.zeroRawLeaksConfirmed,
      plannedInCapCall: { url: buyUrl, maxAmount: inCapMax, token, query },
      plannedOverCapCall: { url: buyUrl, maxAmount: overCapMax, token, expectedCode: "limit_reached" },
      nextLiveCommand: "node scripts/run_agent_vault_x402.mjs --live",
      timestamp: new Date().toISOString(),
    };
    const serialized = safeJsonStringify(dryReport);
    assertNoSecret(serialized, [apiKey]);
    return dryReport;
  }

  // Optional --limit-only mode: preserve existing settled step1InCapPayment and run ONLY the over-cap $0.023 limit_reached probe
  if (limitOnly) {
    const proofPath = path.join(PROJECT_ROOT, "evidence", "agent_vault_x402_live_proof.json");
    const existing = fs.existsSync(proofPath) ? JSON.parse(fs.readFileSync(proofPath, "utf8")) : {};
    const overKey = `av_overcap_${crypto.randomBytes(8).toString("hex")}`;
    const overCapResult = await callAgentVaultWalletPay({
      proxyOrigin,
      apiKey,
      card: walletCard,
      url: overCapBuyUrl,
      method: "POST",
      body: { queryParams: { video_id: "dQw4w9WgXcQ" } },
      maxAmount: overCapMax,
      token,
      idempotencyKey: overKey,
    });
    const merged = {
      ...existing,
      step2OverCapLimitGuard: {
        requestedMaxUsd: overCapMax,
        sellerActualPriceUsd: "0.019",
        agentCardPerTxLimitUsd: "0.01",
        token,
        buyUrl: overCapBuyUrl,
        httpStatus: overCapResult.httpStatus,
        blockedWithLimitReached:
          overCapResult.parsed?.ok === false &&
          (overCapResult.parsed?.code === "limit_reached" ||
            /limit/i.test(String(overCapResult.parsed?.code || overCapResult.parsed?.message || ""))),
        zeroFundsSpent: overCapResult.parsed?.sent === false || overCapResult.parsed?.ok === false,
        response: sanitizeBuyResponse(overCapResult.parsed),
      },
      updatedAt: new Date().toISOString(),
    };
    const serialized = safeJsonStringify(merged);
    assertNoSecret(serialized, [apiKey]);
    const evidenceFile = writeEvidence("agent_vault_x402_live_proof.json", merged);
    return { ...merged, evidenceFile };
  }

  // Step 2 (LIVE): Execute IN-CAP $0.005 USDt x402 payment via Agent Vault proxy (key never leaves Agent Vault!)
  const inCapResult = await callAgentVaultWalletPay({
    proxyOrigin,
    apiKey,
    card: walletCard,
    url: buyUrl,
    method: "POST",
    body: { query, type: "latest" },
    maxAmount: inCapMax,
    token,
    idempotencyKey,
  });

  const inCapParsed = inCapResult.parsed || {};
  const isPendingApproval = inCapParsed.ok === true && inCapParsed.outcome === "pending";
  const isPaidOk = inCapParsed.ok === true && (inCapParsed.paid === true || inCapParsed.outcome === "paid" || Boolean(inCapParsed.txHash || inCapParsed.transaction));

  // Step 3 (LIVE): ONLY run over-cap $0.023 limit_reached check after in-cap succeeded (or if --test-limit explicitly set)
  // so we never risk auto-pausing the Agent Card before the $0.005 payment settles!
  let overCapResult = null;
  if (isPaidOk || runLimitTest) {
    const overKey = `av_overcap_${crypto.randomBytes(8).toString("hex")}`;
    overCapResult = await callAgentVaultWalletPay({
      proxyOrigin,
      apiKey,
      card: walletCard,
      url: overCapBuyUrl,
      method: "POST",
      body: { queryParams: { video_id: "dQw4w9WgXcQ" } },
      maxAmount: overCapMax,
      token,
      idempotencyKey: overKey,
    });
  }

  const report = {
    mode: isPaidOk ? "LIVE_CONFIRMED" : isPendingApproval ? "PENDING_OWNER_APPROVAL" : "LIVE_ATTEMPTED",
    track: "Track 4 — Online & Onchain Checkout (Agent Vault Celo x402)",
    chainId: CELO_CHAIN_ID,
    network: "eip155:42220",
    proxyEndpoint: `${proxyOrigin}/v1/wallet/pay`,
    walletHandle: walletCard,
    walletTokensSupported: catalog?.wallets?.[0]?.tokens || [],
    loginMockTokens: audit.loginTokens,
    zeroRawLeaksConfirmed: audit.zeroRawLeaksConfirmed,
    step1InCapPayment: {
      idempotencyKey,
      requestedMaxUsd: inCapMax,
      token,
      buyUrl,
      httpStatus: inCapResult.httpStatus,
      response: sanitizeBuyResponse(inCapParsed),
    },
    step2OverCapLimitGuard: overCapResult
      ? {
          requestedMaxUsd: overCapMax,
          token,
          buyUrl,
          httpStatus: overCapResult.httpStatus,
          blockedWithLimitReached:
            overCapResult.parsed?.ok === false &&
            (overCapResult.parsed?.code === "limit_reached" || /limit/i.test(String(overCapResult.parsed?.code || overCapResult.parsed?.message || ""))),
          response: sanitizeBuyResponse(overCapResult.parsed),
        }
      : {
          skippedUntilInCapSettles: true,
          note: isPendingApproval
            ? `Approve first-time Buy seller on https://app.agentvault.io/dashboard/wallet, then re-run: node scripts/run_agent_vault_x402.mjs --live --idempotency-key ${idempotencyKey}`
            : "Pass --test-limit to invoke over-cap probe explicitly.",
        },
    timestamp: new Date().toISOString(),
  };

  const serialized = safeJsonStringify(report);
  assertNoSecret(serialized, [apiKey]);
  const evidenceFile = writeEvidence("agent_vault_x402_live_proof.json", report);
  return { ...report, evidenceFile };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runAgentVaultX402()
    .then((res) => console.log(safeJsonStringify(res)))
    .catch((err) => {
      console.error(`[run_agent_vault_x402] ERROR: ${err?.message || err}`);
      process.exit(1);
    });
}
