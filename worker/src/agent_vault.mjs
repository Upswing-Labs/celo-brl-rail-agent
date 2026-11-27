/**
 * Agent Vault — Track 4 Zero-Credential Mock-Token Guardrail, URL-Locking Validator & HMAC Webhook Verifier
 *
 * Matches official Agent Vault specifications (https://docs.agentvault.io/):
 * - Hosted MCP Server:   https://mcp.agentvault.io/mcp (Streamable HTTP + OAuth)
 * - Hosted HTTP API:     https://api.agentvault.io (GET /v1/tokens, GET /v1/recipes, POST /v1/logins/requests)
 * - Hosted Proxy Enclave: wss://proxy.agentvault.io/v1 (@agentvault/playwright)
 * - Celo Agent Wallet:   https://app.agentvault.io/dashboard/wallet (USDC / USDt / USAt x402 via pay_request)
 * - Webhooks:            X-AgentPay-Signature: t=<unix_sec>,v1=<hex_hmac_sha256(t + "." + rawBody, whsec_...)>
 *
 * Zero-Credential-Exposure Guarantee:
 * The agent NEVER receives or submits raw passwords, card PANs, CVVs, or wallet private keys — ONLY
 * Agent Vault mock tokens (`av_login_*`, `av_card_*`, `av_id_*`, `av_addr_*`, `av_wallet_*`) resolved
 * at fill-time inside Agent Vault's URL-locked proxy enclave.
 */

export const AGENT_VAULT_ENDPOINTS = Object.freeze({
  APP_URL: "https://app.agentvault.io",
  WALLET_DASHBOARD_URL: "https://app.agentvault.io/dashboard/wallet",
  API_URL: "https://api.agentvault.io",
  MCP_URL: "https://mcp.agentvault.io/mcp",
  PROXY_URL: "wss://proxy.agentvault.io/v1",
  PLAYWRIGHT_SDK_TARBALL: "https://app.agentvault.io/sdk/agentvault-playwright.tgz",
  DOCS_URL: "https://docs.agentvault.io",
});

// Exact token grammar from https://docs.agentvault.io/reference/token-grammar.md
export const AGENT_VAULT_TOKEN_PATTERNS = Object.freeze({
  identity: /^av_id_(?:[a-z0-9_]+_)?(?:first_name|last_name|full_name|email|phone|phone_country|phone_national|phone_area|phone_prefix|phone_line|dob|dob_day|dob_month|dob_year|dob_mdy|dob_dmy|gender|title)_[a-z0-9]+$/i,
  address: /^av_addr_[a-z0-9_]+_(?:street1|street2|city|state|zip|country)_[a-z0-9]+$/i,
  login: /^av_login_[a-z0-9_]+_(?:username|email|password|totp)_[a-z0-9]+$/i,
  card: /^av_card_[0-9]+_(?:number|cvv)_[a-z0-9]+$/i,
  wallet: /^av_wallet_[a-z0-9]+$/i,
});

export const AGENT_VAULT_WEBHOOK_EVENTS = Object.freeze([
  "card_fill",
  "denied_fill",
  "limit_threshold",
  "auto_pause",
  "approval_required",
  "approval_expired",
]);

const ALLOWED_PAY_REQUEST_HOSTS = new Set(["gateway.usebuy.ai", "usebuy.ai"]);

export function classifyAgentVaultToken(value) {
  const s = String(value || "").trim();
  for (const [kind, rx] of Object.entries(AGENT_VAULT_TOKEN_PATTERNS)) {
    if (rx.test(s)) {
      return { isMockToken: true, kind, token: s };
    }
  }
  return { isMockToken: false, kind: null, token: s };
}

/**
 * Luhn check to detect raw credit/debit card numbers so raw PANs are ALWAYS blocked before leaving agent runtime.
 */
export function looksLikeRawCardPan(value) {
  const digits = String(value || "").replace(/[\s-]/g, "");
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number.parseInt(digits[i], 10);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function looksLikeRawPrivateKey(value) {
  return /^0x[0-9a-fA-F]{64}$/.test(String(value || "").trim());
}

/**
 * Checks Agent Vault URL locking: targetUrl's hostname must equal loginHost or be a strict subdomain of it.
 */
export function isUrlLockedHostAllowed(targetUrl, allowedHosts = []) {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return allowedHosts.some((raw) => {
      const h = String(raw || "")
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "");
      return Boolean(h) && (host === h || host.endsWith(`.${h}`));
    });
  } catch {
    return false;
  }
}

/**
 * Validates an Agent Vault action payload (either `fill_login`, `fill_checkout`, or `pay_request`):
 * - Enforces ZERO raw credentials (passwords, PANs, CVVs, private keys)
 * - Enforces official `av_*` mock token grammar on all sensitive fields
 * - Enforces Agent Vault URL-locking (`destination_unauthorized`) and Buy host rules (`host_not_allowed`)
 * - Enforces Agent Card spending limit rules (`limit_reached`, `approval_required`)
 */
export function validateAgentVaultAction(payload = {}) {
  const action = String(payload.action || "fill_login").trim().toLowerCase();
  const targetUrl = String(payload.targetUrl || payload.url || "").trim();
  const allowedHosts = Array.isArray(payload.allowedHosts) ? payload.allowedHosts : ["github.com", "ripio.com"];
  const fields = Array.isArray(payload.fields) ? payload.fields : [];
  const rules = payload.spendRules || {};
  const perTxLimitUsd = Number(rules.perTxLimitUsd ?? 0.01);
  const dailyLimitUsd = Number(rules.dailyLimitUsd ?? 0.02);
  const spentTodayUsd = Number(rules.spentTodayUsd ?? 0);
  const approvalThresholdUsd = Number(rules.approvalThresholdUsd ?? 0.01);

  const checks = [];
  const violations = [];
  let errorCode = null;

  if (action === "pay_request") {
    const walletToken = String(payload.card || payload.walletToken || "").trim();
    const tokenInfo = classifyAgentVaultToken(walletToken);
    if (!tokenInfo.isMockToken || tokenInfo.kind !== "wallet") {
      errorCode = errorCode || "invalid_wallet_token";
      violations.push("RAW_OR_INVALID_WALLET_TOKEN");
      checks.push({
        id: "wallet_mock_token",
        passed: false,
        detail: "pay_request requires an Agent Vault mock wallet token matching av_wallet_<userId>.",
      });
    } else {
      checks.push({
        id: "wallet_mock_token",
        passed: true,
        detail: `Verified Agent Vault wallet mock token (${walletToken}); private key stays inside Agent Vault custody.`,
      });
    }

    let parsedUrl = null;
    try {
      parsedUrl = new URL(targetUrl);
    } catch {
      parsedUrl = null;
    }

    const hostAllowed =
      parsedUrl &&
      parsedUrl.protocol === "https:" &&
      ALLOWED_PAY_REQUEST_HOSTS.has(parsedUrl.hostname.toLowerCase());
    if (!hostAllowed) {
      errorCode = errorCode || "host_not_allowed";
      violations.push("HOST_NOT_ALLOWED_FOR_PAY_REQUEST");
      checks.push({
        id: "buy_route_host_lock",
        passed: false,
        detail: "Agent Vault pay_request only routes to https://gateway.usebuy.ai or https://usebuy.ai/google/*.",
      });
    } else {
      checks.push({
        id: "buy_route_host_lock",
        passed: true,
        detail: `Verified Buy x402 host: ${parsedUrl.hostname}`,
      });
    }

    const maxAmountUsd = Number(payload.maxAmount ?? payload.amountUsd ?? 0);
    if (!Number.isFinite(maxAmountUsd) || maxAmountUsd <= 0) {
      errorCode = errorCode || "invalid_amount";
      violations.push("INVALID_PAY_AMOUNT");
      checks.push({ id: "spend_limit_rule", passed: false, detail: "maxAmount must be a positive USD amount." });
    } else if (maxAmountUsd > perTxLimitUsd || spentTodayUsd + maxAmountUsd > dailyLimitUsd) {
      errorCode = errorCode || "limit_reached";
      violations.push("AGENT_CARD_SPEND_LIMIT_REACHED");
      checks.push({
        id: "spend_limit_rule",
        passed: false,
        detail: `Requested $${maxAmountUsd.toFixed(4)} USD exceeds Agent Vault card limit (per-tx $${perTxLimitUsd.toFixed(4)}, daily remaining $${Math.max(0, dailyLimitUsd - spentTodayUsd).toFixed(4)}).`,
      });
    } else {
      checks.push({
        id: "spend_limit_rule",
        passed: true,
        detail: `Requested $${maxAmountUsd.toFixed(4)} USD fits within Agent Vault Agent Card cap ($${perTxLimitUsd.toFixed(4)}/tx, $${dailyLimitUsd.toFixed(4)}/day).`,
      });
    }

    const requiresOwnerApproval =
      Number.isFinite(maxAmountUsd) &&
      maxAmountUsd > approvalThresholdUsd &&
      !violations.includes("AGENT_CARD_SPEND_LIMIT_REACHED");

    return {
      verdict: violations.length === 0 ? (requiresOwnerApproval ? "APPROVAL_REQUIRED" : "ALLOW") : "BLOCK",
      code: violations.length === 0 ? (requiresOwnerApproval ? "approval_required" : "ok") : errorCode,
      action,
      targetUrl,
      zeroCredentialExposure: !violations.includes("RAW_OR_INVALID_WALLET_TOKEN"),
      requiresOwnerApproval,
      violations,
      checks,
    };
  }

  // Browser fill_login / fill_checkout validation
  if (!isUrlLockedHostAllowed(targetUrl, allowedHosts)) {
    errorCode = errorCode || "destination_unauthorized";
    violations.push("URL_LOCK_DESTINATION_UNAUTHORIZED");
    checks.push({
      id: "url_locking",
      passed: false,
      detail: `Target URL "${targetUrl}" is NOT authorized under Agent Vault URL locking (allowed: ${allowedHosts.join(", ")}).`,
    });
  } else {
    checks.push({
      id: "url_locking",
      passed: true,
      detail: `Target URL passes Agent Vault HTTPS URL-locking rule.`,
    });
  }

  const sensitiveFieldRx = /(password|passwd|pwd|pass|card|pan|cvv|cvc|security|secret|totp|otp|private)/i;
  let inspectedTokens = 0;

  for (const f of fields) {
    const selector = String(f.selector || f.field || "");
    const value = String(f.value ?? "");
    const cls = classifyAgentVaultToken(value);

    if (looksLikeRawCardPan(value)) {
      errorCode = errorCode || "raw_card_number_blocked";
      violations.push("RAW_CARD_PAN_DETECTED");
      checks.push({
        id: `field:${selector || "card"}`,
        passed: false,
        detail: "BLOCKED: Raw credit/debit card number detected! Agents must ONLY use av_card_<n>_number_<userId> mock tokens.",
      });
      continue;
    }

    if (looksLikeRawPrivateKey(value)) {
      errorCode = errorCode || "raw_private_key_blocked";
      violations.push("RAW_PRIVATE_KEY_DETECTED");
      checks.push({
        id: `field:${selector || "key"}`,
        passed: false,
        detail: "BLOCKED: Raw 32-byte private key detected! Never place wallet keys in agent payloads.",
      });
      continue;
    }

    if (sensitiveFieldRx.test(selector) || f.sensitive === true) {
      if (!cls.isMockToken) {
        errorCode = errorCode || "raw_credential_blocked";
        violations.push("RAW_CREDENTIAL_EXPOSURE_BLOCKED");
        checks.push({
          id: `field:${selector || "secret"}`,
          passed: false,
          detail: `BLOCKED: Sensitive field "${selector}" received a non-mock value instead of an av_* Agent Vault mock token.`,
        });
      } else {
        inspectedTokens += 1;
        checks.push({
          id: `field:${selector}`,
          passed: true,
          detail: `Verified Agent Vault ${cls.kind} mock token (${cls.token}) — substituted only inside proxy enclave.`,
        });
      }
    } else if (cls.isMockToken) {
      inspectedTokens += 1;
      checks.push({
        id: `field:${selector || cls.kind}`,
        passed: true,
        detail: `Verified Agent Vault ${cls.kind} mock token (${cls.token}).`,
      });
    }
  }

  if (fields.length === 0) {
    errorCode = errorCode || "missing_fields";
    violations.push("NO_FIELDS_PROVIDED");
    checks.push({ id: "fields_non_empty", passed: false, detail: "At least one form field is required." });
  }

  return {
    verdict: violations.length === 0 ? "ALLOW" : "BLOCK",
    code: violations.length === 0 ? "ok" : errorCode,
    action,
    targetUrl,
    inspectedMockTokens: inspectedTokens,
    zeroCredentialExposure:
      !violations.includes("RAW_CARD_PAN_DETECTED") &&
      !violations.includes("RAW_PRIVATE_KEY_DETECTED") &&
      !violations.includes("RAW_CREDENTIAL_EXPOSURE_BLOCKED"),
    violations,
    checks,
  };
}

function timingSafeHexEqual(aHex, bHex) {
  const a = String(aHex || "").toLowerCase();
  const b = String(bHex || "").toLowerCase();
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function computeAgentVaultWebhookSignature(rawBody, timestampSec, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(`${timestampSec}.${rawBody}`));
  const bytes = new Uint8Array(sigBuf);
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Verifies Agent Vault's `X-AgentPay-Signature: t=<timestamp>,v1=<signature>` header
 * using WebCrypto HMAC-SHA256 + constant-time comparison + 5-minute replay window.
 */
export async function verifyAgentVaultWebhookSignature({
  rawBody,
  signatureHeader,
  secret,
  nowMs = Date.now(),
  maxAgeSec = 300,
}) {
  if (!secret) {
    return { valid: false, code: "webhook_secret_not_configured", error: "AGENT_VAULT_WEBHOOK_SECRET not configured." };
  }
  if (!signatureHeader) {
    return { valid: false, code: "missing_signature", error: "Missing X-AgentPay-Signature header." };
  }

  const parts = {};
  for (const part of String(signatureHeader).split(",")) {
    const idx = part.indexOf("=");
    if (idx !== -1) {
      parts[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
    }
  }
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) {
    return { valid: false, code: "malformed_signature", error: "X-AgentPay-Signature must contain t= and v1=." };
  }

  const tsNum = Number(timestamp);
  const ageSec = Math.abs(nowMs / 1000 - tsNum);
  if (!Number.isFinite(tsNum) || !Number.isFinite(ageSec) || ageSec > maxAgeSec) {
    return { valid: false, code: "timestamp_expired", error: "Webhook timestamp outside 5-minute validity window." };
  }

  const expected = await computeAgentVaultWebhookSignature(rawBody, timestamp, secret);
  if (!timingSafeHexEqual(expected, signature)) {
    return { valid: false, code: "signature_mismatch", error: "HMAC-SHA256 signature verification failed." };
  }

  return { valid: true, code: "verified", timestamp: tsNum };
}

export function createAgentVaultTelemetryStore({ maxEvents = 25 } = {}) {
  const seenEventIds = new Set();
  const recentEvents = [];

  function recordEvent(event) {
    const id = String(event?.id || "");
    if (id && seenEventIds.has(id)) {
      return { duplicate: true, storedCount: recentEvents.length };
    }
    if (id) seenEventIds.add(id);

    // Store strictly sanitized metadata (Agent Vault payloads never contain cards/passwords either)
    const sanitized = {
      id: id || `evt_${Date.now()}`,
      type: String(event?.type || "unknown"),
      createdAt: event?.created_at ?? Date.now(),
      agentCardId: event?.agent_card_id ?? null,
      host: event?.data?.host ?? null,
      reason: event?.data?.reason ?? null,
      window: event?.data?.window ?? null,
      test: Boolean(event?.data?.test),
      receivedAt: new Date().toISOString(),
    };
    recentEvents.unshift(sanitized);
    if (recentEvents.length > maxEvents) recentEvents.pop();
    return { duplicate: false, event: sanitized, storedCount: recentEvents.length };
  }

  function getRecentEvents() {
    return [...recentEvents];
  }

  return { recordEvent, getRecentEvents };
}
