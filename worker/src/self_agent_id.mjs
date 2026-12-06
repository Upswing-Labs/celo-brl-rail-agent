/**
 * Self Agent ID — Track 3 On-Chain Celo Mainnet Verifier, HTTP Request Middleware & Per-Human Nullifier Quota
 *
 * Implements the exact `@selfxyz/agent-sdk` verification protocol against live Celo Mainnet (chainId 42220):
 * - Registry:               0xaC3DF9ABf80d0F5c020C06B04Cced27763355944 (SelfAgentRegistry)
 * - SelfHumanProofProvider: 0x4b036aFD959B457A208F676cf44Ea3ef73Ea3E3d
 * - SelfReputationRegistry: 0x69Da18CF4Ac27121FD99cEB06e38c3DC78F363f4
 * - SelfValidationRegistry: 0x71a025e0e338EAbcB45154F8b8CA50b41e7A0577
 * - CeloAgentVisa:          0xCa97f7586CF9De62B8ca516d7Ee25f6AEae5e109
 * - Official Judge API:     https://agent-api.self.xyz/api/agent/info/42220/<agentId>
 *
 * Identity changes product behavior in Upswing BRL-Rail:
 * 1. /v1/x402/verified-fx-quote strictly REJECTS unverified agents (HTTP 403) before payment/quote.
 * 2. Verified Self Agent ID callers unlock 60% x402 fee discount ($0.002 USDt / 0.012 wBRL vs $0.005 / 0.03 wBRL)
 *    and institutional corridor depth + upgraded Altana Spend Guard tier.
 * 3. Subsidized quotes are rate-limited per human ZK nullifier (getHumanNullifier(agentId)) so two agents
 *    backed by the same person share ONE daily quota (Sybil-resistant per-person rate limiting!).
 */

import {
  addressToAgentKey,
  computeSelfSigningMessage,
  deriveEd25519Address,
  encodeBytes32,
  encodeUint256,
  functionSelector,
  toChecksumAddress,
  verifyEd25519Message,
  verifyPersonalMessage,
} from "./self_crypto.mjs";

export const SELF_CONTRACTS = Object.freeze({
  REGISTRY: "0xaC3DF9ABf80d0F5c020C06B04Cced27763355944",
  HUMAN_PROOF_PROVIDER: "0x4b036aFD959B457A208F676cf44Ea3ef73Ea3E3d",
  REPUTATION_REGISTRY: "0x69Da18CF4Ac27121FD99cEB06e38c3DC78F363f4",
  VALIDATION_REGISTRY: "0x71a025e0e338EAbcB45154F8b8CA50b41e7A0577",
  CELO_AGENT_VISA: "0xCa97f7586CF9De62B8ca516d7Ee25f6AEae5e109",
  SEPOLIA_REGISTRY: "0x043DaCac8b0771DD5b444bCC88f2f8BBDBEdd379",
});

export const SELF_API_BASE = "https://agent-api.self.xyz";
export const DEFAULT_CELO_RPC = "https://celo-rpc.publicnode.com";
export const DEFAULT_SELF_MAX_AGE_MS = 5 * 60 * 1000;
export const DEFAULT_SELF_CACHE_TTL_MS = 60_000;
export const DEFAULT_HUMAN_DAILY_QUOTA = 3;

export const SELF_HEADERS = Object.freeze({
  ADDRESS: "x-self-agent-address",
  SIGNATURE: "x-self-agent-signature",
  TIMESTAMP: "x-self-agent-timestamp",
  KEYTYPE: "x-self-agent-keytype",
  KEY: "x-self-agent-key",
});

// Exact 4-byte selectors for SelfAgentRegistry (verified against Celo Mainnet 0xaC3D...5944)
export const SELF_SELECTORS = Object.freeze({
  isVerifiedAgent: functionSelector("isVerifiedAgent(bytes32)"),
  getAgentId: functionSelector("getAgentId(bytes32)"),
  hasHumanProof: functionSelector("hasHumanProof(uint256)"),
  isProofFresh: functionSelector("isProofFresh(uint256)"),
  getHumanNullifier: functionSelector("getHumanNullifier(uint256)"),
  getAgentCountForHuman: functionSelector("getAgentCountForHuman(uint256)"),
  getProofProvider: functionSelector("getProofProvider(uint256)"),
  selfProofProvider: functionSelector("selfProofProvider()"),
  proofExpiresAt: functionSelector("proofExpiresAt(uint256)"),
  agentRegisteredAt: functionSelector("agentRegisteredAt(uint256)"),
  ownerOf: functionSelector("ownerOf(uint256)"),
});

function decodeUint256Result(hex) {
  if (!hex || hex === "0x") return 0n;
  return BigInt(hex);
}

function decodeBoolResult(hex) {
  return decodeUint256Result(hex) !== 0n;
}

function decodeAddressResult(hex) {
  if (!hex || hex === "0x" || hex.length < 42) {
    return "0x0000000000000000000000000000000000000000";
  }
  const raw = `0x${hex.slice(-40)}`;
  if (/^0x0{40}$/i.test(raw)) return "0x0000000000000000000000000000000000000000";
  return toChecksumAddress(raw);
}

function utcDayKey(nowMs) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function createSelfAgentService({ fetchFn, nowFn = () => Date.now(), cacheTtlMs = DEFAULT_SELF_CACHE_TTL_MS } = {}) {
  const onChainCache = new Map();
  const replayCache = new Map();
  const humanQuotaBuckets = new Map(); // key: `${nullifier}:${YYYY-MM-DD}` -> { count, agentIds: Set }
  let selfProviderCache = null;

  async function ethCall(rpcUrl, to, data) {
    const res = await fetchFn(rpcUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "Upswing-BRL-Rail/1.0",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_call",
        params: [{ to, data }, "latest"],
      }),
    });
    if (!res.ok) {
      throw new Error(`Celo RPC HTTP ${res.status}`);
    }
    const payload = await res.json();
    if (payload.error) {
      throw new Error(`Celo RPC error: ${payload.error.message || JSON.stringify(payload.error)}`);
    }
    return payload.result || "0x";
  }

  async function getSelfProofProviderAddress(rpcUrl, registryAddress) {
    const now = nowFn();
    if (selfProviderCache && now < selfProviderCache.expiresAt) {
      return selfProviderCache.address;
    }
    const raw = await ethCall(rpcUrl, registryAddress, SELF_SELECTORS.selfProofProvider);
    const addr = decodeAddressResult(raw);
    selfProviderCache = { address: addr, expiresAt: now + 3_600_000 };
    return addr;
  }

  /**
   * Reads live Proof-of-Human status directly from Celo Mainnet SelfAgentRegistry (0xaC3DF9AB...5944).
   */
  async function readOnChainStatus(agentKey, { rpcUrl = DEFAULT_CELO_RPC, registryAddress = SELF_CONTRACTS.REGISTRY, bypassCache = false } = {}) {
    const normalizedKey = `0x${encodeBytes32(agentKey)}`;
    const cacheKey = `${registryAddress.toLowerCase()}:${normalizedKey}`;
    const now = nowFn();

    if (!bypassCache) {
      const cached = onChainCache.get(cacheKey);
      if (cached && now < cached.expiresAt) {
        return cached.value;
      }
    }

    const encodedKey = encodeBytes32(normalizedKey);
    const [verifiedHex, agentIdHex, expectedProvider] = await Promise.all([
      ethCall(rpcUrl, registryAddress, SELF_SELECTORS.isVerifiedAgent + encodedKey),
      ethCall(rpcUrl, registryAddress, SELF_SELECTORS.getAgentId + encodedKey),
      getSelfProofProviderAddress(rpcUrl, registryAddress),
    ]);

    const isVerified = decodeBoolResult(verifiedHex);
    const agentId = decodeUint256Result(agentIdHex);

    let hasHumanProof = false;
    let isProofFresh = false;
    let nullifier = 0n;
    let agentCount = 0n;
    let proofProvider = "0x0000000000000000000000000000000000000000";
    let proofExpiresAtSec = 0n;

    if (agentId > 0n) {
      const encodedId = encodeUint256(agentId);
      const [hasProofHex, freshHex, nullifierHex, providerHex, expiresHex] = await Promise.all([
        ethCall(rpcUrl, registryAddress, SELF_SELECTORS.hasHumanProof + encodedId),
        ethCall(rpcUrl, registryAddress, SELF_SELECTORS.isProofFresh + encodedId),
        ethCall(rpcUrl, registryAddress, SELF_SELECTORS.getHumanNullifier + encodedId),
        ethCall(rpcUrl, registryAddress, SELF_SELECTORS.getProofProvider + encodedId),
        ethCall(rpcUrl, registryAddress, SELF_SELECTORS.proofExpiresAt + encodedId),
      ]);
      hasHumanProof = decodeBoolResult(hasProofHex);
      isProofFresh = decodeBoolResult(freshHex);
      nullifier = decodeUint256Result(nullifierHex);
      proofProvider = decodeAddressResult(providerHex);
      proofExpiresAtSec = decodeUint256Result(expiresHex);

      if (nullifier > 0n) {
        const countHex = await ethCall(
          rpcUrl,
          registryAddress,
          SELF_SELECTORS.getAgentCountForHuman + encodeUint256(nullifier)
        );
        agentCount = decodeUint256Result(countHex);
      }
    }

    const providerMatchesSelf =
      proofProvider.toLowerCase() === expectedProvider.toLowerCase() &&
      expectedProvider !== "0x0000000000000000000000000000000000000000";

    const value = {
      agentKey: normalizedKey,
      registryAddress,
      isVerified,
      agentId: agentId.toString(),
      hasHumanProof,
      isProofFresh,
      nullifier: nullifier.toString(),
      agentCountForHuman: agentCount.toString(),
      proofProvider,
      expectedSelfProvider: expectedProvider,
      providerMatchesSelf,
      proofExpiresAtUnix: proofExpiresAtSec > 0n ? Number(proofExpiresAtSec) : null,
      proofExpiresAt: proofExpiresAtSec > 0n ? new Date(Number(proofExpiresAtSec) * 1000).toISOString() : null,
      judgeVerifyUrl:
        agentId > 0n ? `${SELF_API_BASE}/api/agent/info/42220/${agentId.toString()}` : null,
    };

    onChainCache.set(cacheKey, { value, expiresAt: now + cacheTtlMs });
    return value;
  }

  /**
   * Reads live Proof-of-Human status directly by minted `agentId` from Celo Mainnet SelfAgentRegistry.
   * Supports linked / wallet-free registrations where the agent's signing key differs from the human NFT owner.
   */
  async function readOnChainStatusByAgentId(
    agentIdInput,
    { rpcUrl = DEFAULT_CELO_RPC, registryAddress = SELF_CONTRACTS.REGISTRY, agentKey = null } = {}
  ) {
    const idStr = String(agentIdInput || "0").trim();
    if (!/^[1-9][0-9]*$/.test(idStr)) {
      throw new Error(`Invalid Self Agent ID "${idStr}". Expected positive integer.`);
    }
    const agentId = BigInt(idStr);
    const encodedId = encodeUint256(agentId);

    const [hasProofHex, freshHex, nullifierHex, providerHex, expiresHex, expectedProvider] = await Promise.all([
      ethCall(rpcUrl, registryAddress, SELF_SELECTORS.hasHumanProof + encodedId),
      ethCall(rpcUrl, registryAddress, SELF_SELECTORS.isProofFresh + encodedId),
      ethCall(rpcUrl, registryAddress, SELF_SELECTORS.getHumanNullifier + encodedId),
      ethCall(rpcUrl, registryAddress, SELF_SELECTORS.getProofProvider + encodedId),
      ethCall(rpcUrl, registryAddress, SELF_SELECTORS.proofExpiresAt + encodedId),
      getSelfProofProviderAddress(rpcUrl, registryAddress),
    ]);

    let owner = "0x0000000000000000000000000000000000000000";
    try {
      const ownerHex = await ethCall(rpcUrl, registryAddress, SELF_SELECTORS.ownerOf + encodedId);
      owner = decodeAddressResult(ownerHex);
    } catch {
      owner = "0x0000000000000000000000000000000000000000";
    }

    const hasHumanProof = decodeBoolResult(hasProofHex);
    const isProofFresh = decodeBoolResult(freshHex);
    const nullifier = decodeUint256Result(nullifierHex);
    const proofProvider = decodeAddressResult(providerHex);
    const proofExpiresAtSec = decodeUint256Result(expiresHex);

    let agentCount = 0n;
    if (nullifier > 0n) {
      const countHex = await ethCall(
        rpcUrl,
        registryAddress,
        SELF_SELECTORS.getAgentCountForHuman + encodeUint256(nullifier)
      );
      agentCount = decodeUint256Result(countHex);
    }

    let normalizedKey = null;
    let keyVerified = null;
    let keyAgentId = null;
    if (agentKey) {
      normalizedKey = `0x${encodeBytes32(agentKey)}`;
      const encodedKey = encodeBytes32(normalizedKey);
      const [verifiedHex, keyIdHex] = await Promise.all([
        ethCall(rpcUrl, registryAddress, SELF_SELECTORS.isVerifiedAgent + encodedKey),
        ethCall(rpcUrl, registryAddress, SELF_SELECTORS.getAgentId + encodedKey),
      ]);
      keyVerified = decodeBoolResult(verifiedHex);
      keyAgentId = decodeUint256Result(keyIdHex).toString();
    }

    const providerMatchesSelf =
      proofProvider.toLowerCase() === expectedProvider.toLowerCase() &&
      expectedProvider !== "0x0000000000000000000000000000000000000000";

    const isVerified =
      keyVerified !== null
        ? Boolean(keyVerified && keyAgentId === idStr && hasHumanProof && isProofFresh)
        : Boolean(hasHumanProof && isProofFresh);

    return {
      agentKey: normalizedKey,
      registryAddress,
      owner,
      isVerified,
      agentId: idStr,
      keyMatchesAgentId: keyAgentId !== null ? keyAgentId === idStr : null,
      hasHumanProof,
      isProofFresh,
      nullifier: nullifier.toString(),
      agentCountForHuman: agentCount.toString(),
      proofProvider,
      expectedSelfProvider: expectedProvider,
      providerMatchesSelf,
      proofExpiresAtUnix: proofExpiresAtSec > 0n ? Number(proofExpiresAtSec) : null,
      proofExpiresAt: proofExpiresAtSec > 0n ? new Date(Number(proofExpiresAtSec) * 1000).toISOString() : null,
      judgeVerifyUrl: `${SELF_API_BASE}/api/agent/info/42220/${idStr}`,
    };
  }

  /**
   * Queries official Self Agent API (`GET https://agent-api.self.xyz/api/agent/info/42220/<agentId>`).
   */
  async function fetchSelfApiAgentInfo(agentId, { chainId = 42220, apiBase = SELF_API_BASE } = {}) {
    const idStr = String(agentId || "0").trim();
    if (!/^[1-9][0-9]*$/.test(idStr)) return null;
    try {
      const res = await fetchFn(`${apiBase}/api/agent/info/${chainId}/${idStr}`, {
        headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail/1.0" },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  function pruneReplayCache(now) {
    if (replayCache.size < 2048) return;
    for (const [k, exp] of replayCache.entries()) {
      if (now >= exp) replayCache.delete(k);
    }
  }

  /**
   * Verifies incoming HTTP request signed with `@selfxyz/agent-sdk` (`x-self-agent-*` headers).
   * Identity is cryptographically recovered from the signature — never trusted from spoofing headers!
   */
  async function verifySignedRequest({
    request,
    rawBody = "",
    rpcUrl = DEFAULT_CELO_RPC,
    registryAddress = SELF_CONTRACTS.REGISTRY,
    maxAgeMs = DEFAULT_SELF_MAX_AGE_MS,
    sybilLimit = 0,
    requireSelfProvider = true,
    enableReplayProtection = true,
  }) {
    const signature = request.headers.get(SELF_HEADERS.SIGNATURE);
    const timestamp = request.headers.get(SELF_HEADERS.TIMESTAMP);
    const claimedAddress = request.headers.get(SELF_HEADERS.ADDRESS);
    const keytype = (request.headers.get(SELF_HEADERS.KEYTYPE) || "").toLowerCase();
    const suppliedKey = request.headers.get(SELF_HEADERS.KEY);

    if (!signature || !timestamp) {
      return {
        present: Boolean(signature || timestamp || claimedAddress),
        valid: false,
        code: "self_agent_headers_missing",
        error:
          "Missing x-self-agent-signature or x-self-agent-timestamp headers. Sign requests with @selfxyz/agent-sdk (SelfAgent).",
      };
    }

    const now = nowFn();
    const ts = Number.parseInt(timestamp, 10);
    if (!Number.isFinite(ts) || Math.abs(now - ts) > maxAgeMs) {
      return {
        present: true,
        valid: false,
        code: "self_agent_timestamp_expired",
        error: "Timestamp expired or outside 5-minute validity window",
      };
    }

    const message = computeSelfSigningMessage(timestamp, request.method, request.url, rawBody);

    let agentAddress;
    let agentKey;
    if (keytype === "ed25519") {
      if (!suppliedKey) {
        return {
          present: true,
          valid: false,
          code: "self_agent_missing_ed25519_key",
          error: "Missing x-self-agent-key header for Ed25519 verification",
        };
      }
      const ok = await verifyEd25519Message(message, signature, suppliedKey);
      if (!ok) {
        return {
          present: true,
          valid: false,
          code: "self_agent_invalid_signature",
          error: "Invalid Ed25519 signature",
        };
      }
      agentKey = `0x${encodeBytes32(suppliedKey)}`;
      agentAddress = deriveEd25519Address(suppliedKey);
    } else {
      try {
        agentAddress = verifyPersonalMessage(message, signature);
      } catch {
        return {
          present: true,
          valid: false,
          code: "self_agent_invalid_signature",
          error: "Invalid secp256k1 signature (verify exact raw body bytes were signed)",
        };
      }
      agentKey = addressToAgentKey(agentAddress);
    }

    if (enableReplayProtection) {
      pruneReplayCache(now);
      const replayKey = `${signature}:${message}`;
      const existingExp = replayCache.get(replayKey);
      if (existingExp && now < existingExp) {
        return {
          present: true,
          valid: false,
          code: "self_agent_signature_replayed",
          agentAddress,
          agentKey,
          error: "Signature already used (replay rejected)",
        };
      }
      replayCache.set(replayKey, ts + maxAgeMs);
    }

    let onChain;
    try {
      onChain = await readOnChainStatus(agentKey, { rpcUrl, registryAddress });
    } catch (err) {
      return {
        present: true,
        valid: false,
        code: "self_registry_rpc_error",
        agentAddress,
        agentKey,
        error: `Unable to query Celo Mainnet SelfAgentRegistry: ${String(err?.message || err)}`,
      };
    }

    if (!onChain.isVerified || onChain.agentId === "0") {
      return {
        present: true,
        valid: false,
        code: "self_agent_not_verified_onchain",
        agentAddress,
        agentKey,
        onChain,
        error: "Agent is not verified on Celo Mainnet SelfAgentRegistry (0xaC3DF9ABf80d0F5c020C06B04Cced27763355944)",
      };
    }

    if (!onChain.isProofFresh) {
      return {
        present: true,
        valid: false,
        code: "self_agent_proof_expired",
        agentAddress,
        agentKey,
        onChain,
        error: "Agent's human proof has expired on-chain",
      };
    }

    if (requireSelfProvider && !onChain.providerMatchesSelf) {
      return {
        present: true,
        valid: false,
        code: "self_agent_provider_mismatch",
        agentAddress,
        agentKey,
        onChain,
        error: "Agent proof provider does not match SelfHumanProofProvider",
      };
    }

    const countBig = BigInt(onChain.agentCountForHuman || "0");
    if (sybilLimit > 0 && countBig > BigInt(sybilLimit)) {
      return {
        present: true,
        valid: false,
        code: "self_agent_sybil_limit_exceeded",
        agentAddress,
        agentKey,
        onChain,
        error: `Human has ${onChain.agentCountForHuman} registered agents (max allowed: ${sybilLimit})`,
      };
    }

    return {
      present: true,
      valid: true,
      code: "verified",
      agentAddress,
      agentKey,
      agentId: onChain.agentId,
      nullifier: onChain.nullifier,
      agentCountForHuman: onChain.agentCountForHuman,
      proofExpiresAt: onChain.proofExpiresAt,
      proofProvider: onChain.proofProvider,
      judgeVerifyUrl: onChain.judgeVerifyUrl,
      onChain,
    };
  }

  /**
   * Enforces per-human daily subsidized quota keyed by ZK nullifier (NOT agent address).
   * Fail-closed on missing/zero nullifiers ("0", "", or 0x00..00).
   * Scope note ($0 Cloudflare Workers Free Tier): stored in an in-isolate Map (resets across
   * isolate recycles/PoPs); production multi-PoP deployments bind Cloudflare KV or a Durable Object.
   */
  function checkAndConsumeHumanQuota({ nullifier, agentId, agentAddress, dailyLimit = DEFAULT_HUMAN_DAILY_QUOTA, consume = true }) {
    const nullStr = String(nullifier ?? "").trim();
    const isZeroNullifier = !nullStr || nullStr === "0" || /^0x0+$/i.test(nullStr);
    const dayUtc = utcDayKey(nowFn());
    if (isZeroNullifier) {
      return {
        allowed: false,
        code: "self_agent_nullifier_missing",
        scope: "per_isolate_in_memory",
        sharedAcrossHumanAgents: false,
        dailyLimit,
        used: 0,
        remaining: 0,
        dayUtc,
        nullifier: nullStr || "0",
        agentsSeenToday: [],
      };
    }
    const bucketKey = `${nullStr}:${dayUtc}`;
    let bucket = humanQuotaBuckets.get(bucketKey);
    if (!bucket) {
      bucket = { count: 0, agents: new Set() };
      humanQuotaBuckets.set(bucketKey, bucket);
    }

    if (bucket.count >= dailyLimit) {
      return {
        allowed: false,
        code: "human_nullifier_quota_exceeded",
        scope: "per_isolate_in_memory",
        sharedAcrossHumanAgents: true,
        dailyLimit,
        used: bucket.count,
        remaining: 0,
        dayUtc,
        nullifier: nullStr,
        agentsSeenToday: Array.from(bucket.agents),
      };
    }

    if (consume) {
      bucket.count += 1;
      bucket.agents.add(`${agentId}:${agentAddress}`);
    }

    return {
      allowed: true,
      code: "ok",
      scope: "per_isolate_in_memory",
      sharedAcrossHumanAgents: true,
      dailyLimit,
      used: bucket.count,
      remaining: Math.max(0, dailyLimit - bucket.count),
      dayUtc,
      nullifier: nullStr,
      agentsSeenToday: Array.from(bucket.agents),
    };
  }

  return {
    readOnChainStatus,
    readOnChainStatusByAgentId,
    fetchSelfApiAgentInfo,
    verifySignedRequest,
    checkAndConsumeHumanQuota,
  };
}
