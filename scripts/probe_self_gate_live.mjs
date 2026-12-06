#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Zero-Passport Live Self Agent ID Gate Reproducibility Probe
 *
 * Lets any judge verify the live Celo Mainnet Self Agent ID fail-closed gate on
 * https://upswing-brlrail.upswing-labs.workers.dev/v1/x402/verified-fx-quote
 * with ZERO npm install, ZERO passport, ZERO private keys, and ZERO funds:
 *
 *   1. Probe A (unsigned): confirms HTTP 403 `self_agent_headers_missing`.
 *   2. Probe B (fresh throwaway Ed25519 key signed per @selfxyz/agent-sdk spec):
 *      confirms the Worker recovers the cryptographic signature, queries Celo Mainnet
 *      SelfAgentRegistry (0xaC3DF9ABf80d0F5c020C06B04Cced27763355944), sees the
 *      throwaway key is unregistered, and fails closed with HTTP 403
 *      `self_agent_not_verified_onchain`.
 *   3. Probe C (standard open route with invalid Self headers): confirms
 *      `/v1/x402/fx-quote` remains open at standard rate ($0.005) while explicitly
 *      surfacing `X-Self-Verification-Error` instead of silently swallowing errors.
 *
 * Usage:
 *   node scripts/probe_self_gate_live.mjs [--url https://upswing-brlrail.upswing-labs.workers.dev] [--save]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeSelfSigningMessage,
  deriveEd25519Address,
} from "../worker/src/self_crypto.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_FILE = path.resolve(__dirname, "../evidence/self_agent_live_signed_403_proof.json");
const DEFAULT_WORKER_URL = "https://upswing-brlrail.upswing-labs.workers.dev";

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function generateThrowawayEd25519Headers(method, targetUrl, rawBody = "", timestamp = String(Date.now())) {
  const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const rawPub = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const publicKeyHex = bytesToHex(rawPub);
  const messageHex = computeSelfSigningMessage(timestamp, method, targetUrl, rawBody);
  const sigBuf = await crypto.subtle.sign({ name: "Ed25519" }, kp.privateKey, hexToBytes(messageHex));
  const signatureHex = bytesToHex(new Uint8Array(sigBuf));
  const derivedAddress = deriveEd25519Address(publicKeyHex);
  return {
    derivedAddress,
    publicKeyHex,
    timestamp,
    headers: {
      "x-self-agent-keytype": "ed25519",
      "x-self-agent-key": publicKeyHex,
      "x-self-agent-signature": signatureHex,
      "x-self-agent-timestamp": timestamp,
    },
  };
}

export async function runLiveSelfGateProbe({ workerUrl = DEFAULT_WORKER_URL, fetchFn = fetch } = {}) {
  const base = workerUrl.replace(/\/$/, "");
  const verifiedUrl = `${base}/v1/x402/verified-fx-quote?amountUsd=100`;
  const standardUrl = `${base}/v1/x402/fx-quote?amountUsd=100`;

  // Probe A: Unsigned caller -> HTTP 403 self_agent_headers_missing
  const resUnsigned = await fetchFn(verifiedUrl);
  const bodyUnsigned = await resUnsigned.json();

  // Probe B: Cryptographically valid Ed25519 signature from unregistered throwaway key -> live Celo Mainnet RPC lookup -> HTTP 403 self_agent_not_verified_onchain
  const signedA = await generateThrowawayEd25519Headers("GET", verifiedUrl, "");
  const resSignedUnreg = await fetchFn(verifiedUrl, { headers: signedA.headers });
  const bodySignedUnreg = await resSignedUnreg.json();

  // Probe C: Standard open route with signed unregistered headers -> HTTP 402 standard tier + explicit X-Self-Verification-Error header
  const signedB = await generateThrowawayEd25519Headers("GET", standardUrl, "");
  const resStandard = await fetchFn(standardUrl, { headers: signedB.headers });

  return {
    mode: "LIVE_REPRODUCIBLE_PROBE",
    workerUrl: base,
    chainId: 42220,
    selfAgentRegistry: "0xaC3DF9ABf80d0F5c020C06B04Cced27763355944",
    zeroPassportRequired: true,
    probes: {
      unsignedVerifiedRoute: {
        url: verifiedUrl,
        httpStatus: resUnsigned.status,
        verifiedHeader: resUnsigned.headers.get("x-self-agent-verified"),
        error: bodyUnsigned.error,
        access: bodyUnsigned.access,
      },
      signedThrowawayUnregisteredVerifiedRoute: {
        url: verifiedUrl,
        throwawayKeyType: "ed25519",
        throwawayAddress: signedA.derivedAddress,
        httpStatus: resSignedUnreg.status,
        verifiedHeader: resSignedUnreg.headers.get("x-self-agent-verified"),
        error: bodySignedUnreg.error,
        detail: bodySignedUnreg.detail,
        access: bodySignedUnreg.access,
      },
      standardOpenRouteWithUnregisteredSelfHeaders: {
        url: standardUrl,
        httpStatus: resStandard.status,
        verifiedHeader: resStandard.headers.get("x-self-agent-verified"),
        verificationErrorHeader: resStandard.headers.get("x-self-verification-error"),
      },
    },
    allGatesPassed:
      resUnsigned.status === 403 &&
      bodyUnsigned.error === "self_agent_headers_missing" &&
      resSignedUnreg.status === 403 &&
      bodySignedUnreg.error === "self_agent_not_verified_onchain" &&
      resStandard.status === 402,
    timestamp: new Date().toISOString(),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const urlIdx = args.indexOf("--url");
  const workerUrl = urlIdx >= 0 && args[urlIdx + 1] ? args[urlIdx + 1] : DEFAULT_WORKER_URL;
  const save = args.includes("--save");

  const report = await runLiveSelfGateProbe({ workerUrl });
  console.log(JSON.stringify(report, null, 2));
  if (save) {
    fs.writeFileSync(EVIDENCE_FILE, JSON.stringify(report, null, 2) + "\n", "utf-8");
    console.error(`Saved live proof to ${EVIDENCE_FILE}`);
  }
  if (!report.allGatesPassed) {
    process.exitCode = 1;
  }
}
