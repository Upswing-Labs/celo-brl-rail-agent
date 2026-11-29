/**
 * Verified Celo Mainnet (chainId 42220) configuration & zero-leak key loader
 * for Upswing BRL-Rail Agent (Upswing Labs).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, "..", "..");
export const EVIDENCE_DIR = path.join(PROJECT_ROOT, "evidence");
export const DEFAULT_SURVIVOR_ENV_PATH = path.resolve(PROJECT_ROOT, "..", "..", "secrets", "survivor.env");

export const CELO_CHAIN_ID = 42220;
export const CELO_RPC_URL = process.env.CELO_RPC_URL || "https://celo-rpc.publicnode.com";
export const WORKER_URL = (process.env.UPSWING_WORKER_URL || "https://upswing-brlrail.upswing-labs.workers.dev").replace(/\/+$/, "");
export const AGENT_URI = `${WORKER_URL}/agent.json`;
export const AGENT_WALLET_ADDRESS = process.env.CELO_AGENT_ADDRESS || "0x4d9E88F9bA578d546cdb620219f8F519fF11B1c0";
export const ATTRIBUTION_TAG = process.env.CELO_ATTRIBUTION_TAG || "celo_3eb0fab28eb0";
export const APP_CODE = "upswing_brlrail";
export const ATTRIBUTION_CODES = Object.freeze([APP_CODE, ATTRIBUTION_TAG]);
export const TEXTILE_API_BASE = (process.env.TEXTILE_API_BASE || "https://api.textilecredit.com").replace(/\/+$/, "");
export const USEBUY_GATEWAY = (process.env.USEBUY_GATEWAY || "https://gateway.usebuy.ai").replace(/\/+$/, "");
export const SELF_AGENT_API_BASE = (process.env.SELF_AGENT_API_BASE || "https://agent-api.self.xyz").replace(/\/+$/, "");
export const AGENT_VAULT_API_URL = (process.env.SELF_AGENT_PAY_API_URL || "https://api.agentvault.io").replace(/\/+$/, "");
export const AGENT_VAULT_MCP_URL = process.env.AGENT_VAULT_MCP_URL || "https://mcp.agentvault.io/mcp";
export const AGENT_VAULT_PROXY_URL = process.env.SELF_AGENT_PAY_PROXY_URL || "wss://proxy.agentvault.io/v1";

export const CONTRACTS = Object.freeze({
  USDT: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  WBRL: "0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0",
  USDC: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C",
  USAT: "0xD2ab3C9A02DBBAB236BfEC45D1d755DF4267F771",
  CELO: "0x471EcE3750Da237f93B8E339c536989b8978a438",
  ERC8004_IDENTITY: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
  ERC8004_REPUTATION: "0x8004BAa17C55a88189AE136b182e5fdA19dE9b63",
  SELF_AGENT_REGISTRY: "0xaC3DF9ABf80d0F5c020C06B04Cced27763355944",
  SELF_HUMAN_PROOF_PROVIDER: "0x4b036aFD959B457A208F676cf44Ea3ef73Ea3E3d",
  SELF_REPUTATION_REGISTRY: "0x69Da18CF4Ac27121FD99cEB06e38c3DC78F363f4",
  SELF_VALIDATION_REGISTRY: "0x71a025e0e338EAbcB45154F8b8CA50b41e7A0577",
  CELO_AGENT_VISA: "0xCa97f7586CF9De62B8ca516d7Ee25f6AEae5e109",
  TEXTILE_LIMIT_ORDER_REACTOR: "0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3",
  TEXTILE_VAULT_ORDER_EXECUTOR: "0x01b006d5c687bde182aa36F542f1f014144742e2",
  TEXTILE_FEE_CONTROLLER: "0x356f4FBe18893997D2F893AE8860eD6060b4521d",
  PERMIT2: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
  ALTANA_KEYSTORE: "0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c",
  ALTANA_KEYSTORE_CONTROLLER: "0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6",
  ALTANA_ORCHESTRATOR: "0xaf140d0416a994aebb3fa6212b16ce6700f09751",
});

export const ALLOWLISTED_TEXTILE_REACTORS = new Set([
  CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR.toLowerCase(),
  CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR.toLowerCase(),
]);

export const ALLOWLISTED_TEXTILE_SPENDERS = new Set([
  CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR.toLowerCase(),
  CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR.toLowerCase(),
  CONTRACTS.PERMIT2.toLowerCase(),
]);

export const BLOCKED_FEE_ADAPTERS = new Set([
  "0x0e2a3e05bc9a16f5292a6170456a710cb89c6f72",
  "0x2f25deb3848c207fc8e0c34035b3ba7fc157602b",
  "0x0357ee22278c922e1d36cfe6b899269b161880c4",
]);

/**
 * Loads a 32-byte EVM private key from CELO_AGENT_KEY_FILE or CELO_AGENT_PRIVATE_KEY.
 * Never logs or returns key material in error messages.
 */
export function loadAgentPrivateKey({ required = false } = {}) {
  const keyFile = (process.env.CELO_AGENT_KEY_FILE || "").trim();
  const envKey = (process.env.CELO_AGENT_PRIVATE_KEY || "").trim();

  let raw = "";
  let source = "none";

  if (keyFile) {
    if (!fs.existsSync(keyFile)) {
      if (required) {
        throw new Error(`CELO_AGENT_KEY_FILE does not exist at configured path.`);
      }
      return { privateKey: null, source: "missing_file" };
    }
    const content = fs.readFileSync(keyFile, "utf8").trim();
    if (content.startsWith("{")) {
      const parsed = JSON.parse(content);
      raw = String(parsed.privateKey || parsed.private_key || parsed.key || "").trim();
    } else {
      raw = content;
    }
    source = "CELO_AGENT_KEY_FILE";
  } else if (envKey) {
    raw = envKey;
    source = "CELO_AGENT_PRIVATE_KEY";
  } else {
    if (required) {
      throw new Error(
        "Live execution requires CELO_AGENT_KEY_FILE (path to keystore JSON) or CELO_AGENT_PRIVATE_KEY in environment."
      );
    }
    return { privateKey: null, source: "none" };
  }

  const normalized = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new Error(`Invalid 32-byte private key format from ${source}.`);
  }
  return { privateKey: normalized, source };
}

export function safeJsonStringify(payload) {
  return JSON.stringify(
    payload,
    (_k, v) => (typeof v === "bigint" ? v.toString() : v),
    2
  );
}

export function writeEvidence(filename, payload) {
  const outPath = path.join(EVIDENCE_DIR, filename);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const serialized = safeJsonStringify(payload);
  fs.writeFileSync(outPath, `${serialized}\n`, "utf8");
  return outPath;
}

export function parseCliArgs(argv = process.argv.slice(2)) {
  const flags = new Set();
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq !== -1) {
        options[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const next = argv[i + 1];
        if (next && !next.startsWith("--")) {
          options[arg.slice(2)] = next;
          i += 1;
        } else {
          flags.add(arg.slice(2));
        }
      }
    }
  }
  return { flags, options, isLive: flags.has("live") };
}

/**
 * Parses a .env file into a plain key->value map without mutating process.env
 * or logging secret values.
 */
export function loadEnvMapFromFile(envFilePath = DEFAULT_SURVIVOR_ENV_PATH) {
  const result = {};
  if (!envFilePath || !fs.existsSync(envFilePath)) {
    return result;
  }
  const content = fs.readFileSync(envFilePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const stripped = line.startsWith("export ") ? line.slice(7).trim() : line;
    const eqIdx = stripped.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = stripped.slice(0, eqIdx).trim();
    let val = stripped.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key) result[key] = val;
  }
  return result;
}

/**
 * Looks up the first non-empty secret across one or more candidate variable names,
 * preferring process.env first and falling back to ../../../secrets/survivor.env.
 * Never logs or echoes secret material.
 */
export function getSecretFromEnvOrFile(
  candidateNames,
  { envFile = DEFAULT_SURVIVOR_ENV_PATH, env = process.env } = {}
) {
  const names = Array.isArray(candidateNames) ? candidateNames : [candidateNames];
  for (const name of names) {
    if (!name) continue;
    const v = String(env?.[name] || "").trim();
    if (v) {
      return { value: v, source: "process.env", matchedName: name };
    }
  }
  const fileMap = loadEnvMapFromFile(envFile);
  for (const name of names) {
    if (!name) continue;
    const v = String(fileMap[name] || "").trim();
    if (v) {
      return { value: v, source: "survivor.env", matchedName: name };
    }
  }
  return { value: "", source: null, matchedName: null };
}

/**
 * Redacts any non-empty secret strings from diagnostic text before displaying/storing.
 */
export function redactSecrets(text, secretValues = []) {
  let out = String(text ?? "");
  for (const secret of secretValues) {
    const s = String(secret || "").trim();
    if (s.length >= 6) {
      out = out.split(s).join("[REDACTED]");
    }
  }
  return out;
}
