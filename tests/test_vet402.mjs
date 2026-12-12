import test from "node:test";
import assert from "node:assert/strict";
import { CONTRACTS } from "../scripts/lib/config.mjs";
import { checkBeforePay } from "../scripts/lib/vet402.mjs";
import { runUsebuyIntel } from "../scripts/run_usebuy_intel.mjs";

const RESOURCE_ID = "803b68b514d6".padEnd(64, "0");

function mockFetch(decision) {
  const calls = [];
  const fn = async (input) => {
    const url = typeof input === "string" ? input : input.url;
    calls.push(url);
    if (url.includes("vet402.com/api/v1/resolve")) {
      return new Response(JSON.stringify({ resource: { resource_id: RESOURCE_ID } }), { status: 200 });
    }
    if (url.includes("vet402.com/api/v1/resources/")) {
      if (decision === "DOWN") return new Response("{}", { status: 503 });
      return new Response(JSON.stringify({ recommendation: decision }), { status: 200 });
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
        headers: { "PAYMENT-REQUIRED": Buffer.from(JSON.stringify(challenge)).toString("base64") },
      });
    }
    throw new Error(`unexpected fetch ${url}`);
  };
  return { fn, calls };
}

async function withEnv(key, fetchFn, body) {
  const origFetch = globalThis.fetch;
  const origKey = process.env.VET402_API_KEY;
  if (key) process.env.VET402_API_KEY = key;
  else delete process.env.VET402_API_KEY;
  globalThis.fetch = fetchFn;
  try {
    return await body();
  } finally {
    globalThis.fetch = origFetch;
    if (origKey === undefined) delete process.env.VET402_API_KEY;
    else process.env.VET402_API_KEY = origKey;
  }
}

test("vet402 check is off without VET402_API_KEY and makes no request", async () => {
  const { fn, calls } = mockFetch("ALLOW");
  const r = await withEnv(null, fn, () => checkBeforePay("https://gateway.usebuy.ai/v1/social/x/posts/search", "POST", fn));
  assert.deepEqual(r, { checked: false });
  assert.equal(calls.length, 0);
});

test("vet402 BLOCK stops runUsebuyIntel before any payment is built", async () => {
  const { fn } = mockFetch("BLOCK");
  await withEnv("test-key", fn, async () => {
    await assert.rejects(runUsebuyIntel([]), /vet402 BLOCK/);
  });
});

test("vet402 ALLOW is recorded in the dry-run report", async () => {
  const { fn } = mockFetch("ALLOW");
  const report = await withEnv("test-key", fn, () => runUsebuyIntel([]));
  assert.equal(report.mode, "DRY_RUN");
  assert.equal(report.vet402Check.checked, true);
  assert.equal(report.vet402Check.recommendation, "ALLOW");
});

test("vet402 unreachable does not block the call", async () => {
  const { fn } = mockFetch("DOWN");
  const report = await withEnv("test-key", fn, () => runUsebuyIntel([]));
  assert.equal(report.mode, "DRY_RUN");
  assert.equal(report.vet402Check.checked, false);
});
