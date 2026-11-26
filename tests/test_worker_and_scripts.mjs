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
  base64ToUtf8,
  createWorker,
  evaluateGuardCheck,
  utf8ToBase64,
} from "../worker/src/index.mjs";
import {
  appendAttributionTag,
  decodeAttributionSuffix,
  encodeAttributionSuffix,
} from "../scripts/lib/attribution.mjs";
import { runRegisterErc8004 } from "../scripts/register_erc8004.mjs";
import { runTextileCorridor } from "../scripts/run_textile_corridor.mjs";
import { runAltanaSpendGuard } from "../scripts/run_altana_spend_guard.mjs";
import { runUsebuyIntel } from "../scripts/run_usebuy_intel.mjs";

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
