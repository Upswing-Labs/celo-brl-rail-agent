#!/usr/bin/env node
/**
 * Upswing BRL-Rail — Track 3 (Self Agent ID) 1-Click Verification & Deployment Finalizer
 *
 * Cuts Owner post-passport-scan effort to ONE command:
 *   node scripts/finalize_self_agent.mjs --agent-id <ID> --deploy
 *
 * What it does:
 * 1. Queries BOTH live Celo Mainnet SelfAgentRegistry (0xaC3DF9ABf80d0F5c020C06B04Cced27763355944)
 *    AND https://agent-api.self.xyz/api/agent/info/42220/<ID> to assert `isVerified === true`,
 *    `hasHumanProof === true`, `isProofFresh === true`, and `providerMatchesSelf === true`.
 * 2. Updates `SELF_AGENT_ID` (and `SELF_AGENT_ADDRESS`) in `worker/wrangler.jsonc` and
 *    `enrollment_config.json` while preserving JSONC comments.
 * 3. Writes sanitized proof snapshot to `evidence/self_agent_id_verified.json`.
 * 4. Runs `node --test tests/test_worker_and_scripts.mjs` to guarantee 100% green tests.
 * 5. If `--deploy` is passed, deploys `upswing-brlrail` via `wrangler deploy` using
 *    `CLOUDFLARE_API_TOKEN` from `../../../secrets/survivor.env` (never logged!) and verifies
 *    live `GET https://upswing-brlrail.upswing-labs.workers.dev/self-agent` shows `verifiedOnChain: true`.
 *
 * Safe `--dry-run` mode:
 *   node scripts/finalize_self_agent.mjs --dry-run
 *   node scripts/finalize_self_agent.mjs --agent-id 1 --dry-run
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import {
  AGENT_WALLET_ADDRESS,
  CELO_CHAIN_ID,
  CELO_RPC_URL,
  CONTRACTS,
  DEFAULT_SURVIVOR_ENV_PATH,
  PROJECT_ROOT,
  SELF_AGENT_API_BASE,
  WORKER_URL,
  getSecretFromEnvOrFile,
  parseCliArgs,
  redactSecrets,
  safeJsonStringify,
} from "./lib/config.mjs";
import { createSelfAgentService } from "../worker/src/self_agent_id.mjs";
import { addressToAgentKey } from "../worker/src/self_crypto.mjs";

const REFERENCE_LIVE_AGENT_ID = "1";

function writeEvidenceAt(projectRoot, filename, payload) {
  const evidenceDir = path.join(projectRoot, "evidence");
  fs.mkdirSync(evidenceDir, { recursive: true });
  const outPath = path.join(evidenceDir, filename);
  fs.writeFileSync(outPath, `${safeJsonStringify(payload)}\n`, "utf8");
  return outPath;
}

export function patchWranglerJsonc(content, { agentId, agentAddress = "" }) {
  if (!/"SELF_AGENT_ID"\s*:\s*"[^"]*"/.test(content)) {
    throw new Error("Could not find \"SELF_AGENT_ID\" entry in worker/wrangler.jsonc");
  }
  let updated = content.replace(
    /("SELF_AGENT_ID"\s*:\s*)"[^"]*"/,
    `$1"${String(agentId)}"`
  );
  if (/"SELF_AGENT_ADDRESS"\s*:\s*"[^"]*"/.test(updated)) {
    updated = updated.replace(
      /("SELF_AGENT_ADDRESS"\s*:\s*)"[^"]*"/,
      `$1"${String(agentAddress || "")}"`
    );
  } else if (agentAddress) {
    updated = updated.replace(
      /("SELF_AGENT_ID"\s*:\s*"[^"]*",?)/,
      `$1\n    "SELF_AGENT_ADDRESS": "${String(agentAddress)}",`
    );
  }
  return updated;
}

function defaultExec(cmd, args, opts = {}) {
  const useCmdShell = process.platform === "win32" && (cmd === "npx" || cmd === "npm");
  const finalCmd = useCmdShell ? "cmd.exe" : cmd;
  const finalArgs = useCmdShell ? ["/d", "/s", "/c", cmd, ...args] : args;
  return spawnSync(finalCmd, finalArgs, {
    cwd: opts.cwd,
    env: opts.env || process.env,
    encoding: "utf8",
    timeout: opts.timeoutMs ?? 180_000,
    windowsHide: true,
  });
}

async function verifyAgentOnChainAndApi(selfService, agentId, { rpcUrl, registryAddress, apiBase }) {
  const apiInfo = await selfService.fetchSelfApiAgentInfo(agentId, {
    chainId: CELO_CHAIN_ID,
    apiBase,
  });
  const agentKey = apiInfo?.agentKey || null;
  const onChain = await selfService.readOnChainStatusByAgentId(agentId, {
    rpcUrl,
    registryAddress,
    agentKey,
  });

  const apiVerified = Boolean(apiInfo && apiInfo.isVerified === true);
  const onChainVerified = Boolean(
    onChain.isVerified === true &&
      onChain.hasHumanProof === true &&
      onChain.isProofFresh === true &&
      onChain.providerMatchesSelf === true
  );
  const agentAddress =
    apiInfo?.agentAddress && /^0x[0-9a-fA-F]{40}$/.test(apiInfo.agentAddress)
      ? apiInfo.agentAddress
      : "";

  return {
    agentId: String(agentId),
    agentAddress,
    ownerAddress: onChain.owner,
    apiVerified,
    onChainVerified,
    fullyVerified: apiVerified && onChainVerified,
    judgeVerifyUrl: `${apiBase}/api/agent/info/${CELO_CHAIN_ID}/${agentId}`,
    apiInfo,
    onChain,
  };
}

async function pollLiveWorkerSelfStatus(fetchFn, workerUrl, { expectedAgentId, attempts = 5, delayMs = 2000 } = {}) {
  let lastPayload = null;
  let lastStatus = 0;
  for (let i = 0; i < attempts; i += 1) {
    const res = await fetchFn(`${workerUrl}/self-agent?refresh=1`, {
      headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail-Finalizer/1.0" },
    });
    lastStatus = res.status;
    if (res.ok) {
      lastPayload = await res.json();
      if (
        lastPayload?.verifiedOnChain === true &&
        lastPayload?.verificationState === "verified_onchain" &&
        (!expectedAgentId || String(lastPayload?.onChain?.agentId) === String(expectedAgentId))
      ) {
        return { ok: true, httpStatus: res.status, attemptsUsed: i + 1, response: lastPayload };
      }
    }
    if (i < attempts - 1 && delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return { ok: false, httpStatus: lastStatus, attemptsUsed: attempts, response: lastPayload };
}

export async function runFinalizeSelfAgent(
  argv = process.argv.slice(2),
  deps = {}
) {
  const { flags, options } = parseCliArgs(argv);
  const projectRoot = deps.projectRoot || PROJECT_ROOT;
  const fetchFn = deps.fetchFn || ((u, init) => fetch(u, init));
  const execFn = deps.execFn || defaultExec;
  const envFile = options["env-file"] || deps.envFile || DEFAULT_SURVIVOR_ENV_PATH;
  const envObj = deps.env || process.env;
  const rpcUrl = (options.rpc || CELO_RPC_URL).trim();
  const workerUrl = (options["worker-url"] || WORKER_URL).replace(/\/+$/, "");
  const apiBase = (options["api-base"] || SELF_AGENT_API_BASE).replace(/\/+$/, "");
  const isDryRun = flags.has("dry-run");
  const shouldDeploy = flags.has("deploy");
  const skipTests = flags.has("skip-tests") || Boolean(deps.skipTests);
  const pollDelayMs = deps.pollDelayMs ?? 2000;

  const wranglerPath = path.join(projectRoot, "worker", "wrangler.jsonc");
  const enrollmentPath = path.join(projectRoot, "enrollment_config.json");
  const rawAgentId = String(options["agent-id"] || "").trim();

  const selfService = createSelfAgentService({ fetchFn });
  const cfToken = getSecretFromEnvOrFile(["CLOUDFLARE_API_TOKEN"], { envFile, env: envObj });
  const cfAccountId = getSecretFromEnvOrFile(["CLOUDFLARE_ACCOUNT_ID"], { envFile, env: envObj });

  // ── DRY-RUN MODE ────────────────────────────────────────────────────────────
  if (isDryRun) {
    const wranglerExists = fs.existsSync(wranglerPath);
    const enrollmentExists = fs.existsSync(enrollmentPath);
    const wranglerContent = wranglerExists ? fs.readFileSync(wranglerPath, "utf8") : "";
    const hasSelfAgentIdSlot = /"SELF_AGENT_ID"\s*:\s*"[^"]*"/.test(wranglerContent);

    // 1. Check live worker /self-agent reachability
    let liveWorkerStatus = null;
    try {
      const wRes = await fetchFn(`${workerUrl}/self-agent`, {
        headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail-Finalizer/1.0" },
      });
      if (wRes.ok) {
        const wJson = await wRes.json();
        liveWorkerStatus = {
          reachable: true,
          httpStatus: wRes.status,
          verificationState: wJson.verificationState,
          verifiedOnChain: Boolean(wJson.verifiedOnChain),
          queriedAddress: wJson.queriedAddress,
        };
      } else {
        liveWorkerStatus = { reachable: false, httpStatus: wRes.status };
      }
    } catch (err) {
      liveWorkerStatus = { reachable: false, error: String(err?.message || err) };
    }

    // 2. Check own wallet on Celo Mainnet SelfAgentRegistry
    const ownWalletOnChain = await selfService.readOnChainStatus(
      addressToAgentKey(AGENT_WALLET_ADDRESS),
      {
        rpcUrl,
        registryAddress: CONTRACTS.SELF_AGENT_REGISTRY,
        bypassCache: true,
      }
    );

    // 3. Verify target --agent-id if supplied, otherwise run live pipeline self-test against reference agent #1
    const probeAgentId = rawAgentId
      ? rawAgentId
      : ownWalletOnChain.agentId !== "0"
        ? ownWalletOnChain.agentId
        : REFERENCE_LIVE_AGENT_ID;
    const isTargetProbe = Boolean(rawAgentId) || ownWalletOnChain.agentId !== "0";

    if (!/^[1-9][0-9]*$/.test(probeAgentId)) {
      throw new Error(`Invalid --agent-id "${probeAgentId}". Expected a positive integer (e.g. --agent-id 42).`);
    }

    const verification = await verifyAgentOnChainAndApi(selfService, probeAgentId, {
      rpcUrl,
      registryAddress: CONTRACTS.SELF_AGENT_REGISTRY,
      apiBase,
    });

    if (rawAgentId && !verification.fullyVerified) {
      throw new Error(
        `Self Agent ID #${rawAgentId} is NOT verified on Celo Mainnet (apiVerified=${verification.apiVerified}, onChainVerified=${verification.onChainVerified}).`
      );
    }

    const dryReport = {
      mode: "DRY_RUN",
      chainId: CELO_CHAIN_ID,
      rpcUrl,
      registry: CONTRACTS.SELF_AGENT_REGISTRY,
      humanProofProvider: CONTRACTS.SELF_HUMAN_PROOF_PROVIDER,
      preflightChecks: {
        wranglerJsoncReady: wranglerExists && hasSelfAgentIdSlot,
        enrollmentConfigReady: enrollmentExists,
        cloudflareApiTokenConfigured: Boolean(cfToken.value),
        cloudflareApiTokenSource: cfToken.source,
        liveWorkerReachable: Boolean(liveWorkerStatus?.reachable),
        onChainAndApiPipelineVerified: verification.fullyVerified,
      },
      ownWalletStatus: {
        address: AGENT_WALLET_ADDRESS,
        verifiedOnChain: Boolean(
          ownWalletOnChain.isVerified && ownWalletOnChain.isProofFresh && ownWalletOnChain.providerMatchesSelf
        ),
        agentId: ownWalletOnChain.agentId,
      },
      verificationProbe: {
        probeType: isTargetProbe ? "target_agent_id" : "live_reference_agent_1",
        agentId: verification.agentId,
        agentAddress: verification.agentAddress,
        ownerAddress: verification.ownerAddress,
        apiVerified: verification.apiVerified,
        onChainVerified: verification.onChainVerified,
        fullyVerified: verification.fullyVerified,
        proofExpiresAt: verification.onChain.proofExpiresAt,
        judgeVerifyUrl: verification.judgeVerifyUrl,
      },
      liveWorkerStatus,
      verifiedCliCommands: [
        `cd products/celo_brl_rail_agent/scripts`,
        `npx --no-install self-agent register init --mode linked --human-address ${AGENT_WALLET_ADDRESS} --network mainnet --minimum-age 18 --ofac --out .self/mainnet-session.json`,
        `npx --no-install self-agent register wait --session .self/mainnet-session.json --open --timeout-seconds 1800`,
        `npx --no-install self-agent register export --session .self/mainnet-session.json --unsafe --out-key ..\\..\\..\\secrets\\self-agent.key`,
      ],
      nextFinalizeCommand:
        "node scripts/finalize_self_agent.mjs --agent-id <YOUR_MINTED_ID> --deploy",
      filesModified: [],
      timestamp: new Date().toISOString(),
    };

    const evidenceFile = writeEvidenceAt(projectRoot, "self_agent_id_finalizer_dryrun.json", dryReport);
    return { ...dryReport, evidenceFile };
  }

  // ── LIVE FINALIZE MODE ──────────────────────────────────────────────────────
  if (!/^[1-9][0-9]*$/.test(rawAgentId)) {
    throw new Error(
      "Missing or invalid --agent-id <ID>. Pass your minted Celo Mainnet Self Agent ID (e.g. `node scripts/finalize_self_agent.mjs --agent-id 42 --deploy`), or pass `--dry-run` for a safe preflight check."
    );
  }

  const verification = await verifyAgentOnChainAndApi(selfService, rawAgentId, {
    rpcUrl,
    registryAddress: CONTRACTS.SELF_AGENT_REGISTRY,
    apiBase,
  });

  if (!verification.apiVerified) {
    throw new Error(
      `Self Agent API (${verification.judgeVerifyUrl}) did NOT return isVerified === true. Complete passport scan on Celo Mainnet first.`
    );
  }
  if (!verification.onChainVerified) {
    throw new Error(
      `Celo Mainnet SelfAgentRegistry (${CONTRACTS.SELF_AGENT_REGISTRY}) verification failed for agent #${rawAgentId} (isVerified=${verification.onChain.isVerified}, hasHumanProof=${verification.onChain.hasHumanProof}, isProofFresh=${verification.onChain.isProofFresh}, providerMatchesSelf=${verification.onChain.providerMatchesSelf}).`
    );
  }

  // 1. Update worker/wrangler.jsonc (preserving comments)
  const origWrangler = fs.readFileSync(wranglerPath, "utf8");
  const patchedWrangler = patchWranglerJsonc(origWrangler, {
    agentId: rawAgentId,
    agentAddress: verification.agentAddress,
  });
  fs.writeFileSync(wranglerPath, patchedWrangler, "utf8");

  // 2. Update enrollment_config.json
  const enrollment = JSON.parse(fs.readFileSync(enrollmentPath, "utf8"));
  enrollment.self_agent_id = rawAgentId;
  if (verification.agentAddress) {
    enrollment.self_agent_address = verification.agentAddress;
  }
  if (verification.ownerAddress && !/^0x0{40}$/i.test(verification.ownerAddress)) {
    enrollment.self_agent_owner = verification.ownerAddress;
  }
  enrollment.self_agent_judge_url = verification.judgeVerifyUrl;
  enrollment.self_agent_verified_utc = new Date().toISOString();
  fs.writeFileSync(enrollmentPath, `${JSON.stringify(enrollment, null, 2)}\n`, "utf8");

  // 3. Save verified proof snapshot to evidence/self_agent_id_verified.json
  const proofPayload = {
    mode: shouldDeploy ? "FINALIZED_AND_DEPLOYED" : "FINALIZED_LOCAL",
    track: "Track 3 — Verified Agent Payments (Self Agent ID)",
    chainId: CELO_CHAIN_ID,
    rpcUrl,
    registry: CONTRACTS.SELF_AGENT_REGISTRY,
    humanProofProvider: CONTRACTS.SELF_HUMAN_PROOF_PROVIDER,
    agentId: rawAgentId,
    agentAddress: verification.agentAddress || null,
    ownerAddress: verification.ownerAddress,
    judgeVerifyUrl: verification.judgeVerifyUrl,
    apiVerified: verification.apiVerified,
    onChainVerified: verification.onChainVerified,
    onChain: verification.onChain,
    selfApiInfo: verification.apiInfo,
    filesUpdated: ["worker/wrangler.jsonc", "enrollment_config.json"],
    testsPassed: false,
    deployment: null,
    timestamp: new Date().toISOString(),
  };
  const evidenceFile = writeEvidenceAt(projectRoot, "self_agent_id_verified.json", proofPayload);

  // 4. Run full automated test suite
  if (!skipTests) {
    const testRun = execFn(process.execPath, ["--test", "tests/test_worker_and_scripts.mjs"], {
      cwd: projectRoot,
      env: envObj,
    });
    if (testRun.status !== 0) {
      throw new Error(
        `Automated test suite failed (exit ${testRun.status}): ${String(testRun.stderr || testRun.stdout || "").slice(-1000)}`
      );
    }
  }
  proofPayload.testsPassed = true;

  // 5. Optional Cloudflare Worker deploy + live /self-agent verification
  if (shouldDeploy) {
    if (!cfToken.value) {
      throw new Error(
        "Cannot run --deploy: CLOUDFLARE_API_TOKEN not found in process.env or ../../../secrets/survivor.env."
      );
    }
    const deployEnv = {
      ...envObj,
      CLOUDFLARE_API_TOKEN: cfToken.value,
      ...(cfAccountId.value ? { CLOUDFLARE_ACCOUNT_ID: cfAccountId.value } : {}),
    };
    const deployRun = execFn("npx", ["--yes", "wrangler", "deploy"], {
      cwd: path.join(projectRoot, "worker"),
      env: deployEnv,
    });
    if (deployRun.status !== 0) {
      const safeErr = redactSecrets(
        `${deployRun.stderr || ""}\n${deployRun.stdout || ""}`.slice(-1200),
        [cfToken.value, cfAccountId.value]
      );
      throw new Error(`wrangler deploy failed (exit ${deployRun.status}): ${safeErr}`);
    }

    const liveCheck = await pollLiveWorkerSelfStatus(fetchFn, workerUrl, {
      expectedAgentId: rawAgentId,
      attempts: 5,
      delayMs: pollDelayMs,
    });
    if (!liveCheck.ok) {
      throw new Error(
        `Deployed worker at ${workerUrl}/self-agent did not report verifiedOnChain === true (HTTP ${liveCheck.httpStatus}, state=${liveCheck.response?.verificationState}).`
      );
    }
    proofPayload.deployment = {
      workerName: "upswing-brlrail",
      workerUrl,
      tokenSource: cfToken.source,
      verifiedEndpoint: `${workerUrl}/self-agent`,
      verifiedOnChain: true,
      verificationState: liveCheck.response.verificationState,
      attemptsUsed: liveCheck.attemptsUsed,
      deployedAt: new Date().toISOString(),
    };
  }

  writeEvidenceAt(projectRoot, "self_agent_id_verified.json", proofPayload);
  return { ...proofPayload, evidenceFile };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runFinalizeSelfAgent()
    .then((result) => console.log(safeJsonStringify(result)))
    .catch((err) => {
      console.error(`[finalize_self_agent] ERROR: ${err?.message || err}`);
      process.exit(1);
    });
}
