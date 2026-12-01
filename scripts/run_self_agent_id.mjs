#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Track 3 Self Agent ID Status, Registration & Signed-Request Helper (Celo Mainnet 42220)
 *
 * Modes:
 * - `--mode status` (default, safe read-only): Queries Celo Mainnet SelfAgentRegistry
 *   (0xaC3DF9ABf80d0F5c020C06B04Cced27763355944) + https://agent-api.self.xyz/api/agent/info/42220/<id>
 *   for our agent wallet or any --address / --agent-id.
 * - `--mode register --live`: Initiates a real Celo Mainnet Self Agent ID registration session via
 *   `@selfxyz/agent-sdk` (or official POST https://agent-api.self.xyz/api/agent/register) and prints
 *   the deepLink / scanUrl QR for the Owner's 2024 Brazilian NFC e-passport!
 * - `--mode sign-probe --live`: Signs an HTTP request with exact `@selfxyz/agent-sdk` headers
 *   (`x-self-agent-signature`, `x-self-agent-timestamp`, `x-self-agent-address`) using CELO_AGENT_KEY_FILE
 *   (never exposes private key) and probes `/v1/x402/verified-fx-quote`.
 */
import { pathToFileURL } from "node:url";
import {
  AGENT_WALLET_ADDRESS,
  CELO_CHAIN_ID,
  CELO_RPC_URL,
  CONTRACTS,
  SELF_AGENT_API_BASE,
  WORKER_URL,
  loadAgentPrivateKey,
  parseCliArgs,
  safeJsonStringify,
  writeEvidence,
} from "./lib/config.mjs";
import {
  SELF_HEADERS,
  createSelfAgentService,
} from "../worker/src/self_agent_id.mjs";
import {
  addressToAgentKey,
  computeSelfSigningMessage,
  privateKeyToAddress,
  signPersonalMessage,
} from "../worker/src/self_crypto.mjs";

export function buildSelfAuthHeaders({ privateKey, method = "GET", url, rawBody = "", timestamp = String(Date.now()) }) {
  const address = privateKeyToAddress(privateKey);
  const msg = computeSelfSigningMessage(timestamp, method, url, rawBody);
  const signature = signPersonalMessage(msg, privateKey);
  return {
    [SELF_HEADERS.ADDRESS]: address,
    [SELF_HEADERS.SIGNATURE]: signature,
    [SELF_HEADERS.TIMESTAMP]: timestamp,
  };
}

export async function runSelfAgentId(argv = process.argv.slice(2)) {
  const { flags, options, isLive } = parseCliArgs(argv);
  const mode = (options.mode || "status").toLowerCase();
  const targetAddress = (options.address || AGENT_WALLET_ADDRESS).trim();
  const agentIdOpt = options["agent-id"] || process.env.SELF_AGENT_ID || "";
  const selfService = createSelfAgentService({ fetchFn: (u, init) => fetch(u, init) });

  if (mode === "status") {
    const onChain = await selfService.readOnChainStatus(addressToAgentKey(targetAddress), {
      rpcUrl: CELO_RPC_URL,
      registryAddress: CONTRACTS.SELF_AGENT_REGISTRY,
      bypassCache: true,
    });
    const effectiveId = onChain.agentId !== "0" ? onChain.agentId : agentIdOpt;
    const apiInfo = effectiveId
      ? await selfService.fetchSelfApiAgentInfo(effectiveId, {
          chainId: CELO_CHAIN_ID,
          apiBase: SELF_AGENT_API_BASE,
        })
      : null;

    const report = {
      mode: "STATUS_CHECK",
      chainId: CELO_CHAIN_ID,
      rpcUrl: CELO_RPC_URL,
      registry: CONTRACTS.SELF_AGENT_REGISTRY,
      humanProofProvider: CONTRACTS.SELF_HUMAN_PROOF_PROVIDER,
      queriedAddress: targetAddress,
      verifiedOnChain: Boolean(onChain.isVerified && onChain.isProofFresh && onChain.providerMatchesSelf),
      onChain,
      selfApiInfo: apiInfo,
      judgeVerifyUrl: effectiveId
        ? `${SELF_AGENT_API_BASE}/api/agent/info/${CELO_CHAIN_ID}/${effectiveId}`
        : `${SELF_AGENT_API_BASE}/api/agent/info/${CELO_CHAIN_ID}/<agentId>`,
      nextRegistrationCli:
        `npx --no-install self-agent register init --mode linked --human-address ${targetAddress} --network mainnet --minimum-age 18 --ofac --out .self/mainnet-session.json`,
      timestamp: new Date().toISOString(),
    };
    if (flags.has("write-dry-run")) {
      const evidenceFile = writeEvidence("runs/self_agent_id_status.json", report);
      return { ...report, evidenceFile };
    }
    return report;
  }

  if (mode === "register") {
    const regMode = options["reg-mode"] || "linked";
    const minimumAge = Number(options["minimum-age"] || "18");
    const ofac = options.ofac !== "false";
    const agentName = options.name || "Upswing BRL-Rail Agent";

    if (!isLive) {
      const dryPlan = {
        mode: "DRY_RUN",
        action: "self_agent_register_plan",
        network: "mainnet",
        chainId: CELO_CHAIN_ID,
        registry: CONTRACTS.SELF_AGENT_REGISTRY,
        registrationMode: regMode,
        humanAddress: targetAddress,
        agentName,
        disclosures: { minimumAge, ofac },
        cliCommands: [
          `npx --no-install self-agent register init --mode ${regMode} --human-address ${targetAddress} --network mainnet --minimum-age ${minimumAge} --ofac --out .self/mainnet-session.json`,
          "npx --no-install self-agent register wait --session .self/mainnet-session.json --open --timeout-seconds 1800",
          "npx --no-install self-agent register export --session .self/mainnet-session.json --unsafe --out-key ./secrets/self-agent.key",
        ],
        webPortalAlternative: "https://app.ai.self.xyz/",
        timestamp: new Date().toISOString(),
      };
      if (flags.has("write-dry-run")) {
        const evidenceFile = writeEvidence("runs/self_agent_id_register_dryrun.json", dryPlan);
        return { ...dryPlan, evidenceFile };
      }
      return dryPlan;
    }

    // Live registration session creation via official @selfxyz/agent-sdk or Self Agent API
    let sessionPayload;
    try {
      const sdk = await import("@selfxyz/agent-sdk");
      const session = await sdk.requestRegistration({
        mode: regMode,
        network: "mainnet",
        humanAddress: targetAddress,
        disclosures: { minimumAge, ofac },
        agentName,
      });
      sessionPayload = {
        source: "@selfxyz/agent-sdk",
        deepLink: session.deepLink,
        scanUrl: session.scanUrl,
        expiresAt: session.expiresAt,
        humanInstructions: session.humanInstructions,
      };
    } catch {
      const res = await fetch(`${SELF_AGENT_API_BASE}/api/agent/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          mode: regMode,
          network: "mainnet",
          humanAddress: targetAddress,
          disclosures: { minimumAge, ofac },
          agentName,
        }),
      });
      if (!res.ok) {
        throw new Error(`Self registration API HTTP ${res.status}: ${await res.text()}`);
      }
      const data = await res.json();
      sessionPayload = {
        source: "agent-api.self.xyz",
        deepLink: data.deepLink,
        scanUrl: data.scanUrl,
        expiresAt: data.expiresAt,
        humanInstructions: data.humanInstructions,
      };
    }

    const liveOut = {
      mode: "LIVE_REGISTRATION_INITIATED",
      chainId: CELO_CHAIN_ID,
      registry: CONTRACTS.SELF_AGENT_REGISTRY,
      humanAddress: targetAddress,
      ...sessionPayload,
      timestamp: new Date().toISOString(),
    };
    const evidenceFile = writeEvidence("self_agent_id_register_session.json", liveOut);
    return { ...liveOut, evidenceFile };
  }

  if (mode === "sign-probe") {
    const targetUrl = options.target || `${WORKER_URL}/v1/x402/verified-fx-quote?amountUsd=100`;
    if (!isLive) {
      const dryOut = {
        mode: "DRY_RUN",
        action: "sign_probe_plan",
        targetUrl,
        requiredHeaders: [SELF_HEADERS.SIGNATURE, SELF_HEADERS.TIMESTAMP, SELF_HEADERS.ADDRESS],
        signingScheme: "keccak256(timestamp + METHOD + canonicalUrl + keccak256(rawBody)) signed via EIP-191 personal_sign",
        nextLiveCommand: `CELO_AGENT_KEY_FILE=<path-to-key.json> node scripts/run_self_agent_id.mjs --mode sign-probe --target "${targetUrl}" --live`,
        timestamp: new Date().toISOString(),
      };
      return dryOut;
    }

    const { privateKey } = loadAgentPrivateKey({ required: true });
    const headers = buildSelfAuthHeaders({ privateKey, method: "GET", url: targetUrl, rawBody: "" });
    const res = await fetch(targetUrl, { method: "GET", headers });
    const bodyText = await res.text();
    let parsedBody;
    try {
      parsedBody = JSON.parse(bodyText);
    } catch {
      parsedBody = bodyText;
    }
    return {
      mode: "LIVE_SIGN_PROBE",
      targetUrl,
      signerAddress: headers[SELF_HEADERS.ADDRESS],
      httpStatus: res.status,
      selfVerifiedHeader: res.headers.get("X-Self-Agent-Verified"),
      selfAgentIdHeader: res.headers.get("X-Self-Agent-Id"),
      discountHeader: res.headers.get("X-Self-Discount-Applied"),
      response: parsedBody,
      timestamp: new Date().toISOString(),
    };
  }

  throw new Error(`Unknown --mode "${mode}". Use status, register, or sign-probe.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSelfAgentId()
    .then((result) => console.log(safeJsonStringify(result)))
    .catch((err) => {
      console.error(`Self Agent ID script failed: ${err?.message || err}`);
      process.exit(1);
    });
}
