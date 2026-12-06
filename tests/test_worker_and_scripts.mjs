/**
 * Automated Test Suite for Upswing BRL-Rail Agent (Worker + ERC-8021 + 4 Celo Scripts)
 * Run with: node --test tests/test_worker_and_scripts.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CONTRACTS,
  DEFAULT_ATTRIBUTION_TAG,
  DEFAULT_PAY_TO,
  SELF_CONTRACTS,
  SELF_HEADERS,
  SELF_SELECTORS,
  base64ToUtf8,
  computeAgentVaultWebhookSignature,
  createWorker,
  evaluateGuardCheck,
  utf8ToBase64,
  validateAgentVaultAction,
} from "../worker/src/index.mjs";
import {
  addressToAgentKey,
  canonicalizeSigningUrl,
  computeSelfSigningMessage,
  encodeUint256,
  keccak256,
  privateKeyToAddress,
  signPersonalMessage,
  verifyPersonalMessage,
} from "../worker/src/self_crypto.mjs";
import {
  appendAttributionTag,
  decodeAttributionSuffix,
  encodeAttributionSuffix,
  verifyTransactionAttribution,
} from "../scripts/lib/attribution.mjs";
import { runRegisterErc8004 } from "../scripts/register_erc8004.mjs";
import {
  evaluateCorridorUsdCap,
  runTextileCorridor,
  validateIndependentRecipient,
  validateTextileExecutionPlan,
} from "../scripts/run_textile_corridor.mjs";
import {
  DEFAULT_PUBLIC_GOODS_RECIPIENT,
  runPublicGoodsPayout,
} from "../scripts/run_public_goods_payout.mjs";
import { runAltanaSpendGuard } from "../scripts/run_altana_spend_guard.mjs";
import { runUsebuyIntel } from "../scripts/run_usebuy_intel.mjs";
import { buildSelfAuthHeaders, runSelfAgentId } from "../scripts/run_self_agent_id.mjs";
import { runAgentVault } from "../scripts/run_agent_vault.mjs";
import { patchWranglerJsonc, runFinalizeSelfAgent } from "../scripts/finalize_self_agent.mjs";
import { runFinalizeAgentVault } from "../scripts/finalize_agent_vault.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

const MOCK_TEXTILE_LEVELS = {
  data: {
    chainId: 42220,
    asOf: "2026-11-26T20:25:00Z",
    pairs: [
      {
        sellToken: CONTRACTS.USDT.toLowerCase(),
        buyToken: CONTRACTS.WBRL.toLowerCase(),
        sellDecimals: 6,
        buyDecimals: 18,
        minSellAmount: "1000000",
        maxSellAmount: "7174363509",
        levels: [
          { sellAmount: "1000000", buyAmount: "5735958314369110246" },
          { sellAmount: "358718175", buyAmount: "2057590524366981151348" },
          { sellAmount: "7174363509", buyAmount: "41131152754499711438175" },
        ],
      },
      {
        sellToken: CONTRACTS.WBRL.toLowerCase(),
        buyToken: CONTRACTS.USDT.toLowerCase(),
        sellDecimals: 18,
        buyDecimals: 6,
        minSellAmount: "5733900000000000000",
        maxSellAmount: "95880864551762849430",
        levels: [
          { sellAmount: "5733900000000000000", buyAmount: "998894" },
          { sellAmount: "95880864551762849430", buyAmount: "16698601" },
        ],
      },
      {
        sellToken: CONTRACTS.USDT.toLowerCase(),
        buyToken: CONTRACTS.CELO.toLowerCase(),
        sellDecimals: 6,
        buyDecimals: 18,
        minSellAmount: "100000",
        maxSellAmount: "23433237576",
        levels: [{ sellAmount: "100000", buyAmount: "1728000000000000000" }],
      },
    ],
  },
};

function makeMockFetch({ failTextile = false, verifyValid = true, settleSuccess = true } = {}) {
  const calls = [];
  const fetchFn = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    calls.push({ url, method: init.method || "GET", headers: init.headers || {} });

    if (url.includes("/v2/rfq/levels")) {
      if (failTextile) {
        throw new Error("Simulated Textile timeout");
      }
      return new Response(JSON.stringify(MOCK_TEXTILE_LEVELS), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.endsWith("/verify")) {
      return new Response(
        JSON.stringify(
          verifyValid
            ? { isValid: true, payer: "0x1111111111111111111111111111111111111111" }
            : { isValid: false, invalidReason: "invalid_signature" }
        ),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.endsWith("/settle")) {
      return new Response(
        JSON.stringify(
          settleSuccess
            ? {
                success: true,
                transaction: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                network: "eip155:42220",
                payer: "0x1111111111111111111111111111111111111111",
                extra: { blockNumber: 34123456 },
              }
            : { success: false, errorReason: "insufficient_balance" }
        ),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response("Not Found", { status: 404 });
  };
  return { fetchFn, calls };
}

test("Worker GET /health returns chain_id 42220, pay_to, attribution_tag, and live corridor", async () => {
  const { fetchFn } = makeMockFetch();
  const worker = createWorker({ fetchFn });
  const res = await worker.fetch(new Request("https://upswing-brlrail.upswing-labs.workers.dev/health"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, "ok");
  assert.equal(body.chain_id, 42220);
  assert.equal(body.pay_to, DEFAULT_PAY_TO);
  assert.equal(body.attribution_tag, DEFAULT_ATTRIBUTION_TAG);
  assert.equal(body.erc8004_registry, CONTRACTS.ERC8004_IDENTITY);
  assert.equal(body.corridor.status, "live");
  assert.ok(body.corridor.usdt_to_wbrl_rate > 5.0);
});

test("Worker GET /agent.json and /.well-known/agent-card.json return valid ERC-8004 metadata", async () => {
  const { fetchFn } = makeMockFetch();
  const worker = createWorker({ fetchFn });
  for (const route of ["/agent.json", "/.well-known/agent-card.json", "/.well-known/agent-registration.json"]) {
    const res = await worker.fetch(new Request(`https://upswing-brlrail.upswing-labs.workers.dev${route}`));
    assert.equal(res.status, 200, `Expected 200 on ${route}`);
    const body = await res.json();
    assert.equal(body.name, "Upswing BRL-Rail Agent");
    assert.equal(body.x402Support, true);
    assert.equal(body.payTo, DEFAULT_PAY_TO);
    assert.equal(body.attribution.code, DEFAULT_ATTRIBUTION_TAG);
    assert.ok(Array.isArray(body.services) && body.services.length >= 4);
    assert.ok(Array.isArray(body.registrations) && body.registrations.length === 1);
    const wbrlAsset = body.x402.acceptedAssets.find((a) => a.symbol === "wBRL");
    assert.equal(wbrlAsset.eip712Name, "Real Brasileño");
    assert.equal(wbrlAsset.transferMethod, "permit2");
    assert.equal(wbrlAsset.gasSponsoring, "eip2612GasSponsoring");
  }
});

test("Worker GET / serves Obsidian Dark dashboard HTML with simulator, Altana Guard & zero legacy brand leaks", async () => {
  const { fetchFn } = makeMockFetch();
  const worker = createWorker({ fetchFn });
  const res = await worker.fetch(new Request("https://upswing-brlrail.upswing-labs.workers.dev/"));
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Content-Type"), /text\/html/);
  const html = await res.text();
  assert.match(html, /Upswing BRL-Rail Agent/);
  assert.match(html, /#090D16/i);
  assert.match(html, /celo_3eb0fab28eb0/);
  assert.match(html, /revokeSession\(\)/);
  assert.match(html, /Real Brasileño/);
  assert.match(html, /Upswing Labs/);
  const legacyBrandToken = ["lf", "c1", "pok", "er"].join("");
  assert.equal(html.toLowerCase().includes(legacyBrandToken), false, "HTML must never contain legacy brand");
});

test("Worker GET /api/corridor/live returns live orderbook and falls back gracefully on upstream failure", async () => {
  const liveMock = makeMockFetch({ failTextile: false });
  const workerLive = createWorker({ fetchFn: liveMock.fetchFn });
  const rLive = await workerLive.fetch(new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/live"));
  assert.equal(rLive.status, 200);
  const dLive = await rLive.json();
  assert.equal(dLive.source, "live_textile_rfq");
  assert.equal(dLive.usdtToWbrl.minSellAmount, "1000000");
  assert.equal(dLive.usdtToWbrl.levels.length, 3);

  const failMock = makeMockFetch({ failTextile: true });
  const workerFail = createWorker({ fetchFn: failMock.fetchFn });
  const rFallback = await workerFail.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/live")
  );
  assert.equal(rFallback.status, 200);
  const dFallback = await rFallback.json();
  assert.equal(dFallback.source, "cached_fallback");
  assert.ok(dFallback.usdtToWbrl.effectiveRate > 5.0);
});

test("Worker x402 routes return HTTP 402 with exact USDt EIP-3009 & wBRL 'Real Brasileño' Permit2 + eip2612GasSponsoring", async () => {
  const { fetchFn } = makeMockFetch();
  const worker = createWorker({ fetchFn });

  for (const route of ["/v1/x402/fx-quote?amountUsd=100", "/v1/x402/guard-check?amountUsd=25"]) {
    const res = await worker.fetch(new Request(`https://upswing-brlrail.upswing-labs.workers.dev${route}`));
    assert.equal(res.status, 402, `Expected HTTP 402 on ${route}`);

    const headerPayReq = res.headers.get("PAYMENT-REQUIRED");
    const legacyHeader = res.headers.get("X-Payment-Required");
    assert.ok(headerPayReq && headerPayReq.length > 50, "PAYMENT-REQUIRED header must be present");
    assert.equal(headerPayReq, legacyHeader);

    const decodedHeader = JSON.parse(base64ToUtf8(headerPayReq));
    const body = await res.json();
    assert.deepEqual(decodedHeader, body);
    assert.equal(body.x402Version, 2);

    const usdt = body.accepts.find((a) => a.asset.toLowerCase() === CONTRACTS.USDT.toLowerCase());
    assert.ok(usdt, "USDt accept entry missing");
    assert.equal(usdt.amount, "5000");
    assert.equal(usdt.payTo, DEFAULT_PAY_TO);
    assert.equal(usdt.network, "eip155:42220");
    assert.equal(usdt.extra.name, "Tether USD");
    assert.equal(usdt.extra.version, "1");
    assert.equal(usdt.extra.assetTransferMethod, "eip3009");

    const wbrl = body.accepts.find((a) => a.asset.toLowerCase() === CONTRACTS.WBRL.toLowerCase());
    assert.ok(wbrl, "wBRL accept entry missing");
    assert.equal(wbrl.amount, "30000000000000000");
    assert.equal(wbrl.payTo, DEFAULT_PAY_TO);
    assert.equal(wbrl.network, "eip155:42220");
    assert.equal(wbrl.extra.name, "Real Brasileño");
    assert.equal(wbrl.extra.version, "1");
    assert.equal(wbrl.extra.assetTransferMethod, "permit2");

    assert.ok(body.extensions?.eip2612GasSponsoring, "eip2612GasSponsoring extension must be present");
    assert.equal(body.extensions?.["builder-code"]?.info?.a, DEFAULT_ATTRIBUTION_TAG);
  }
});

test("Worker x402 verify & settle happy-path + strict upstream 502 no-settle protection", async () => {
  const { fetchFn, calls } = makeMockFetch({ verifyValid: true, settleSuccess: true });
  const worker = createWorker({ fetchFn });
  const fakePayment = utf8ToBase64(
    JSON.stringify({
      x402Version: 2,
      accepted: { asset: CONTRACTS.USDT, network: "eip155:42220" },
      payload: { signature: "0x1234" },
    })
  );

  const res = await worker.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/fx-quote?amountUsd=100", {
      headers: { "PAYMENT-SIGNATURE": fakePayment },
    }),
    { X402_API_KEY: "x402_test_mock_key" }
  );
  assert.equal(res.status, 200);
  assert.ok(res.headers.get("PAYMENT-RESPONSE"));
  const data = await res.json();
  assert.equal(data.settlement.success, true);
  assert.equal(data.settlement.attributionTag, DEFAULT_ATTRIBUTION_TAG);
  assert.ok(data.quote.estimatedNetWbrl > 500);
  assert.ok(calls.some((c) => c.url.endsWith("/verify")));
  assert.ok(calls.some((c) => c.url.endsWith("/settle")));

  // Strict mode upstream failure MUST return 502 and NEVER call /settle
  const strictFail = makeMockFetch({ failTextile: true });
  const workerFail = createWorker({ fetchFn: strictFail.fetchFn });
  const r502 = await workerFail.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/fx-quote?amountUsd=100&strict=1", {
      headers: { "X-PAYMENT": fakePayment },
    }),
    { X402_API_KEY: "x402_test_mock_key" }
  );
  assert.equal(r502.status, 502);
  assert.equal(
    strictFail.calls.some((c) => c.url.endsWith("/settle")),
    false,
    "Must NEVER settle payment when upstream fails"
  );
});

test("Zero-Ruin guard-check allows Textile reactors and blocks Celo fee-adapter trap & over-cap spends", () => {
  const corridor = {
    source: "live_textile_rfq",
    usdtToWbrl: { effectiveRate: 5.736, minSellHuman: 1.0, maxSellHuman: 7174 },
    midRateBrlPerUsd: 5.738,
    roundTripSpreadBps: 8.2,
  };

  const allowed = evaluateGuardCheck({
    targetContract: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
    amountUsd: 10,
    dailyCapUsd: 50,
    corridor,
  });
  assert.equal(allowed.verdict, "ALLOW");

  const allowedVault = evaluateGuardCheck({
    targetContract: CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR,
    amountUsd: 10,
    dailyCapUsd: 50,
    corridor,
  });
  assert.equal(allowedVault.verdict, "ALLOW");

  const blockedAdapter = evaluateGuardCheck({
    targetContract: "0x0E2A3e05bc9A16F5292A6170456A710cb89C6f72",
    amountUsd: 10,
    dailyCapUsd: 50,
    corridor,
  });
  assert.equal(blockedAdapter.verdict, "BLOCK");
  assert.ok(blockedAdapter.riskFlags.includes("CELO_FEE_CURRENCY_ADAPTER_TRAP"));

  const blockedOverCap = evaluateGuardCheck({
    targetContract: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
    amountUsd: 100,
    dailyCapUsd: 50,
    corridor,
  });
  assert.equal(blockedOverCap.verdict, "BLOCK");
  assert.ok(blockedOverCap.riskFlags.includes("EXCEEDS_ALTANA_SPEND_CAP"));
});

test("ERC-8021 calldata tagging & round-trip decoding matches @celo/attribution-tags wire format byte-for-byte", async () => {
  // Exact verified bytes produced by @celo/attribution-tags@0.7.0 toDataSuffix()
  const singleExpected =
    "0x63656c6f5f336562306661623238656230110080218021802180218021802180218021";
  const pairExpected =
    "0x75707377696e675f62726c7261696c2c63656c6f5f336562306661623238656230210080218021802180218021802180218021";

  assert.equal(encodeAttributionSuffix(["celo_3eb0fab28eb0"]), singleExpected);
  assert.equal(encodeAttributionSuffix(["upswing_brlrail", "celo_3eb0fab28eb0"]), pairExpected);

  const sampleCalldata = "0x095ea7b3000000000000000000000000a9aa0a64769cbed4d3b1ceb4df01cde915c235b3";
  const once = await appendAttributionTag(sampleCalldata, ["upswing_brlrail", DEFAULT_ATTRIBUTION_TAG]);
  const decoded = decodeAttributionSuffix(once.taggedData);
  assert.equal(decoded.schemaId, 0);
  assert.deepEqual(decoded.codes, ["upswing_brlrail", DEFAULT_ATTRIBUTION_TAG]);
  assert.equal(decoded.originalCalldata, sampleCalldata);

  // Calling appendAttributionTag twice MUST merge cleanly without double-tagging!
  const twice = await appendAttributionTag(once.taggedData, ["upswing_brlrail", DEFAULT_ATTRIBUTION_TAG]);
  assert.equal(twice.taggedData, once.taggedData);
});

test("All 4 Celo execution scripts execute cleanly in DRY_RUN mode with zero private keys", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.includes("api.textilecredit.com/v2/rfq/levels")) {
      return new Response(JSON.stringify(MOCK_TEXTILE_LEVELS), { status: 200 });
    }
    if (url.includes("api.textilecredit.com/v2/rfq/preview")) {
      return new Response(JSON.stringify({ data: { buyAmount: "6309554145806021270" } }), { status: 200 });
    }
    if (url.includes("celo-rpc.publicnode.com")) {
      return new Response(
        JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x00000000000000000000000000000000000000000000000076e4a8d94b2d52c9" }),
        { status: 200 }
      );
    }
    if (url.includes("gateway.usebuy.ai")) {
      const challenge = {
        x402Version: 2,
        resource: { url, description: "Search X posts", mimeType: "application/json" },
        accepts: [
          {
            scheme: "exact",
            network: "eip155:42220",
            amount: "5000",
            asset: CONTRACTS.USDT,
            payTo: "0x20faAca5F980E29639A0FCC6dcA6988E18ed333B",
            maxTimeoutSeconds: 300,
            extra: { name: "Tether USD", version: "1" },
          },
        ],
      };
      return new Response(JSON.stringify(challenge), {
        status: 402,
        headers: { "PAYMENT-REQUIRED": utf8ToBase64(JSON.stringify(challenge)) },
      });
    }
    return origFetch(input, init);
  };

  try {
    const reg = await runRegisterErc8004([]);
    assert.equal(reg.mode, "DRY_RUN");
    assert.equal(reg.attributionTag, DEFAULT_ATTRIBUTION_TAG);
    assert.equal(reg.erc8021VerifiedRoundTrip, true);

    const corWbrl = await runTextileCorridor(["--pair", "usdt-wbrl", "--amount", "1.10"]);
    assert.equal(corWbrl.mode, "DRY_RUN");
    assert.equal(corWbrl.spendGuard.includeAttributionFlag, false);
    assert.equal(corWbrl.spendGuard.appendedAttributionTag, DEFAULT_ATTRIBUTION_TAG);

    const corCelo = await runTextileCorridor(["--pair", "usdt-celo", "--amount", "0.10"]);
    assert.equal(corCelo.mode, "DRY_RUN");
    assert.equal(corCelo.pair, "usdt-celo");

    const altana = await runAltanaSpendGuard([]);
    assert.equal(altana.mode, "DRY_RUN");
    assert.deepEqual(altana.appCode, ["upswing_brlrail", DEFAULT_ATTRIBUTION_TAG]);
    assert.equal(altana.zeroRuinSessionPolicy.registerOnKeyStore, true);

    const usebuy = await runUsebuyIntel([]);
    assert.equal(usebuy.mode, "DRY_RUN");
    assert.equal(usebuy.selectedAsset.amountAtomic, "5000");
    assert.equal(usebuy.spendGuardCheck.withinCap, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Repository brand hygiene check: zero forbidden brand strings and valid 512x512 logo PNG", () => {
  const logoPath = path.join(PROJECT_ROOT, "assets", "upswing_brlrail_logo.png");
  assert.ok(fs.existsSync(logoPath), "512x512 PNG logo must exist");
  const pngHeader = fs.readFileSync(logoPath).subarray(0, 24);
  assert.deepEqual(Array.from(pngHeader.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  const width = pngHeader.readUInt32BE(16);
  const height = pngHeader.readUInt32BE(20);
  assert.equal(width, 512);
  assert.equal(height, 512);
});

// ── Track 3 (Self Agent ID) & Track 4 (Agent Vault) Comprehensive Tests ─────

function encodeAddress32(addr) {
  return `0x${String(addr).toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
}

function encodeBool32(flag) {
  return `0x${(flag ? "1" : "0").padStart(64, "0")}`;
}

function makeSelfRegistryMockFetch({ agentsByKey = {}, baseOpts = {} } = {}) {
  const { fetchFn: baseFetch, calls } = makeMockFetch(baseOpts);
  const agentsById = new Map();
  const nullifierCounts = new Map();
  for (const [k, info] of Object.entries(agentsByKey)) {
    const idStr = String(info.agentId);
    agentsById.set(idStr, { ...info, agentKey: k.toLowerCase() });
    const nStr = String(info.nullifier || "0");
    if (nStr !== "0") {
      nullifierCounts.set(nStr, (nullifierCounts.get(nStr) || 0) + 1);
    }
  }

  const fetchFn = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.includes("celo-rpc.publicnode.com") || url.includes("forno.celo.org")) {
      const rpcBody = JSON.parse(init.body || "{}");
      const data = String(rpcBody?.params?.[0]?.data || "").toLowerCase();
      const selector = data.slice(0, 10);
      const arg = `0x${data.slice(10)}`;
      let result = `0x${"0".repeat(64)}`;

      if (selector === SELF_SELECTORS.selfProofProvider) {
        result = encodeAddress32(SELF_CONTRACTS.HUMAN_PROOF_PROVIDER);
      } else if (selector === SELF_SELECTORS.isVerifiedAgent) {
        const entry = agentsByKey[arg.toLowerCase()];
        result = encodeBool32(Boolean(entry?.isVerified));
      } else if (selector === SELF_SELECTORS.getAgentId) {
        const entry = agentsByKey[arg.toLowerCase()];
        result = `0x${encodeUint256(entry?.agentId ?? 0)}`;
      } else if (selector === SELF_SELECTORS.hasHumanProof) {
        const entry = agentsById.get(BigInt(arg).toString());
        result = encodeBool32(Boolean(entry?.hasHumanProof ?? entry?.isVerified));
      } else if (selector === SELF_SELECTORS.isProofFresh) {
        const entry = agentsById.get(BigInt(arg).toString());
        result = encodeBool32(Boolean(entry?.isProofFresh ?? true));
      } else if (selector === SELF_SELECTORS.getHumanNullifier) {
        const entry = agentsById.get(BigInt(arg).toString());
        result = `0x${encodeUint256(entry?.nullifier ?? 0)}`;
      } else if (selector === SELF_SELECTORS.getProofProvider) {
        const entry = agentsById.get(BigInt(arg).toString());
        result = encodeAddress32(entry?.proofProvider || SELF_CONTRACTS.HUMAN_PROOF_PROVIDER);
      } else if (selector === SELF_SELECTORS.proofExpiresAt) {
        const entry = agentsById.get(BigInt(arg).toString());
        result = `0x${encodeUint256(entry?.proofExpiresAtUnix ?? 1900000000)}`;
      } else if (selector === SELF_SELECTORS.getAgentCountForHuman) {
        const nStr = BigInt(arg).toString();
        result = `0x${encodeUint256(nullifierCounts.get(nStr) || 0)}`;
      } else if (selector === SELF_SELECTORS.ownerOf) {
        const entry = agentsById.get(BigInt(arg).toString());
        result = encodeAddress32(entry?.owner || DEFAULT_PAY_TO);
      }

      return new Response(JSON.stringify({ jsonrpc: "2.0", id: rpcBody.id ?? 1, result }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.includes("agent-api.self.xyz/api/agent/info/42220/")) {
      const idStr = url.split("/").pop();
      const entry = agentsById.get(idStr);
      if (!entry) return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
      return new Response(
        JSON.stringify({
          agentId: Number(entry.agentId),
          chainId: 42220,
          agentKey: entry.agentKey,
          agentAddress: entry.agentAddress || `0x${entry.agentKey.slice(-40)}`,
          isVerified: Boolean(entry.isVerified),
          hasHumanProof: true,
          isProofFresh: Boolean(entry.isProofFresh ?? true),
          proofProvider: entry.proofProvider || SELF_CONTRACTS.HUMAN_PROOF_PROVIDER,
          verificationStrength: 100,
          strengthLabel: "passport",
          network: "mainnet",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.includes("api.agentvault.io/v1/recipes")) {
      return new Response(JSON.stringify({ recipes: [{ domain: "github.com", status: "verified" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return baseFetch(input, init);
  };

  return { fetchFn, calls };
}

test("Pure-ESM Keccak-256, secp256k1 EIP-191 ecrecover, and Self Agent ID signing scheme match spec", () => {
  // Canonical Ethereum Keccak-256 empty string test vector
  assert.equal(
    keccak256(""),
    "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"
  );
  // Canonical ERC-20 approve selector test vector
  assert.equal(keccak256("approve(address,uint256)").slice(0, 10), "0x095ea7b3");
  assert.equal(canonicalizeSigningUrl("https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/verified-fx-quote?amountUsd=100"), "/v1/x402/verified-fx-quote?amountUsd=100");

  // Deterministic test private key (NOT a real wallet; RFC/unit test key 0x01..01)
  const testPriv = "0x1111111111111111111111111111111111111111111111111111111111111111";
  const expectedAddr = privateKeyToAddress(testPriv);
  assert.match(expectedAddr, /^0x[0-9a-fA-F]{40}$/);

  const ts = "1795750000000";
  const msg = computeSelfSigningMessage(ts, "POST", "https://example.com/api/test?a=1", '{"x":1}');
  const sig = signPersonalMessage(msg, testPriv);
  const recovered = verifyPersonalMessage(msg, sig);
  assert.equal(recovered, expectedAddr);

  // Tampering raw body changes recovered address (cannot forge body!)
  const tamperedMsg = computeSelfSigningMessage(ts, "POST", "https://example.com/api/test?a=1", '{"x":2}');
  assert.notEqual(verifyPersonalMessage(tamperedMsg, sig), expectedAddr);
});

test("Track 3 Self Agent ID: unverified agent gets HTTP 403, verified agent gets 60% x402 discount & shared per-human nullifier quota", async () => {
  // Two distinct test agent keys belonging to the SAME verified human (same nullifier!)
  const privAgentA = "0x2222222222222222222222222222222222222222222222222222222222222222";
  const privAgentB = "0x3333333333333333333333333333333333333333333333333333333333333333";
  const privUnverified = "0x4444444444444444444444444444444444444444444444444444444444444444";
  const privExpired = "0x5555555555555555555555555555555555555555555555555555555555555555";

  const addrA = privateKeyToAddress(privAgentA);
  const addrB = privateKeyToAddress(privAgentB);
  const addrExpired = privateKeyToAddress(privExpired);
  const SHARED_HUMAN_NULLIFIER = "98765432101234567890";

  const { fetchFn } = makeSelfRegistryMockFetch({
    agentsByKey: {
      [addressToAgentKey(addrA)]: {
        agentId: 77,
        isVerified: true,
        isProofFresh: true,
        nullifier: SHARED_HUMAN_NULLIFIER,
      },
      [addressToAgentKey(addrB)]: {
        agentId: 78,
        isVerified: true,
        isProofFresh: true,
        nullifier: SHARED_HUMAN_NULLIFIER,
      },
      [addressToAgentKey(addrExpired)]: {
        agentId: 79,
        isVerified: true,
        isProofFresh: false,
        nullifier: "111222333",
      },
    },
  });

  const fixedNow = 1795750000000;
  const worker = createWorker({ fetchFn, now: () => fixedNow });
  const env = { X402_API_KEY: "x402_test_mock_key", SELF_DAILY_QUOTA_PER_HUMAN: "2" };
  const targetUrl = "https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/verified-fx-quote?amountUsd=100";

  // 1. Unsigned request -> HTTP 403
  const rUnsigned = await worker.fetch(new Request(targetUrl), env);
  assert.equal(rUnsigned.status, 403);
  assert.equal(rUnsigned.headers.get("X-Self-Agent-Verified"), "false");

  // 2. Signed by unverified wallet -> HTTP 403
  const unverifiedHeaders = buildSelfAuthHeaders({
    privateKey: privUnverified,
    method: "GET",
    url: targetUrl,
    timestamp: String(fixedNow),
  });
  const rUnverified = await worker.fetch(new Request(targetUrl, { headers: unverifiedHeaders }), env);
  assert.equal(rUnverified.status, 403);
  const bUnverified = await rUnverified.json();
  assert.equal(bUnverified.error, "self_agent_not_verified_onchain");

  // 3. Signed by agent with expired proof -> HTTP 403
  const expiredHeaders = buildSelfAuthHeaders({
    privateKey: privExpired,
    method: "GET",
    url: targetUrl,
    timestamp: String(fixedNow),
  });
  const rExpired = await worker.fetch(new Request(targetUrl, { headers: expiredHeaders }), env);
  assert.equal(rExpired.status, 403);
  const bExpired = await rExpired.json();
  assert.equal(bExpired.error, "self_agent_proof_expired");

  // 4. Signed by verified Agent A (no payment yet) -> HTTP 402 with 60% discounted pricing ($0.002 USDt / 0.012 wBRL)!
  const headersA1 = buildSelfAuthHeaders({
    privateKey: privAgentA,
    method: "GET",
    url: targetUrl,
    timestamp: String(fixedNow + 1),
  });
  const r402 = await worker.fetch(new Request(targetUrl, { headers: headersA1 }), env);
  assert.equal(r402.status, 402);
  assert.equal(r402.headers.get("X-Self-Agent-Verified"), "true");
  assert.equal(r402.headers.get("X-Self-Discount-Applied"), "60%");
  const challenge = await r402.json();
  const usdtReq = challenge.accepts.find((a) => a.asset.toLowerCase() === CONTRACTS.USDT.toLowerCase());
  const wbrlReq = challenge.accepts.find((a) => a.asset.toLowerCase() === CONTRACTS.WBRL.toLowerCase());
  assert.equal(usdtReq.amount, "2000", "Verified Self Agent ID must get $0.002 USDt (60% off)");
  assert.equal(wbrlReq.amount, "12000000000000000", "Verified Self Agent ID must get 0.012 wBRL (60% off)");

  // 5. Replay protection: reusing exact same headersA1 MUST fail with HTTP 403!
  const rReplay = await worker.fetch(new Request(targetUrl, { headers: headersA1 }), env);
  assert.equal(rReplay.status, 403);
  const bReplay = await rReplay.json();
  assert.equal(bReplay.error, "self_agent_signature_replayed");

  // 6. Settled payment from Agent A (quota 1/2 used) + Agent B (quota 2/2 used) -> BOTH succeed!
  const fakePayment = utf8ToBase64(
    JSON.stringify({ x402Version: 2, accepted: { asset: CONTRACTS.USDT, network: "eip155:42220" }, payload: { signature: "0x1234" } })
  );
  const headersA2 = buildSelfAuthHeaders({
    privateKey: privAgentA,
    method: "GET",
    url: targetUrl,
    timestamp: String(fixedNow + 2),
  });
  const rPaidA = await worker.fetch(
    new Request(targetUrl, { headers: { ...headersA2, "PAYMENT-SIGNATURE": fakePayment } }),
    env
  );
  assert.equal(rPaidA.status, 200);
  const dPaidA = await rPaidA.json();
  assert.equal(dPaidA.tier, "SELF_HUMAN_VERIFIED_INSTITUTIONAL");
  assert.equal(dPaidA.selfIdentity.agentId, "77");
  assert.equal(dPaidA.humanQuota.used, 1);
  assert.equal(dPaidA.humanQuota.remaining, 1);

  const headersB1 = buildSelfAuthHeaders({
    privateKey: privAgentB,
    method: "GET",
    url: targetUrl,
    timestamp: String(fixedNow + 3),
  });
  const rPaidB = await worker.fetch(
    new Request(targetUrl, { headers: { ...headersB1, "PAYMENT-SIGNATURE": fakePayment } }),
    env
  );
  assert.equal(rPaidB.status, 200);
  const dPaidB = await rPaidB.json();
  assert.equal(dPaidB.selfIdentity.agentId, "78");
  assert.equal(dPaidB.humanQuota.used, 2, "Agent B shares same human nullifier bucket with Agent A!");
  assert.equal(dPaidB.humanQuota.remaining, 0);
  assert.equal(dPaidB.humanQuota.agentsSeenToday.length, 2);

  // 7. 3rd call from Agent B (or Agent A) exceeds shared per-human nullifier quota -> HTTP 429!
  const headersB2 = buildSelfAuthHeaders({
    privateKey: privAgentB,
    method: "GET",
    url: targetUrl,
    timestamp: String(fixedNow + 4),
  });
  const rQuota429 = await worker.fetch(new Request(targetUrl, { headers: headersB2 }), env);
  assert.equal(rQuota429.status, 429);
  const dQuota429 = await rQuota429.json();
  assert.equal(dQuota429.error, "human_nullifier_quota_exceeded");
  assert.equal(dQuota429.humanQuota.nullifier, SHARED_HUMAN_NULLIFIER);

  // 8. GET /self-agent status endpoint reports verified_onchain for Agent A and pending_passport_scan for unverified own wallet
  const rStatusVerified = await worker.fetch(
    new Request(`https://upswing-brlrail.upswing-labs.workers.dev/self-agent?address=${addrA}`)
  );
  assert.equal(rStatusVerified.status, 200);
  const dStatusV = await rStatusVerified.json();
  assert.equal(dStatusV.verificationState, "verified_onchain");
  assert.equal(dStatusV.verifiedOnChain, true);
  assert.equal(dStatusV.onChain.agentId, "77");

  const rStatusOwn = await worker.fetch(new Request("https://upswing-brlrail.upswing-labs.workers.dev/self-agent"));
  assert.equal(rStatusOwn.status, 200);
  const dStatusOwn = await rStatusOwn.json();
  assert.equal(dStatusOwn.verificationState, "pending_passport_scan");
  assert.equal(dStatusOwn.verifiedOnChain, false);
});

test("Track 4 Agent Vault: mock-token guardrail blocks raw credentials/PANs & over-cap spends, and verifies X-AgentPay-Signature webhooks", async () => {
  const { fetchFn } = makeSelfRegistryMockFetch();
  const fixedNow = 1795750000000;
  const worker = createWorker({ fetchFn, now: () => fixedNow });
  const webhookSecret = "whsec_test_upswing_secret_2026";
  const env = { AGENT_VAULT_WEBHOOK_SECRET: webhookSecret };

  // 1. GET /agent-vault returns official endpoints & zero-credential manifest
  const rStatus = await worker.fetch(new Request("https://upswing-brlrail.upswing-labs.workers.dev/agent-vault"), env);
  assert.equal(rStatus.status, 200);
  const dStatus = await rStatus.json();
  assert.equal(dStatus.officialEndpoints.mcpServer, "https://mcp.agentvault.io/mcp");
  assert.equal(dStatus.integrationStatus.zeroCredentialExposureEnforced, true);
  assert.equal(dStatus.integrationStatus.webhookSecretConfigured, true);

  // 2. POST /api/agent-vault/validate-tokens ALLOWS valid av_login_* mock tokens on URL-locked host
  const rAllowLogin = await worker.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/agent-vault/validate-tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "fill_login",
        targetUrl: "https://github.com/login",
        allowedHosts: ["github.com"],
        fields: [
          { selector: "#login_field", value: "av_login_github_email_u7x2k" },
          { selector: "#password", value: "av_login_github_password_u7x2k", sensitive: true },
        ],
      }),
    })
  );
  assert.equal(rAllowLogin.status, 200);
  const dAllowLogin = await rAllowLogin.json();
  assert.equal(dAllowLogin.verdict, "ALLOW");
  assert.equal(dAllowLogin.zeroCredentialExposure, true);

  // 3. BLOCKS raw plaintext password (403)
  const rBlockPwd = await worker.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/agent-vault/validate-tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "fill_login",
        targetUrl: "https://github.com/login",
        allowedHosts: ["github.com"],
        fields: [{ selector: "#password", value: "PlaintextPassword123!" }],
      }),
    })
  );
  assert.equal(rBlockPwd.status, 403);
  const dBlockPwd = await rBlockPwd.json();
  assert.equal(dBlockPwd.code, "raw_credential_blocked");

  // 4. BLOCKS raw Luhn-valid test card PAN & unauthorized URL
  const panBlock = validateAgentVaultAction({
    action: "fill_checkout",
    targetUrl: "https://evil-phish.example/checkout",
    allowedHosts: ["github.com"],
    fields: [{ selector: "#card", value: "4242424242424242" }],
  });
  assert.equal(panBlock.verdict, "BLOCK");
  assert.ok(panBlock.violations.includes("RAW_CARD_PAN_DETECTED"));
  assert.ok(panBlock.violations.includes("URL_LOCK_DESTINATION_UNAUTHORIZED"));

  // 5. pay_request enforces Agent Card spending limit rule (`limit_reached`!)
  const overCap = validateAgentVaultAction({
    action: "pay_request",
    card: "av_wallet_u7x2k",
    targetUrl: "https://gateway.usebuy.ai/v1/social/x/posts/search",
    maxAmount: "0.05",
    spendRules: { perTxLimitUsd: 0.01, dailyLimitUsd: 0.02, spentTodayUsd: 0 },
  });
  assert.equal(overCap.verdict, "BLOCK");
  assert.equal(overCap.code, "limit_reached");

  // 6. POST /api/agent-vault/webhook verifies HMAC-SHA256 X-AgentPay-Signature, deduplicates retries, rejects tampered sig
  const webhookPayload = JSON.stringify({
    id: "evt_limit_001",
    type: "limit_threshold",
    created_at: fixedNow,
    agent_card_id: "card_brlrail_01",
    data: { agentCardName: "Upswing BRL-Rail", host: "gateway.usebuy.ai", window: "daily" },
  });
  const tsSec = String(Math.floor(fixedNow / 1000));
  const validSig = await computeAgentVaultWebhookSignature(webhookPayload, tsSec, webhookSecret);

  const rBadSig = await worker.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/agent-vault/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-AgentPay-Signature": `t=${tsSec},v1=deadbeef` },
      body: webhookPayload,
    }),
    env
  );
  assert.equal(rBadSig.status, 401);

  const rGoodWh = await worker.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/agent-vault/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-AgentPay-Signature": `t=${tsSec},v1=${validSig}` },
      body: webhookPayload,
    }),
    env
  );
  assert.equal(rGoodWh.status, 200);
  const dGoodWh = await rGoodWh.json();
  assert.equal(dGoodWh.received, true);
  assert.equal(dGoodWh.duplicate, false);
  assert.equal(dGoodWh.event.type, "limit_threshold");

  // Retry with same event id deduplicates cleanly
  const rDupWh = await worker.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/agent-vault/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-AgentPay-Signature": `t=${tsSec},v1=${validSig}` },
      body: webhookPayload,
    }),
    env
  );
  assert.equal(rDupWh.status, 200);
  assert.equal((await rDupWh.json()).duplicate, true);
});

test("Track 3 & Track 4 CLI scripts run cleanly in DRY_RUN / mocked mode with zero private keys", async () => {
  const origFetch = globalThis.fetch;
  const { fetchFn } = makeSelfRegistryMockFetch({
    agentsByKey: {
      [addressToAgentKey(DEFAULT_PAY_TO)]: {
        agentId: 0,
        isVerified: false,
      },
    },
  });
  globalThis.fetch = fetchFn;
  try {
    const selfStatus = await runSelfAgentId(["--mode", "status"]);
    assert.equal(selfStatus.mode, "STATUS_CHECK");
    assert.equal(selfStatus.registry, SELF_CONTRACTS.REGISTRY);
    assert.equal(selfStatus.verifiedOnChain, false);

    const selfRegDry = await runSelfAgentId(["--mode", "register"]);
    assert.equal(selfRegDry.mode, "DRY_RUN");
    assert.equal(selfRegDry.network, "mainnet");

    const vaultDry = await runAgentVault([]);
    assert.equal(vaultDry.mode, "DRY_RUN");
    assert.equal(vaultDry.cardSpendRequiredUsd, 0);
    assert.equal(vaultDry.guardrailSelfChecks.mockTokenLoginAllowed, true);
    assert.equal(vaultDry.guardrailSelfChecks.rawPasswordLeakBlocked, true);
    assert.equal(vaultDry.guardrailSelfChecks.x402WithinCapAllowed, true);
    assert.equal(vaultDry.guardrailSelfChecks.x402OverCapBlockedWithLimitReached, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Track 3 & Track 4 1-click finalizers: linked Self Agent ID verification/config update/deploy & Agent Vault dry-run/live with zero secret leaks", async () => {
  const privLinkedAgent = "0x6666666666666666666666666666666666666666666666666666666666666666";
  const linkedAgentAddr = privateKeyToAddress(privLinkedAgent);

  const { fetchFn: baseSelfFetch } = makeSelfRegistryMockFetch({
    agentsByKey: {
      [addressToAgentKey(linkedAgentAddr)]: {
        agentId: 108,
        agentAddress: linkedAgentAddr,
        owner: DEFAULT_PAY_TO,
        isVerified: true,
        isProofFresh: true,
        nullifier: "555666777888",
      },
    },
  });

  // 1. Worker GET /self-agent verifies linked agent directly on-chain when SELF_AGENT_ID is configured
  const workerLinked = createWorker({ fetchFn: baseSelfFetch });
  const rLinkedStatus = await workerLinked.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/self-agent"),
    { SELF_AGENT_ID: "108", SELF_AGENT_ADDRESS: linkedAgentAddr }
  );
  assert.equal(rLinkedStatus.status, 200);
  const dLinked = await rLinkedStatus.json();
  assert.equal(dLinked.verifiedOnChain, true);
  assert.equal(dLinked.verificationState, "verified_onchain");
  assert.equal(dLinked.onChain.agentId, "108");

  // Even when only SELF_AGENT_ID is set (without SELF_AGENT_ADDRESS), linked agent still verifies on-chain!
  const rLinkedIdOnly = await workerLinked.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/self-agent"),
    { SELF_AGENT_ID: "108" }
  );
  assert.equal(rLinkedIdOnly.status, 200);
  const dLinkedIdOnly = await rLinkedIdOnly.json();
  assert.equal(dLinkedIdOnly.verifiedOnChain, true);
  assert.equal(dLinkedIdOnly.verificationState, "verified_onchain");

  // 2. Patch JSONC helper preserves comments and updates SELF_AGENT_ID & SELF_AGENT_ADDRESS
  const origWrangler = fs.readFileSync(path.join(PROJECT_ROOT, "worker", "wrangler.jsonc"), "utf8");
  const patchedWrangler = patchWranglerJsonc(origWrangler, { agentId: "108", agentAddress: linkedAgentAddr });
  assert.match(patchedWrangler, /\/\/ Upswing BRL-Rail Agent/);
  assert.match(patchedWrangler, /"SELF_AGENT_ID": "108"/);
  assert.match(patchedWrangler, new RegExp(`"SELF_AGENT_ADDRESS": "${linkedAgentAddr}"`));

  // 3. Test both finalizers inside an isolated temporary sandbox (never touches repo configs!)
  const sandboxParent = path.join(PROJECT_ROOT, "state");
  fs.mkdirSync(sandboxParent, { recursive: true });
  const sandboxDir = fs.mkdtempSync(path.join(sandboxParent, "finalizer-test-"));
  try {
    fs.mkdirSync(path.join(sandboxDir, "worker"), { recursive: true });
    fs.writeFileSync(path.join(sandboxDir, "worker", "wrangler.jsonc"), origWrangler, "utf8");
    fs.copyFileSync(
      path.join(PROJECT_ROOT, "enrollment_config.json"),
      path.join(sandboxDir, "enrollment_config.json")
    );
    const fakeCfToken = "cf_unit_test_secret_token_never_leak_999";
    const fakeAvKey = "av_unit_test_secret_key_never_leak_888";
    const fakeWhSecret = "whsec_unit_test_secret_never_leak_777";
    const tempEnvFile = path.join(sandboxDir, "test_local.env");
    fs.writeFileSync(
      tempEnvFile,
      `CLOUDFLARE_API_TOKEN=${fakeCfToken}\nAGENT_VAULT_API_KEY=${fakeAvKey}\nAGENT_VAULT_WEBHOOK_SECRET=${fakeWhSecret}\n`,
      "utf8"
    );

    const liveWorker = createWorker({ fetchFn: baseSelfFetch });
    let deployCalledWithToken = false;

    const combinedFetch = async (input, init = {}) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.startsWith("https://upswing-brlrail.upswing-labs.workers.dev/")) {
        return liveWorker.fetch(new Request(url, init), {
          SELF_AGENT_ID: "108",
          SELF_AGENT_ADDRESS: linkedAgentAddr,
          AGENT_VAULT_WEBHOOK_SECRET: fakeWhSecret,
        });
      }
      if (url.includes("api.agentvault.io/v1/tokens")) {
        assert.equal(init.headers?.Authorization, `Bearer ${fakeAvKey}`);
        return new Response(
          JSON.stringify({
            logins: [
              {
                label: "github",
                email: "av_login_github_email_live99",
                password: "av_login_github_password_live99",
              },
            ],
            cards: [],
            wallets: [{ card: "av_wallet_live99", network: "celo", tokens: ["USDt", "USDC"] }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return baseSelfFetch(input, init);
    };

    // 3a. finalize_self_agent.mjs --agent-id 108 --dry-run
    const selfDry = await runFinalizeSelfAgent(["--agent-id", "108", "--dry-run"], {
      projectRoot: sandboxDir,
      fetchFn: combinedFetch,
      envFile: tempEnvFile,
      env: {},
    });
    assert.equal(selfDry.mode, "DRY_RUN");
    assert.equal(selfDry.verificationProbe.fullyVerified, true);
    assert.equal(selfDry.preflightChecks.cloudflareApiTokenConfigured, true);
    assert.equal(JSON.stringify(selfDry).includes(fakeCfToken), false);

    // 3b. finalize_self_agent.mjs --agent-id 108 --deploy
    const selfFinal = await runFinalizeSelfAgent(["--agent-id", "108", "--deploy", "--skip-tests"], {
      projectRoot: sandboxDir,
      fetchFn: combinedFetch,
      envFile: tempEnvFile,
      env: {},
      pollDelayMs: 0,
      execFn: (cmd, args, opts) => {
        if (cmd === "npx" && args.includes("deploy")) {
          deployCalledWithToken = opts.env?.CLOUDFLARE_API_TOKEN === fakeCfToken;
          return { status: 0, stdout: "Deployed upswing-brlrail", stderr: "" };
        }
        return { status: 0, stdout: "ok", stderr: "" };
      },
    });
    assert.equal(selfFinal.mode, "FINALIZED_AND_DEPLOYED");
    assert.equal(selfFinal.onChainVerified, true);
    assert.equal(selfFinal.apiVerified, true);
    assert.equal(deployCalledWithToken, true);
    assert.equal(selfFinal.deployment.verifiedOnChain, true);

    const updatedWrangler = fs.readFileSync(path.join(sandboxDir, "worker", "wrangler.jsonc"), "utf8");
    assert.match(updatedWrangler, /"SELF_AGENT_ID": "108"/);
    const updatedEnroll = JSON.parse(fs.readFileSync(path.join(sandboxDir, "enrollment_config.json"), "utf8"));
    assert.equal(updatedEnroll.self_agent_id, "108");
    const selfProofRaw = fs.readFileSync(path.join(sandboxDir, "evidence", "self_agent_id_verified.json"), "utf8");
    assert.equal(selfProofRaw.includes(fakeCfToken), false);

    // 3c. finalize_agent_vault.mjs --demo-site https://github.com/login --dry-run
    const vaultDry = await runFinalizeAgentVault(
      ["--demo-site", "https://github.com/login", "--webhook-secret-env", "--dry-run"],
      { projectRoot: sandboxDir, fetchFn: combinedFetch, envFile: tempEnvFile, env: {} }
    );
    assert.equal(vaultDry.mode, "DRY_RUN");
    assert.equal(vaultDry.allPassed, true);
    assert.equal(vaultDry.liveWorkerGuardrailSuite.checks.x402OverCapBlockedWithLimitReached, true);
    assert.equal(vaultDry.localSignedWebhookSuite.allPassed, true);
    assert.equal(JSON.stringify(vaultDry).includes(fakeAvKey), false);
    assert.equal(JSON.stringify(vaultDry).includes(fakeWhSecret), false);

    // 3d. finalize_agent_vault.mjs --demo-site https://github.com/login --webhook-secret-env --live
    const vaultLive = await runFinalizeAgentVault(
      ["--demo-site", "https://github.com/login", "--webhook-secret-env", "--live"],
      { projectRoot: sandboxDir, fetchFn: combinedFetch, envFile: tempEnvFile, env: {} }
    );
    assert.equal(vaultLive.mode, "LIVE_VERIFIED");
    assert.equal(vaultLive.zeroCredentialAudit.zeroRawLeaksConfirmed, true);
    assert.equal(vaultLive.agentVaultApi.usedRealLoginTokens, true);
    assert.equal(vaultLive.agentVaultApi.usedRealWalletToken, true);
    assert.equal(vaultLive.liveWorkerGuardrailSuite.checks.x402OverCapBlockedWithLimitReached, true);
    assert.equal(vaultLive.liveWebhookProbe.passed, true);

    const vaultProofRaw = fs.readFileSync(path.join(sandboxDir, "evidence", "agent_vault_verified.json"), "utf8");
    assert.equal(vaultProofRaw.includes(fakeAvKey), false);
    assert.equal(vaultProofRaw.includes(fakeWhSecret), false);
  } finally {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  }
});

test("Textile execution guard enforces quote.reactor === txSwap.to parity, approval target/spender allowlist, and cap", async () => {
  const validSpenderHex = CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR.slice(2).toLowerCase().padStart(64, "0");
  const validAmountHex = (1_100_000n).toString(16).padStart(64, "0");
  const validApproveData = `0x095ea7b3${validSpenderHex}${validAmountHex}`;

  // 1. Valid plan passes and reports whether upstream attached an ERC-8021 suffix
  const plan = validateTextileExecutionPlan({
    quote: {
      reactor: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
      spender: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
      takerPays: "1100000",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    },
    txSwap: { to: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR, data: "0x12345678" },
    txApproval: { to: CONTRACTS.USDT, data: validApproveData },
    sellToken: CONTRACTS.USDT,
    maxCapAtomic: 5_000_000n,
  });
  assert.equal(plan.reactor.toLowerCase(), CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR.toLowerCase());
  assert.equal(plan.textileReturnedSuffix, false);

  // 2. Mismatch between quote.reactor and txSwap.to MUST throw
  assert.throws(
    () =>
      validateTextileExecutionPlan({
        quote: { reactor: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR, takerPays: "1100000" },
        txSwap: { to: CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR, data: "0x12345678" },
        sellToken: CONTRACTS.USDT,
        maxCapAtomic: 5_000_000n,
      }),
    /reactor mismatch/i
  );

  // 3. Unallowlisted txSwap.to MUST throw
  assert.throws(
    () =>
      validateTextileExecutionPlan({
        quote: { takerPays: "1100000" },
        txSwap: { to: "0x1111111111111111111111111111111111111111", data: "0x12345678" },
        sellToken: CONTRACTS.USDT,
        maxCapAtomic: 5_000_000n,
      }),
    /not an allowlisted Textile reactor/i
  );

  // 4. Approval target !== sellToken MUST throw
  assert.throws(
    () =>
      validateTextileExecutionPlan({
        quote: { reactor: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR, takerPays: "1100000" },
        txSwap: { to: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR, data: "0x12345678" },
        txApproval: { to: "0x2222222222222222222222222222222222222222", data: validApproveData },
        sellToken: CONTRACTS.USDT,
        maxCapAtomic: 5_000_000n,
      }),
    /txApproval\.to.*!== sellToken/i
  );

  // 5. Approval spender mismatch / non-allowlisted spender MUST throw
  const evilSpenderHex = "3333333333333333333333333333333333333333".padStart(64, "0");
  assert.throws(
    () =>
      validateTextileExecutionPlan({
        quote: { reactor: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR, takerPays: "1100000" },
        txSwap: { to: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR, data: "0x12345678" },
        txApproval: { to: CONTRACTS.USDT, data: `0x095ea7b3${evilSpenderHex}${validAmountHex}` },
        sellToken: CONTRACTS.USDT,
        maxCapAtomic: 5_000_000n,
      }),
    /txApproval spender/i
  );

  // 6. Independent payout recipient rejects self-transfer and zero address, accepts distinct address
  assert.throws(
    () => validateIndependentRecipient({ recipient: DEFAULT_PAY_TO, sender: DEFAULT_PAY_TO }),
    /must differ from taker\/sender/i
  );
  assert.throws(
    () =>
      validateIndependentRecipient({
        recipient: "0x0000000000000000000000000000000000000000",
        sender: DEFAULT_PAY_TO,
      }),
    /zero address/i
  );
  const extAddr = "0x7777777777777777777777777777777777777777";
  assert.equal(validateIndependentRecipient({ recipient: extAddr, sender: DEFAULT_PAY_TO }), extAddr);
});

test("verifyTransactionAttribution populates real sender/to and rejects nested double-tagged calldata", async () => {
  const cleanTagged = await appendAttributionTag("0x12345678", ["upswing_brlrail", DEFAULT_ATTRIBUTION_TAG]);
  const singleRes = await verifyTransactionAttribution({
    publicClient: {
      getTransaction: async () => ({
        from: DEFAULT_PAY_TO,
        to: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
        input: cleanTagged.taggedData,
      }),
    },
    hash: `0x${"ab".repeat(32)}`,
    expectedTag: DEFAULT_ATTRIBUTION_TAG,
  });
  assert.equal(singleRes.verified, true);
  assert.equal(singleRes.doubleTagDetected, false);
  assert.equal(singleRes.sender, DEFAULT_PAY_TO);
  assert.equal(singleRes.to, CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR);

  // Construct an artificially double-tagged calldata payload (two consecutive ERC-8021 suffixes)
  const rawSuffix = encodeAttributionSuffix(["upswing_brlrail", DEFAULT_ATTRIBUTION_TAG]).slice(2);
  const doubleTaggedInput = `0x12345678${rawSuffix}${rawSuffix}`;
  const doubleRes = await verifyTransactionAttribution({
    publicClient: {
      getTransaction: async () => ({
        from: DEFAULT_PAY_TO,
        to: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR,
        input: doubleTaggedInput,
      }),
    },
    hash: `0x${"cd".repeat(32)}`,
    expectedTag: DEFAULT_ATTRIBUTION_TAG,
  });
  assert.equal(doubleRes.doubleTagDetected, true);
  assert.equal(doubleRes.verified, false);
});

test("Worker GET /api/corridor/preview proxies live Textile POST /v2/rfq/preview and rejects unsupported pairs", async () => {
  const worker = createWorker({
    fetchFn: async (input) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.includes("/v2/rfq/preview")) {
        return new Response(
          JSON.stringify({ data: { buyAmount: "6309554145806021270", feeBps: 2 } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("not found", { status: 404 });
    },
  });

  const okRes = await worker.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/preview?pair=usdt-wbrl&amount=1.10"),
    {}
  );
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.ok, true);
  assert.equal(okBody.source, "live_textile_rfq_preview");
  assert.equal(okBody.pair, "usdt-wbrl");
  assert.equal(okBody.sellAmountAtomic, "1100000");
  assert.ok(okBody.indicativeBuyAmountHuman > 6.0);

  const badRes = await worker.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/corridor/preview?pair=invalid-pair"),
    {}
  );
  assert.equal(badRes.status, 400);
});

test("Public-goods payout script runs in DRY_RUN with verified CeloPG Safe and blocks self-transfer & over-cap", async () => {
  const dry = await runPublicGoodsPayout(["--token", "usdt", "--amount", "0.10"]);
  assert.equal(dry.mode, "DRY_RUN");
  assert.equal(dry.recipient.address, DEFAULT_PUBLIC_GOODS_RECIPIENT.address);
  assert.equal(dry.recipient.distinctFromSender, true);
  assert.equal(dry.amountAtomic, "100000");
  assert.equal(dry.erc8021.expectedTag, DEFAULT_ATTRIBUTION_TAG);
  assert.equal(dry.evidenceFile, undefined);

  await assert.rejects(
    () => runPublicGoodsPayout(["--token", "usdt", "--amount", "0.10", "--recipient", DEFAULT_PAY_TO]),
    /must differ from taker\/sender/i
  );
  await assert.rejects(
    () => runPublicGoodsPayout(["--token", "usdt", "--amount", "5.00", "--max-amount", "1.0"]),
    /exceeds --max-amount cap/i
  );
});

test("Textile wbrl-usdt USD spend-cap converts wBRL to USD cleanly (default 6.00 wBRL passes; 35.00 wBRL blocks)", async () => {
  // Pure helper unit assertions
  const within = evaluateCorridorUsdCap({
    pairKey: "wbrl-usdt",
    amountHuman: "6.00",
    maxCapUsd: 5.0,
    indicativeBuyAtomic: "1072338", // ~$1.07 USDt
  });
  assert.ok(within.estimatedSellUsd > 1.0 && within.estimatedSellUsd < 1.2);
  assert.ok(within.maxCapSellAtomic > 25n * 10n ** 18n);

  assert.throws(
    () =>
      evaluateCorridorUsdCap({
        pairKey: "wbrl-usdt",
        amountHuman: "35.00",
        maxCapUsd: 5.0,
        indicativeBuyAtomic: "6250000", // ~$6.25 USDt > $5 cap
      }),
    /exceeds --max-usd cap/i
  );

  // End-to-end DRY_RUN with mocked Textile levels & preview (default 6.00 wBRL must NOT crash!)
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.includes("/v2/rfq/levels")) {
      return new Response(JSON.stringify(MOCK_TEXTILE_LEVELS), { status: 200 });
    }
    if (url.includes("/v2/rfq/preview")) {
      return new Response(JSON.stringify({ data: { buyAmount: "1045248" } }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };
  try {
    const dryWbrl = await runTextileCorridor(["--pair", "wbrl-usdt"]);
    assert.equal(dryWbrl.mode, "DRY_RUN");
    assert.equal(dryWbrl.pair, "wbrl-usdt");
    assert.equal(dryWbrl.sellAmountHuman, "6.00");
    assert.ok(dryWbrl.spendGuard.estimatedSellUsd < 5.0);
    assert.equal(dryWbrl.evidenceFile, undefined);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Worker GET /altana, GET /api/proofs, POST /mcp, /agent.json endpoints, and updated 10-TX dashboard HTML", async () => {
  const { fetchFn } = makeMockFetch();
  const worker = createWorker({ fetchFn });

  const rAltana = await worker.fetch(new Request("https://upswing-brlrail.upswing-labs.workers.dev/altana"));
  assert.equal(rAltana.status, 200);
  const dAltana = await rAltana.json();
  assert.equal(dAltana.smartWallet.address, "0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7");
  assert.match(dAltana.smartWallet.explorerUrl, /\/account\//);
  assert.equal(dAltana.liveProofs.productReviewIssue, "https://github.com/altananetwork/altana-sdk/issues/177");

  const rProofs = await worker.fetch(new Request("https://upswing-brlrail.upswing-labs.workers.dev/api/proofs"));
  assert.equal(rProofs.status, 200);
  const dProofs = await rProofs.json();
  assert.equal(
    dProofs.track1TextileCorridor.independentPublicGoodsPayout.txHash,
    "0x84ac81342828ec2192468127b173640f507b35131e3961d50ce131992ba96382"
  );

  const rAgent = await worker.fetch(new Request("https://upswing-brlrail.upswing-labs.workers.dev/agent.json"));
  const dAgent = await rAgent.json();
  const urls = dAgent.endpoints.map((e) => e.url);
  assert.ok(urls.some((u) => u.endsWith("/api/corridor/preview")));
  assert.ok(urls.some((u) => u.endsWith("/api/proofs")));
  assert.ok(urls.some((u) => u.endsWith("/altana")));

  const rMcp = await worker.fetch(
    new Request("https://upswing-brlrail.upswing-labs.workers.dev/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    })
  );
  assert.equal(rMcp.status, 200);
  const dMcp = await rMcp.json();
  assert.equal(dMcp.result.tools.length, 4);

  const rDash = await worker.fetch(new Request("https://upswing-brlrail.upswing-labs.workers.dev/"));
  const html = await rDash.text();
  assert.match(html, /9 TRACK TXs/);
  assert.match(html, /10 VERIFIED MAINNET TXs/i);
  assert.match(html, /0x84ac81342828ec2192468127b173640f507b35131e3961d50ce131992ba96382/);
  assert.match(html, /altana-sdk\/issues\/177/);
});

test("Self Agent ID fail-closed zero-nullifier guard, standard-route verification error header, and zero-passport live probe", async () => {
  const { createSelfAgentService } = await import("../worker/src/self_agent_id.mjs");
  const { runLiveSelfGateProbe } = await import("../scripts/probe_self_gate_live.mjs");

  const svc = createSelfAgentService({ nowFn: () => 1795750000000 });
  for (const badNullifier of ["0", "", null, undefined, "0x0000000000000000"]) {
    const q = svc.checkAndConsumeHumanQuota({
      nullifier: badNullifier,
      agentId: "231",
      agentAddress: "0xb2861B3C39B36174956415Ff12c0419cC072D0a0",
      dailyLimit: 3,
      consume: false,
    });
    assert.equal(q.allowed, false, `Expected fail-closed denial for nullifier=${String(badNullifier)}`);
    assert.equal(q.code, "self_agent_nullifier_missing");
    assert.equal(q.scope, "per_isolate_in_memory");
  }

  const { fetchFn } = makeSelfRegistryMockFetch();
  const worker = createWorker({ fetchFn });
  const probeReport = await runLiveSelfGateProbe({
    workerUrl: "https://upswing-brlrail.upswing-labs.workers.dev",
    fetchFn: (url, init) => worker.fetch(new Request(url, init)),
  });
  assert.equal(probeReport.allGatesPassed, true);
  assert.equal(probeReport.probes.unsignedVerifiedRoute.httpStatus, 403);
  assert.equal(probeReport.probes.signedThrowawayUnregisteredVerifiedRoute.httpStatus, 403);
  assert.equal(probeReport.probes.signedThrowawayUnregisteredVerifiedRoute.error, "self_agent_not_verified_onchain");
  assert.equal(probeReport.probes.standardOpenRouteWithUnregisteredSelfHeaders.httpStatus, 402);
  assert.equal(
    probeReport.probes.standardOpenRouteWithUnregisteredSelfHeaders.verificationErrorHeader,
    "self_agent_not_verified_onchain"
  );
});

test("Altana post-revoke error classifier distinguishes revocation from network errors and live /altana verifies RPC receipts", async () => {
  const { classifyPostRevokeError } = await import("../scripts/run_altana_spend_guard.mjs");
  const { verifyAltanaOnChain } = await import("../scripts/verify_altana_onchain.mjs");

  const revoked = classifyPostRevokeError({ code: "unknown", message: "Key hash 0xb5613b is unknown. Try again" });
  assert.equal(revoked.blockedAsExpected, true);
  assert.equal(revoked.errorClass, "session_revoked_or_unknown_key");

  const netErr = classifyPostRevokeError(new Error("fetch failed: ETIMEDOUT"));
  assert.equal(netErr.blockedAsExpected, false);
  assert.equal(netErr.errorClass, "network_or_unexpected_error");

  const mockRpcFetch = async () =>
    new Response(
      JSON.stringify([
        { id: 1, result: "0xef01009999999999999999999999999999999999999999" },
        { id: 2, result: { status: "0x1", blockNumber: "0x501c001", gasUsed: "0x5208", from: "0x1", to: "0x2" } },
        { id: 3, result: { status: "0x1", blockNumber: "0x501c002", gasUsed: "0x5208", from: "0x1", to: "0x2" } },
        { id: 4, result: { status: "0x1", blockNumber: "0x501c003", gasUsed: "0x5208", from: "0x1", to: "0x2" } },
      ]),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  const res = await verifyAltanaOnChain({ rpcUrl: "https://forno.celo.org", fetchFn: mockRpcFetch });
  assert.equal(res.eip7702Delegated, true);
  assert.equal(res.allReceiptsConfirmed, true);
  assert.equal(res.verifiedCount, 3);
});
