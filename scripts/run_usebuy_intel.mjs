#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Paid `usebuy.ai` Market Intelligence Caller (Celo Mainnet x402 USDt)
 *
 * Calls `https://gateway.usebuy.ai/v1/social/x/posts/search` ($0.005 USDt / 5000 atomic units)
 * over native Celo x402 EIP-3009 gasless settlement to fetch live BRL / wBRL / Celo FX market
 * intelligence before executing a cross-border remittance job.
 *
 * Safe DRY-RUN by default (probes live HTTP 402 PAYMENT-REQUIRED pricing & enforces --max-usd cap).
 * Pass `--live` with `CELO_AGENT_KEY_FILE` (or `CELO_AGENT_PRIVATE_KEY`) to sign EIP-3009 USDt
 * `transferWithAuthorization` and execute the paid call on Celo Mainnet!
 */
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import {
  AGENT_WALLET_ADDRESS,
  ATTRIBUTION_TAG,
  CELO_CHAIN_ID,
  CONTRACTS,
  USEBUY_GATEWAY,
  loadAgentPrivateKey,
  parseCliArgs,
  writeEvidence,
} from "./lib/config.mjs";
import { checkBeforePay } from "./lib/vet402.mjs";

const DEFAULT_PATH = "/v1/social/x/posts/search";
const DEFAULT_QUERY = "(BRL OR wBRL OR celo) -is:retweet";

function decodePaymentRequiredHeader(headerVal) {
  if (!headerVal) return null;
  try {
    const json = Buffer.from(headerVal, "base64").toString("utf8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function encodeBase64Json(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64");
}

function pickCeloUsdtRequirement(challenge) {
  const accepts = challenge?.accepts || [];
  return (
    accepts.find(
      (a) =>
        (a.network === "eip155:42220" || a.network === "celo") &&
        String(a.asset || "").toLowerCase() === CONTRACTS.USDT.toLowerCase()
    ) || null
  );
}

export async function runUsebuyIntel(argv = process.argv.slice(2)) {
  const { flags, options, isLive } = parseCliArgs(argv);
  const endpointPath = options.path || DEFAULT_PATH;
  const query = options.query || DEFAULT_QUERY;
  const maxUsd = Number(options["max-usd"] || "0.01");
  const targetUrl = `${USEBUY_GATEWAY}${endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`}`;
  const reqBody = JSON.stringify({ query, type: "latest" });

  // Step 1: Probe endpoint (expect HTTP 402 with x402 PAYMENT-REQUIRED header)
  const probeRes = await fetch(targetUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Upswing-BRL-Rail/1.0",
    },
    body: reqBody,
  });

  const paymentHeaderRaw = probeRes.headers.get("payment-required") || probeRes.headers.get("x-payment-required");
  let challenge = decodePaymentRequiredHeader(paymentHeaderRaw);
  const probeText = await probeRes.text();
  if (!challenge) {
    try {
      challenge = JSON.parse(probeText);
    } catch {
      challenge = null;
    }
  }

  if (probeRes.status !== 402 || !challenge) {
    throw new Error(`Expected HTTP 402 x402 challenge from ${targetUrl}, got HTTP ${probeRes.status}`);
  }

  const usdtReq = pickCeloUsdtRequirement(challenge);
  if (!usdtReq) {
    throw new Error(`usebuy.ai endpoint ${targetUrl} does not advertise Celo Mainnet USDt acceptance.`);
  }

  const requiredAtomic = BigInt(usdtReq.amount || usdtReq.maxAmountRequired || "0");
  const requiredUsd = Number(requiredAtomic) / 1_000_000;
  if (requiredUsd > maxUsd) {
    throw new Error(
      `Spend Guard BLOCK: usebuy.ai price $${requiredUsd.toFixed(6)} USDt exceeds --max-usd cap ($${maxUsd}).`
    );
  }

  const vet402Check = await checkBeforePay(targetUrl, "POST");
  if (vet402Check.checked && vet402Check.recommendation === "BLOCK") {
    throw new Error(
      `vet402 BLOCK: ${targetUrl} refused before payment (resource ${vet402Check.resourceId.slice(0, 12)}).`
    );
  }

  if (!isLive) {
    const dryReport = {
      mode: "DRY_RUN",
      chainId: CELO_CHAIN_ID,
      endpoint: targetUrl,
      query,
      payerWallet: AGENT_WALLET_ADDRESS,
      attributionTag: ATTRIBUTION_TAG,
      x402Version: challenge.x402Version ?? 2,
      selectedAsset: {
        symbol: "USDt",
        asset: usdtReq.asset,
        network: usdtReq.network,
        payTo: usdtReq.payTo,
        amountAtomic: requiredAtomic.toString(),
        amountUsd: requiredUsd,
        eip712Name: usdtReq.extra?.name || "Tether USD",
        eip712Version: usdtReq.extra?.version || "1",
      },
      spendGuardCheck: {
        maxCapUsd: maxUsd,
        withinCap: requiredUsd <= maxUsd,
      },
      vet402Check,
      nextLiveCommand:
        `CELO_AGENT_KEY_FILE=<path-to-key.json> node scripts/run_usebuy_intel.mjs --query "${query}" --live`,
      timestamp: new Date().toISOString(),
    };
    if (flags.has("write-dry-run")) {
      const evidenceFile = writeEvidence("runs/usebuy_intel_dryrun.json", dryReport);
      dryReport.evidenceFile = evidenceFile;
    }
    console.log(JSON.stringify(dryReport, null, 2));
    return dryReport;
  }

  // LIVE EXECUTION PATH: Sign EIP-3009 TransferWithAuthorization on Celo Mainnet USDt
  const { privateKeyToAccount } = await import("viem/accounts");
  const { privateKey } = loadAgentPrivateKey({ required: true });
  const account = privateKeyToAccount(privateKey);

  const nowSec = Math.floor(Date.now() / 1000);
  const validAfter = BigInt(nowSec - 60);
  const validBefore = BigInt(nowSec + Number(usdtReq.maxTimeoutSeconds || 300));
  const nonce = `0x${crypto.randomBytes(32).toString("hex")}`;

  const domain = {
    name: usdtReq.extra?.name || "Tether USD",
    version: usdtReq.extra?.version || "1",
    chainId: CELO_CHAIN_ID,
    verifyingContract: CONTRACTS.USDT,
  };

  const types = {
    TransferWithAuthorization: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "nonce", type: "bytes32" },
    ],
  };

  const message = {
    from: account.address,
    to: usdtReq.payTo,
    value: requiredAtomic,
    validAfter,
    validBefore,
    nonce,
  };

  const signature = await account.signTypedData({
    domain,
    types,
    primaryType: "TransferWithAuthorization",
    message,
  });

  const paymentPayload = {
    x402Version: challenge.x402Version ?? 2,
    resource: challenge.resource,
    accepted: usdtReq,
    payload: {
      signature,
      authorization: {
        from: account.address,
        to: usdtReq.payTo,
        value: requiredAtomic.toString(),
        validAfter: validAfter.toString(),
        validBefore: validBefore.toString(),
        nonce,
      },
    },
  };

  const encodedPayment = encodeBase64Json(paymentPayload);
  const paidRes = await fetch(targetUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Upswing-BRL-Rail/1.0",
      "PAYMENT-SIGNATURE": encodedPayment,
      "X-PAYMENT": encodedPayment,
    },
    body: reqBody,
  });

  const paidText = await paidRes.text();
  let paidJson = null;
  try {
    paidJson = JSON.parse(paidText);
  } catch {
    paidJson = { raw: paidText.slice(0, 1000) };
  }

  const paymentResponseRaw =
    paidRes.headers.get("payment-response") || paidRes.headers.get("x-payment-response");
  const paymentReceipt = decodePaymentRequiredHeader(paymentResponseRaw);

  if (!paidRes.ok) {
    throw new Error(
      `usebuy.ai paid request returned HTTP ${paidRes.status}: ${JSON.stringify(paidJson).slice(0, 400)}`
    );
  }

  const liveProof = {
    mode: "LIVE_CONFIRMED",
    chainId: CELO_CHAIN_ID,
    endpoint: targetUrl,
    query,
    payer: account.address,
    paidAsset: CONTRACTS.USDT,
    paidAmountAtomic: requiredAtomic.toString(),
    paidAmountUsd: requiredUsd,
    attributionTag: ATTRIBUTION_TAG,
    vet402Check,
    settlementReceipt: paymentReceipt,
    resultSummary: {
      httpStatus: paidRes.status,
      keys: paidJson && typeof paidJson === "object" ? Object.keys(paidJson) : [],
      sample: JSON.stringify(paidJson).slice(0, 800),
    },
    timestamp: new Date().toISOString(),
  };

  const evidenceFile = writeEvidence("usebuy_intel_proof.json", liveProof);
  liveProof.evidenceFile = evidenceFile;
  console.log(JSON.stringify(liveProof, null, 2));
  return liveProof;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runUsebuyIntel().catch((err) => {
    console.error("[run_usebuy_intel] ERROR:", err?.message || err);
    process.exitCode = 1;
  });
}
