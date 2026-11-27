#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Track 4 (Agent Vault) 1-Click Verification & Evidence Finalizer
 *
 * Cuts Owner post-vault-setup verification to ONE command:
 *   Dry-run (safe, zero API keys required):
 *     node scripts/finalize_agent_vault.mjs --demo-site https://github.com/login --dry-run
 *   Live (uses AGENT_VAULT_API_KEY or SELF_AGENT_PAY_API_KEY from ../../../secrets/survivor.env):
 *     node scripts/finalize_agent_vault.mjs --demo-site https://github.com/login --webhook-secret-env --live
 *
 * Security guarantee:
 * - Reads `AGENT_VAULT_API_KEY` (or `SELF_AGENT_PAY_API_KEY`) and optional `AGENT_VAULT_WEBHOOK_SECRET`
 *   strictly from process.env or `../../../secrets/survivor.env` — NEVER prints, logs, or writes them.
 * - Asserts ZERO raw credentials (passwords, card PANs, private keys) appear in token catalogs or evidence.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  AGENT_VAULT_API_URL,
  AGENT_VAULT_MCP_URL,
  AGENT_VAULT_PROXY_URL,
  CELO_CHAIN_ID,
  DEFAULT_SURVIVOR_ENV_PATH,
  PROJECT_ROOT,
  USEBUY_GATEWAY,
  WORKER_URL,
  getSecretFromEnvOrFile,
  parseCliArgs,
  safeJsonStringify,
} from "./lib/config.mjs";
import {
  classifyAgentVaultToken,
  computeAgentVaultWebhookSignature,
  looksLikeRawCardPan,
  looksLikeRawPrivateKey,
} from "../worker/src/agent_vault.mjs";
import { createWorker } from "../worker/src/index.mjs";

const DEFAULT_DEMO_SITE = "https://github.com/login";
const DEFAULT_BUY_ROUTE = `${USEBUY_GATEWAY}/v1/social/x/posts/search`;

function writeEvidenceAt(projectRoot, filename, payload) {
  const evidenceDir = path.join(projectRoot, "evidence");
  fs.mkdirSync(evidenceDir, { recursive: true });
  const outPath = path.join(evidenceDir, filename);
  fs.writeFileSync(outPath, `${safeJsonStringify(payload)}\n`, "utf8");
  return outPath;
}

export function auditCatalogForRawLeaks(catalog) {
  const strings = [];
  function walk(node, pathAcc) {
    if (typeof node === "string") {
      strings.push({ path: pathAcc, value: node });
    } else if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, `${pathAcc}[${i}]`));
    } else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        walk(v, pathAcc ? `${pathAcc}.${k}` : k);
      }
    }
  }
  walk(catalog, "");

  const mockTokens = [];
  const leakFindings = [];
  for (const item of strings) {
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
    loginTokens: mockTokens.filter((t) => t.kind === "login").map((t) => t.token),
    walletTokens: mockTokens.filter((t) => t.kind === "wallet").map((t) => t.token),
    zeroRawLeaksConfirmed: leakFindings.length === 0,
    leakFindings,
  };
}

async function postWorkerGuardrail(fetchFn, workerUrl, payload) {
  const res = await fetchFn(`${workerUrl}/api/agent-vault/validate-tokens`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Upswing-BRL-Rail-Finalizer/1.0",
    },
    body: JSON.stringify(payload),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { httpStatus: res.status, body };
}

async function runLiveGuardrailSuite(fetchFn, workerUrl, { demoSite, demoHost, loginFields, walletToken }) {
  const allowLogin = await postWorkerGuardrail(fetchFn, workerUrl, {
    action: "fill_login",
    targetUrl: demoSite,
    allowedHosts: [demoHost],
    fields: loginFields,
  });

  const blockRawPassword = await postWorkerGuardrail(fetchFn, workerUrl, {
    action: "fill_login",
    targetUrl: demoSite,
    allowedHosts: [demoHost],
    fields: [{ selector: "input[name='password']", value: "PlaintextLeakProbe2026!", sensitive: true }],
  });

  const allowX402 = await postWorkerGuardrail(fetchFn, workerUrl, {
    action: "pay_request",
    card: walletToken,
    targetUrl: DEFAULT_BUY_ROUTE,
    maxAmount: "0.005",
    spendRules: { perTxLimitUsd: 0.01, dailyLimitUsd: 0.02, spentTodayUsd: 0, approvalThresholdUsd: 0.01 },
  });

  const blockOverCap = await postWorkerGuardrail(fetchFn, workerUrl, {
    action: "pay_request",
    card: walletToken,
    targetUrl: DEFAULT_BUY_ROUTE,
    maxAmount: "0.05",
    spendRules: { perTxLimitUsd: 0.01, dailyLimitUsd: 0.02, spentTodayUsd: 0, approvalThresholdUsd: 0.01 },
  });

  const checks = {
    mockTokenLoginAllowed:
      allowLogin.httpStatus === 200 &&
      allowLogin.body?.verdict === "ALLOW" &&
      allowLogin.body?.zeroCredentialExposure === true,
    rawPasswordLeakBlocked:
      blockRawPassword.httpStatus === 403 &&
      blockRawPassword.body?.verdict === "BLOCK" &&
      blockRawPassword.body?.code === "raw_credential_blocked",
    x402WithinCapAllowed:
      allowX402.httpStatus === 200 && allowX402.body?.verdict === "ALLOW",
    x402OverCapBlockedWithLimitReached:
      blockOverCap.httpStatus === 403 &&
      blockOverCap.body?.verdict === "BLOCK" &&
      blockOverCap.body?.code === "limit_reached",
  };

  return {
    endpoint: `${workerUrl}/api/agent-vault/validate-tokens`,
    allPassed: Object.values(checks).every(Boolean),
    checks,
    responses: {
      mockTokenLogin: { httpStatus: allowLogin.httpStatus, verdict: allowLogin.body?.verdict, code: allowLogin.body?.code },
      rawPasswordBlock: { httpStatus: blockRawPassword.httpStatus, verdict: blockRawPassword.body?.verdict, code: blockRawPassword.body?.code },
      x402WithinCap: { httpStatus: allowX402.httpStatus, verdict: allowX402.body?.verdict, code: allowX402.body?.code },
      x402OverCapLimitReached: { httpStatus: blockOverCap.httpStatus, verdict: blockOverCap.body?.verdict, code: blockOverCap.body?.code },
    },
  };
}

async function runLocalSignedWebhookSelfTest({ webhookSecret = "", workerUrl }) {
  const usedEphemeralTestSecret = !webhookSecret;
  const effectiveSecret = webhookSecret || "whsec_dryrun_ephemeral_local_verification_only";
  const nowMs = Date.now();
  const tsSec = String(Math.floor(nowMs / 1000));
  const worker = createWorker({ now: () => nowMs });
  const env = { AGENT_VAULT_WEBHOOK_SECRET: effectiveSecret };

  const payload = JSON.stringify({
    id: `evt_dryrun_${tsSec}`,
    type: "limit_threshold",
    created_at: nowMs,
    agent_card_id: "card_upswing_brlrail",
    data: { host: "gateway.usebuy.ai", window: "daily", test: true },
  });
  const validHex = await computeAgentVaultWebhookSignature(payload, tsSec, effectiveSecret);
  const webhookUrl = `${workerUrl}/api/agent-vault/webhook`;

  const rTampered = await worker.fetch(
    new Request(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-AgentPay-Signature": `t=${tsSec},v1=deadbeef00` },
      body: payload,
    }),
    env
  );
  const rValid = await worker.fetch(
    new Request(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-AgentPay-Signature": `t=${tsSec},v1=${validHex}` },
      body: payload,
    }),
    env
  );
  const bValid = await rValid.json();

  const rDup = await worker.fetch(
    new Request(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-AgentPay-Signature": `t=${tsSec},v1=${validHex}` },
      body: payload,
    }),
    env
  );
  const bDup = await rDup.json();

  const checks = {
    tamperedSignatureRejected401: rTampered.status === 401,
    validHmacSignatureAccepted200: rValid.status === 200 && bValid?.received === true && bValid?.duplicate === false,
    duplicateRetryDeduplicated: rDup.status === 200 && bDup?.duplicate === true,
  };
  return {
    allPassed: Object.values(checks).every(Boolean),
    usedEphemeralTestSecret,
    checks,
  };
}

function assertNoSecretLeaks(serialized, secretValues) {
  for (const s of secretValues) {
    const trimmed = String(s || "").trim();
    if (trimmed.length >= 6 && serialized.includes(trimmed)) {
      throw new Error("SECURITY_ABORT: Detected secret value inside evidence payload!");
    }
  }
}

export async function runFinalizeAgentVault(
  argv = process.argv.slice(2),
  deps = {}
) {
  const { flags, options, isLive } = parseCliArgs(argv);
  const projectRoot = deps.projectRoot || PROJECT_ROOT;
  const fetchFn = deps.fetchFn || ((u, init) => fetch(u, init));
  const envFile = options["env-file"] || deps.envFile || DEFAULT_SURVIVOR_ENV_PATH;
  const envObj = deps.env || process.env;
  const demoSite = (options["demo-site"] || options.url || DEFAULT_DEMO_SITE).trim();
  const demoUrl = new URL(demoSite);
  const demoHost = demoUrl.hostname.toLowerCase();
  const hostSlug =
    demoHost.replace(/^www\./, "").split(".")[0].replace(/[^a-z0-9]/gi, "").toLowerCase() || "site";

  const apiUrl = (options["api-url"] || AGENT_VAULT_API_URL).replace(/\/+$/, "");
  const workerUrl = (options["worker-url"] || WORKER_URL).replace(/\/+$/, "");
  const webhookEnvVarName =
    typeof options["webhook-secret-env"] === "string" && options["webhook-secret-env"].trim()
      ? options["webhook-secret-env"].trim()
      : "AGENT_VAULT_WEBHOOK_SECRET";
  const isDryRun = flags.has("dry-run") || !isLive;

  const apiKeyLookup = getSecretFromEnvOrFile(
    ["AGENT_VAULT_API_KEY", "SELF_AGENT_PAY_API_KEY"],
    { envFile, env: envObj }
  );
  const webhookSecretLookup = getSecretFromEnvOrFile(
    [webhookEnvVarName, "AGENT_VAULT_WEBHOOK_SECRET"],
    { envFile, env: envObj }
  );

  // 1. Live api.agentvault.io reachability check (public /v1/recipes)
  let recipesReachable = false;
  let recipesHttpStatus = 0;
  let recipesCount = 0;
  try {
    const rRec = await fetchFn(`${apiUrl}/v1/recipes?domain=${encodeURIComponent(demoHost)}`, {
      headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail-Finalizer/1.0" },
    });
    recipesHttpStatus = rRec.status;
    if (rRec.ok) {
      recipesReachable = true;
      const recJson = await rRec.json();
      recipesCount = Array.isArray(recJson?.recipes) ? recJson.recipes.length : 0;
    }
  } catch {
    recipesReachable = false;
  }

  // 2. Live Worker /agent-vault status check
  const rStatus = await fetchFn(`${workerUrl}/agent-vault`, {
    headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail-Finalizer/1.0" },
  });
  const workerStatusBody = rStatus.ok ? await rStatus.json() : null;
  const workerStatusOk = Boolean(
    rStatus.ok &&
      workerStatusBody?.integrationStatus?.connectorReady === true &&
      workerStatusBody?.integrationStatus?.zeroCredentialExposureEnforced === true
  );

  // ── DRY-RUN MODE ────────────────────────────────────────────────────────────
  if (isDryRun) {
    const guardrailSuite = await runLiveGuardrailSuite(fetchFn, workerUrl, {
      demoSite,
      demoHost,
      loginFields: [
        { selector: "input[name='login']", value: `av_login_${hostSlug}_email_dryrun01` },
        { selector: "input[name='password']", value: `av_login_${hostSlug}_password_dryrun01`, sensitive: true },
      ],
      walletToken: "av_wallet_dryrun01",
    });

    const webhookSelfTest = await runLocalSignedWebhookSelfTest({
      webhookSecret: webhookSecretLookup.value,
      workerUrl,
    });

    const allPassed = Boolean(
      recipesReachable && workerStatusOk && guardrailSuite.allPassed && webhookSelfTest.allPassed
    );

    const dryReport = {
      mode: "DRY_RUN",
      track: "Track 4 — Online & Onchain Checkout (Agent Vault)",
      chainId: CELO_CHAIN_ID,
      demoSite,
      demoHost,
      cardSpendRequiredUsd: 0,
      allPassed,
      secretsReadiness: {
        apiKeyConfigured: Boolean(apiKeyLookup.value),
        apiKeySource: apiKeyLookup.source,
        apiKeyVarChecked: ["AGENT_VAULT_API_KEY", "SELF_AGENT_PAY_API_KEY"],
        webhookSecretConfigured: Boolean(webhookSecretLookup.value),
        webhookSecretSource: webhookSecretLookup.source,
        webhookSecretVarChecked: webhookEnvVarName,
        workerWebhookSecretBound: Boolean(workerStatusBody?.integrationStatus?.webhookSecretConfigured),
      },
      agentVaultApiReachability: {
        apiUrl,
        recipesEndpointReachable: recipesReachable,
        httpStatus: recipesHttpStatus,
        recipesReturned: recipesCount,
      },
      liveWorkerStatus: {
        url: `${workerUrl}/agent-vault`,
        ok: workerStatusOk,
        httpStatus: rStatus.status,
      },
      liveWorkerGuardrailSuite: guardrailSuite,
      localSignedWebhookSuite: webhookSelfTest,
      officialEndpoints: {
        mcpUrl: AGENT_VAULT_MCP_URL,
        apiUrl,
        proxyUrl: AGENT_VAULT_PROXY_URL,
        walletDashboard: "https://app.agentvault.io/dashboard/wallet",
      },
      nextLiveCommand: `node scripts/finalize_agent_vault.mjs --demo-site "${demoSite}" --webhook-secret-env --live`,
      timestamp: new Date().toISOString(),
    };

    assertNoSecretLeaks(safeJsonStringify(dryReport), [apiKeyLookup.value, webhookSecretLookup.value]);
    const evidenceFile = writeEvidenceAt(projectRoot, "agent_vault_finalizer_dryrun.json", dryReport);

    if (!allPassed) {
      throw new Error(
        `Agent Vault dry-run failed (recipesReachable=${recipesReachable}, workerStatusOk=${workerStatusOk}, guardrails=${guardrailSuite.allPassed}, webhook=${webhookSelfTest.allPassed}).`
      );
    }
    return { ...dryReport, evidenceFile };
  }

  // ── LIVE VERIFICATION MODE ──────────────────────────────────────────────────
  if (!apiKeyLookup.value) {
    throw new Error(
      `Live Agent Vault verification requires AGENT_VAULT_API_KEY (or SELF_AGENT_PAY_API_KEY) in process.env or ../../../secrets/survivor.env.`
    );
  }

  const tokenRes = await fetchFn(
    `${apiUrl}/v1/tokens?url=${encodeURIComponent(demoSite)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKeyLookup.value}`,
        Accept: "application/json",
        "User-Agent": "Upswing-BRL-Rail-Finalizer/1.0",
      },
    }
  );
  if (!tokenRes.ok) {
    throw new Error(`Agent Vault GET /v1/tokens failed with HTTP ${tokenRes.status}`);
  }
  const catalog = await tokenRes.json();
  const audit = auditCatalogForRawLeaks(catalog);
  if (!audit.zeroRawLeaksConfirmed) {
    throw new Error(`Zero-credential audit detected raw leak findings: ${JSON.stringify(audit.leakFindings)}`);
  }

  // Pick real mock tokens returned by GET /v1/tokens (fallback cleanly if login/wallet not yet populated)
  const emailToken =
    audit.loginTokens.find((t) => /_(email|username)_/i.test(t)) ||
    `av_login_${hostSlug}_email_fallback01`;
  const passwordToken =
    audit.loginTokens.find((t) => /_password_/i.test(t)) ||
    `av_login_${hostSlug}_password_fallback01`;
  const walletToken = audit.walletTokens[0] || "av_wallet_fallback01";

  const guardrailSuite = await runLiveGuardrailSuite(fetchFn, workerUrl, {
    demoSite,
    demoHost,
    loginFields: [
      { selector: "input[name='login']", value: emailToken },
      { selector: "input[name='password']", value: passwordToken, sensitive: true },
    ],
    walletToken,
  });
  if (!guardrailSuite.allPassed) {
    throw new Error(
      `Live Worker guardrail check failed: ${JSON.stringify(guardrailSuite.checks)}`
    );
  }

  const localWebhookSuite = await runLocalSignedWebhookSelfTest({
    webhookSecret: webhookSecretLookup.value,
    workerUrl,
  });

  // Optional live Worker signed webhook probe when secret is present BOTH locally and bound on edge
  let liveWebhookProbe = { attempted: false, passed: null, note: "Webhook secret not bound on both local env and live Worker." };
  if (webhookSecretLookup.value && workerStatusBody?.integrationStatus?.webhookSecretConfigured === true) {
    const nowMs = Date.now();
    const tsSec = String(Math.floor(nowMs / 1000));
    const whBody = JSON.stringify({
      id: `evt_live_verify_${tsSec}`,
      type: "limit_threshold",
      created_at: nowMs,
      agent_card_id: "card_upswing_brlrail",
      data: { host: "gateway.usebuy.ai", window: "daily", test: true },
    });
    const sigHex = await computeAgentVaultWebhookSignature(whBody, tsSec, webhookSecretLookup.value);
    const whRes = await fetchFn(`${workerUrl}/api/agent-vault/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-AgentPay-Signature": `t=${tsSec},v1=${sigHex}`,
      },
      body: whBody,
    });
    const whJson = whRes.ok ? await whRes.json() : null;
    liveWebhookProbe = {
      attempted: true,
      httpStatus: whRes.status,
      passed: whRes.status === 200 && whJson?.received === true,
      eventType: whJson?.event?.type || "limit_threshold",
    };
  }

  // Update enrollment_config.json demo site if changed
  const enrollmentPath = path.join(projectRoot, "enrollment_config.json");
  if (fs.existsSync(enrollmentPath)) {
    const enrollment = JSON.parse(fs.readFileSync(enrollmentPath, "utf8"));
    enrollment.agent_vault_target_website = demoSite;
    enrollment.agent_vault_verified_utc = new Date().toISOString();
    fs.writeFileSync(enrollmentPath, `${JSON.stringify(enrollment, null, 2)}\n`, "utf8");
  }

  const verifiedReport = {
    mode: "LIVE_VERIFIED",
    track: "Track 4 — Online & Onchain Checkout (Agent Vault)",
    chainId: CELO_CHAIN_ID,
    demoSite,
    demoHost,
    cardSpendRequiredUsd: 0,
    apiKeySource: apiKeyLookup.source,
    agentVaultApi: {
      apiUrl,
      recipesReachable,
      tokensEndpointStatus: tokenRes.status,
      loginCount: Array.isArray(catalog.logins) ? catalog.logins.length : 0,
      cardCount: Array.isArray(catalog.cards) ? catalog.cards.length : 0,
      walletCount: Array.isArray(catalog.wallets) ? catalog.wallets.length : 0,
      usedRealLoginTokens: audit.loginTokens.length >= 2,
      usedRealWalletToken: audit.walletTokens.length >= 1,
      wallets: (catalog.wallets || []).map((w) => ({
        card: w.card,
        network: w.network || "celo",
        tokens: w.tokens || [],
      })),
    },
    zeroCredentialAudit: {
      mockTokenCount: audit.mockTokenCount,
      loginTokenCount: audit.loginTokens.length,
      walletTokenCount: audit.walletTokens.length,
      mockTokens: audit.mockTokens,
      zeroRawLeaksConfirmed: audit.zeroRawLeaksConfirmed,
    },
    liveWorkerGuardrailSuite: guardrailSuite,
    localSignedWebhookSuite: localWebhookSuite,
    liveWebhookProbe,
    officialEndpoints: {
      mcpUrl: AGENT_VAULT_MCP_URL,
      apiUrl,
      proxyUrl: AGENT_VAULT_PROXY_URL,
      workerStatus: `${workerUrl}/agent-vault`,
      workerValidator: `${workerUrl}/api/agent-vault/validate-tokens`,
      workerWebhook: `${workerUrl}/api/agent-vault/webhook`,
    },
    timestamp: new Date().toISOString(),
  };

  assertNoSecretLeaks(safeJsonStringify(verifiedReport), [apiKeyLookup.value, webhookSecretLookup.value]);
  const evidenceFile = writeEvidenceAt(projectRoot, "agent_vault_verified.json", verifiedReport);
  return { ...verifiedReport, evidenceFile };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runFinalizeAgentVault()
    .then((result) => console.log(safeJsonStringify(result)))
    .catch((err) => {
      console.error(`[finalize_agent_vault] ERROR: ${err?.message || err}`);
      process.exit(1);
    });
}
