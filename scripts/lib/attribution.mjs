/**
 * ERC-8021 Schema 0 Attribution Tagging & Verification Library
 * Official Loops House Tag: `celo_3eb0fab28eb0`
 *
 * Uses `@celo/attribution-tags` when installed and provides a byte-for-byte
 * identical pure-ESM ERC-8021 Schema 0 encoder/decoder fallback so unit tests
 * and dry-runs work cleanly in any Node 22 environment.
 *
 * Wire layout (Schema 0):
 *   [ORIGINAL_CALLDATA] || [ASCII_CODES_COMMA_SEPARATED] || [1-byte LEN] || [0x00] || [16-byte 0x8021...8021]
 */
import { ATTRIBUTION_CODES, ATTRIBUTION_TAG } from "./config.mjs";

export const ERC_8021_MARKER = "0x80218021802180218021802180218021";
export const ERC_8021_MARKER_HEX = "80218021802180218021802180218021";
const CODE_PATTERN = /^[a-z0-9_]{1,32}$/;

let cachedCeloAttrMod = undefined;

async function loadCeloAttributionModule() {
  if (cachedCeloAttrMod !== undefined) {
    return cachedCeloAttrMod;
  }
  try {
    cachedCeloAttrMod = await import("@celo/attribution-tags");
  } catch {
    cachedCeloAttrMod = null;
  }
  return cachedCeloAttrMod;
}

export function normalizeCodes(codes = ATTRIBUTION_CODES) {
  const list = Array.isArray(codes) ? codes : [codes];
  const deduped = [];
  for (const raw of list) {
    const c = String(raw || "").trim();
    if (!CODE_PATTERN.test(c)) {
      throw new Error(`Invalid ERC-8021 code "${c}": must match /^[a-z0-9_]{1,32}$/`);
    }
    if (!deduped.includes(c)) {
      deduped.push(c);
    }
  }
  if (deduped.length === 0) {
    throw new Error("At least one ERC-8021 attribution code is required.");
  }
  return deduped;
}

/**
 * Pure ERC-8021 Schema 0 suffix encoder — byte-for-byte identical to `@celo/attribution-tags` `toDataSuffix`.
 */
export function encodeAttributionSuffix(codes = ATTRIBUTION_CODES) {
  const normalized = normalizeCodes(codes);
  const ascii = normalized.join(",");
  const bytes = new TextEncoder().encode(ascii);
  if (bytes.length > 255) {
    throw new Error(`ERC-8021 codes byte length (${bytes.length}) exceeds 255.`);
  }
  const codesHex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const lenHex = bytes.length.toString(16).padStart(2, "0");
  return `0x${codesHex}${lenHex}00${ERC_8021_MARKER_HEX}`;
}

/**
 * Pure ERC-8021 Schema 0 suffix decoder — compatible with `@celo/attribution-tags` `fromDataSuffix`.
 */
export function decodeAttributionSuffix(calldataOrSuffix) {
  if (typeof calldataOrSuffix !== "string" || !/^0x[0-9a-fA-F]*$/.test(calldataOrSuffix)) {
    return null;
  }
  const hex = calldataOrSuffix.slice(2).toLowerCase();
  // Minimum suffix = 16 bytes marker (32 hex) + 1 byte schema (2 hex) + 1 byte len (2 hex) = 36 hex chars
  if (hex.length < 36 || !hex.endsWith(ERC_8021_MARKER_HEX)) {
    return null;
  }
  const schemaHex = hex.slice(hex.length - 34, hex.length - 32);
  const schemaId = Number.parseInt(schemaHex, 16);
  if (schemaId !== 0) {
    return { schemaId, codes: [] };
  }
  const lenHex = hex.slice(hex.length - 36, hex.length - 34);
  const codesByteLen = Number.parseInt(lenHex, 16);
  const codesHexLen = codesByteLen * 2;
  const start = hex.length - 36 - codesHexLen;
  if (start < 0 || codesByteLen === 0) {
    return null;
  }
  const codesHex = hex.slice(start, hex.length - 36);
  const bytes = new Uint8Array(codesByteLen);
  for (let i = 0; i < codesByteLen; i += 1) {
    bytes[i] = Number.parseInt(codesHex.slice(i * 2, i * 2 + 2), 16);
  }
  const decoded = new TextDecoder().decode(bytes);
  const codes = decoded.split(",").filter(Boolean);
  if (!codes.every((c) => CODE_PATTERN.test(c))) {
    return null;
  }
  return {
    schemaId: 0,
    codes,
    originalCalldata: `0x${hex.slice(0, start)}`,
    suffix: `0x${hex.slice(start)}`,
  };
}

/**
 * Appends ERC-8021 attribution suffix cleanly without double-tagging.
 * If calldata already ends with a Schema 0 suffix, merges codes into ONE clean suffix.
 */
export async function appendAttributionTag(calldata = "0x", codes = ATTRIBUTION_CODES) {
  if (typeof calldata !== "string" || !calldata.startsWith("0x")) {
    throw new Error("calldata must be a 0x-prefixed hex string.");
  }
  const mod = await loadCeloAttributionModule();
  const targetCodes = normalizeCodes(codes);

  const existing = decodeAttributionSuffix(calldata);
  const baseCalldata = existing?.schemaId === 0 ? existing.originalCalldata : calldata;
  const mergedCodes = existing?.schemaId === 0
    ? normalizeCodes([...existing.codes, ...targetCodes])
    : targetCodes;

  const suffix = mod?.toDataSuffix ? mod.toDataSuffix(mergedCodes) : encodeAttributionSuffix(mergedCodes);
  const tagged = `${baseCalldata}${suffix.slice(2)}`;

  // Sanity round-trip check before returning
  const parsed = mod?.fromDataSuffix ? mod.fromDataSuffix(tagged) : decodeAttributionSuffix(tagged);
  if (!parsed || !parsed.codes.includes(ATTRIBUTION_TAG)) {
    throw new Error(`ERC-8021 round-trip verification failed: expected ${ATTRIBUTION_TAG} in decoded suffix.`);
  }
  return {
    taggedData: tagged,
    suffix,
    codes: parsed.codes,
    schemaId: parsed.schemaId,
    usedOfficialPackage: Boolean(mod?.toDataSuffix),
  };
}

/**
 * Verifies a mined Celo Mainnet transaction hash using `@celo/attribution-tags` `verifyTx`
 * (supports direct EOA txs AND Altana EIP-7702 Orchestrator intents).
 */
export async function verifyTransactionAttribution({ publicClient, hash, expectedTag = ATTRIBUTION_TAG }) {
  const mod = await loadCeloAttributionModule();
  let tx = null;
  if (typeof publicClient?.getTransaction === "function") {
    try {
      tx = await publicClient.getTransaction({ hash });
    } catch {
      tx = null;
    }
  }
  const rawDecoded = tx?.input ? decodeAttributionSuffix(tx.input) : null;
  const nestedDoubleTag = rawDecoded?.originalCalldata
    ? Boolean(decodeAttributionSuffix(rawDecoded.originalCalldata))
    : false;

  if (mod?.verifyTx) {
    const verified = await mod.verifyTx({ client: publicClient, hash });
    const hasExpected = Boolean(verified?.codes?.includes(expectedTag));
    return {
      verified: hasExpected && !nestedDoubleTag,
      expectedTag,
      codes: verified?.codes || [],
      schemaId: verified?.schemaId ?? null,
      sender: verified?.sender || tx?.from || null,
      to: tx?.to || null,
      doubleTagDetected: nestedDoubleTag,
      method: "@celo/attribution-tags:verifyTx",
    };
  }

  // Fallback raw tx input verification if package is not installed
  const hasExpected = Boolean(rawDecoded?.codes?.includes(expectedTag));
  return {
    verified: hasExpected && !nestedDoubleTag,
    expectedTag,
    codes: rawDecoded?.codes || [],
    schemaId: rawDecoded?.schemaId ?? null,
    sender: tx?.from || null,
    to: tx?.to || null,
    doubleTagDetected: nestedDoubleTag,
    method: "fallback:decodeAttributionSuffix",
  };
}
