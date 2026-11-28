#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Track 3 Live Proof Runner: Self Agent ID (#231) + Celo Native x402 Settlement
 *
 * Proves the complete Track 3 Judge Rubric end-to-end on Celo Mainnet (chainId 42220):
 *  1. Unverified Gate Check: Unsigned request to /v1/x402/verified-fx-quote -> HTTP 403 DENIED_UNVERIFIED_AGENT
 *  2. Verified Human-Backed 402 Challenge: Self-signed request (Agent #231, ZK Passport Proof-of-Human)
 *     -> HTTP 402 with X-Self-Agent-Verified: true, X-Self-Agent-Id: 231, 60% discount ($0.002 USDt vs $0.005)
 *  3. Live Gasless x402 Settlement (--live): Signs EIP-3009 TransferWithAuthorization ($0.002 USDt)
 *     from Self Agent #231 (0xb286...D0a0) -> settled on Celo Mainnet via api.x402.celo.org -> HTTP 200 + TX hash!
 *
 * Security: Reads SELF_AGENT_KEY_FILE (default ../../../secrets/self-agent.key) ONLY in memory; NEVER logs keys.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  ATTRIBUTION_TAG,
  CELO_CHAIN_ID,
  CONTRACTS,
  PROJECT_ROOT,
  WORKER_URL,
  parseCliArgs,
  safeJsonStringify,
  writeEvidence,
} from "./lib/config.mjs";
import { buildSelfAuthHeaders } from "./run_self_agent_id.mjs";

const DEFAULT_SELF_KEY_PATH = path.resolve(PROJECT_ROOT, "..", "..", "secrets", "self-agent.key");

function loadSelfPrivateKey(customPath) {
  const keyPath = customPath || process.env.SELF_AGENT_KEY_FILE || DEFAULT_SELF_KEY_PATH;
  if (!fs.existsSync(keyPath)) {
    throw new Error(`Self Agent signing key file not found at ${keyPath}`);
  }
  const raw = fs.readFileSync(keyPath, "utf8").trim();
  let hex = raw;
  if (raw.startsWith("{")) {
    const parsed = JSON.parse(raw);
    hex = parsed.privateKey || parsed.private_key || parsed.key || "";
  }
  if (!hex.startsWith("0x")) hex = `0x${hex}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(`Invalid private key format in ${keyPath}`);
  }
  return hex;
}

function decodeBase64Json(val) {
  if (!val) return null;
  try {
    return JSON.parse(Buffer.from(val, "base64").toString("utf8"));
  } catch {
    return null;
  }
}

function encodeBase64Json(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64");
}

export async function runSelfAgentX402(argv = process.argv.slice(2)) {
  const { options, isLive } = parseCliArgs(argv);
  const amountUsd = Number(options["amount-usd"] || "100");
  const maxUsd = Number(options["max-usd"] || "0.005");
  const workerUrl = (options["worker-url"] || WORKER_URL).replace(/\/+$/, "");
  const targetUrl = `${workerUrl}/v1/x402/verified-fx-quote?amountUsd=${encodeURIComponent(String(amountUsd))}`;

  // Step 1: Prove unverified agent is turned away with HTTP 403
  const unsignedRes = await fetch(targetUrl, {
    method: "GET",
    headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail-Proof/1.0" },
  });
  const unsignedBody = await unsignedRes.json();
  if (unsignedRes.status !== 403 || unsignedBody?.access !== "DENIED_UNVERIFIED_AGENT") {
    throw new Error(`Expected HTTP 403 DENIED_UNVERIFIED_AGENT for unsigned caller, got HTTP ${unsignedRes.status}`);
  }

  // Step 2: Sign request with Self Agent #231 key and confirm 60% discount ($0.002 USDt) 402 challenge
  const privateKey = loadSelfPrivateKey(options["key-file"]);
  const authHeaders1 = buildSelfAuthHeaders({ privateKey, method: "GET", url: targetUrl, rawBody: "" });
  const challengeRes = await fetch(targetUrl, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": "Upswing-BRL-Rail-Proof/1.0",
      ...authHeaders1,
    },
  });
  const challengeBody = await challengeRes.json();
  const challengeHeader =
    challengeRes.headers.get("payment-required") || challengeRes.headers.get("x-payment-required");
  const challenge = decodeBase64Json(challengeHeader) || challengeBody;

  if (challengeRes.status !== 402 || challengeRes.headers.get("x-self-agent-verified") !== "true") {
    throw new Error(
      `Expected HTTP 402 + X-Self-Agent-Verified: true for Self Agent #231, got HTTP ${challengeRes.status}: ${JSON.stringify(challengeBody).slice(0, 400)}`
    );
  }

  const usdtReq = (challenge?.accepts || []).find(
    (a) => a.network === "eip155:42220" && String(a.asset || "").toLowerCase() === CONTRACTS.USDT.toLowerCase()
  );
  if (!usdtReq) {
    throw new Error("Celo Mainnet USDt requirement missing from verified-fx-quote 402 challenge.");
  }

  const requiredAtomic = BigInt(usdtReq.amount || usdtReq.maxAmountRequired || "0");
  const requiredUsd = Number(requiredAtomic) / 1_000_000;
  if (requiredUsd > maxUsd) {
    throw new Error(`Spend guard BLOCK: $${requiredUsd} USDt exceeds --max-usd $${maxUsd}`);
  }

  if (!isLive) {
    const dryReport = {
      mode: "DRY_RUN",
      track: "Track 3 — Verified Agent Payments (Self Agent ID + Celo x402)",
      chainId: CELO_CHAIN_ID,
      targetUrl,
      step1UnverifiedGate: {
        httpStatus: unsignedRes.status,
        access: unsignedBody.access,
        error: unsignedBody.error,
        verifiedBlocked: true,
      },
      step2VerifiedDiscountChallenge: {
        httpStatus: challengeRes.status,
        selfAgentVerified: challengeRes.headers.get("x-self-agent-verified"),
        selfAgentId: challengeRes.headers.get("x-self-agent-id"),
        discountApplied: challengeRes.headers.get("x-self-discount-applied"),
        quotaRemaining: challengeRes.headers.get("x-self-human-quota-remaining"),
        discountedUsdtAtomic: requiredAtomic.toString(),
        discountedUsdtHuman: requiredUsd,
        payTo: usdtReq.payTo,
      },
      nextLiveCommand: "node scripts/run_self_agent_x402.mjs --live",
      timestamp: new Date().toISOString(),
    };
    const evidenceFile = writeEvidence("self_agent_x402_dryrun.json", dryReport);
    return { ...dryReport, evidenceFile };
  }

  // Step 3 (LIVE): Sign EIP-3009 TransferWithAuthorization + fresh Self Agent auth headers and settle on Celo Mainnet!
  const { privateKeyToAccount } = await import("viem/accounts");
  const account = privateKeyToAccount(privateKey);

  const nowSec = Math.floor(Date.now() / 1000);
  const validAfter = BigInt(nowSec - 60);
  const validBefore = BigInt(nowSec + Number(usdtReq.maxTimeoutSeconds || 300));
  const nonce = `0x${crypto.randomBytes(32).toString("hex")}`;

  const signature = await account.signTypedData({
    domain: {
      name: usdtReq.extra?.name || "Tether USD",
      version: usdtReq.extra?.version || "1",
      chainId: CELO_CHAIN_ID,
      verifyingContract: CONTRACTS.USDT,
    },
    types: {
      TransferWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "TransferWithAuthorization",
    message: {
      from: account.address,
      to: usdtReq.payTo,
      value: requiredAtomic,
      validAfter,
      validBefore,
      nonce,
    },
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
  const authHeaders2 = buildSelfAuthHeaders({ privateKey, method: "GET", url: targetUrl, rawBody: "" });

  const paidRes = await fetch(targetUrl, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": "Upswing-BRL-Rail-Proof/1.0",
      ...authHeaders2,
      "PAYMENT-SIGNATURE": encodedPayment,
    },
  });

  const paidText = await paidRes.text();
  let paidJson = null;
  try {
    paidJson = JSON.parse(paidText);
  } catch {
    paidJson = { raw: paidText.slice(0, 1000) };
  }

  if (!paidRes.ok) {
    throw new Error(
      `Live Self-verified x402 payment failed with HTTP ${paidRes.status}: ${JSON.stringify(paidJson).slice(0, 600)}`
    );
  }

  const paymentResponseRaw =
    paidRes.headers.get("payment-response") || paidRes.headers.get("x-payment-response");
  const paymentReceipt = decodeBase64Json(paymentResponseRaw);
  const txHash = paidJson?.settlement?.transaction || paymentReceipt?.transaction || null;

  const liveProof = {
    mode: "LIVE_CONFIRMED",
    track: "Track 3 — Verified Agent Payments (Self Agent ID + Celo Native x402)",
    chainId: CELO_CHAIN_ID,
    network: "eip155:42220",
    targetUrl,
    attributionTag: ATTRIBUTION_TAG,
    step1UnverifiedGate: {
      httpStatus: unsignedRes.status,
      access: unsignedBody.access,
      error: unsignedBody.error,
      verifiedBlocked: true,
    },
    step2VerifiedDiscountChallenge: {
      httpStatus: challengeRes.status,
      selfAgentVerified: challengeRes.headers.get("x-self-agent-verified"),
      selfAgentId: challengeRes.headers.get("x-self-agent-id"),
      discountApplied: challengeRes.headers.get("x-self-discount-applied"),
      discountedUsdtAtomic: requiredAtomic.toString(),
      discountedUsdtHuman: requiredUsd,
      standardUsdtHuman: 0.005,
    },
    step3LiveX402Settlement: {
      httpStatus: paidRes.status,
      payerSelfAgentAddress: account.address,
      payToMerchantWallet: usdtReq.payTo,
      asset: CONTRACTS.USDT,
      amountAtomic: requiredAtomic.toString(),
      amountUsd: requiredUsd,
      txHash,
      celoscanTxUrl: txHash ? `https://celoscan.io/tx/${txHash}` : null,
      blockNumber: paidJson?.settlement?.blockNumber ?? paymentReceipt?.blockNumber ?? null,
      facilitator: "https://api.x402.celo.org",
      selfIdentity: paidJson?.selfIdentity || null,
      humanQuota: paidJson?.humanQuota || null,
      corridorQuoteSummary: {
        corridorSource: paidJson?.corridorSource,
        amountUsd: paidJson?.quote?.amountUsd,
        textileRateBrlPerUsd: paidJson?.quote?.textileRateBrlPerUsd,
        estimatedNetWbrl: paidJson?.quote?.estimatedNetWbrl,
        savingsBrlVsLegacyWire: paidJson?.quote?.upswingCeloRail?.savingsBrl,
      },
      paymentReceipt,
    },
    timestamp: new Date().toISOString(),
  };

  const evidenceFile = writeEvidence("self_agent_x402_live_proof.json", liveProof);
  return { ...liveProof, evidenceFile };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSelfAgentX402()
    .then((res) => console.log(safeJsonStringify(res)))
    .catch((err) => {
      console.error(`[run_self_agent_x402] ERROR: ${err?.message || err}`);
      process.exit(1);
    });
}
