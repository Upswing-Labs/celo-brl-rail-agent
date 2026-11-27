/**
 * Zero-dependency pure-ESM Ethereum cryptography & ABI utilities for Cloudflare Workers + Node 22.
 * Implements:
 * - Keccak-256 (Ethereum / original Keccak padding 0x01)
 * - EIP-55 checksum addresses & bytes32 zero-padding
 * - secp256k1 ECDSA public-key recovery (`ecrecover` & EIP-191 `verifyPersonalMessage`)
 * - Ed25519 signature verification via WebCrypto SubtleCrypto
 * - Exact `@selfxyz/agent-sdk` request canonicalization & signing-message construction
 */

// ── Keccak-256 (1600-bit state, rate 1088 bits = 136 bytes) ─────────────────

const KECCAK_RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];

const KECCAK_ROTC = [
  1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14,
  27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44,
];

const KECCAK_PILN = [
  10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4,
  15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1,
];

const MASK64 = 0xffffffffffffffffn;

function rotl64(x, s) {
  const shift = BigInt(s);
  return ((x << shift) | (x >> (64n - shift))) & MASK64;
}

function keccakF1600(state) {
  const bc = new Array(5);
  for (let round = 0; round < 24; round += 1) {
    // Theta
    for (let i = 0; i < 5; i += 1) {
      bc[i] = state[i] ^ state[i + 5] ^ state[i + 10] ^ state[i + 15] ^ state[i + 20];
    }
    for (let i = 0; i < 5; i += 1) {
      const t = bc[(i + 4) % 5] ^ rotl64(bc[(i + 1) % 5], 1);
      for (let j = 0; j < 25; j += 5) {
        state[j + i] = (state[j + i] ^ t) & MASK64;
      }
    }
    // Rho + Pi
    let t = state[1];
    for (let i = 0; i < 24; i += 1) {
      const j = KECCAK_PILN[i];
      bc[0] = state[j];
      state[j] = rotl64(t, KECCAK_ROTC[i]);
      t = bc[0];
    }
    // Chi
    for (let j = 0; j < 25; j += 5) {
      for (let i = 0; i < 5; i += 1) bc[i] = state[j + i];
      for (let i = 0; i < 5; i += 1) {
        state[j + i] = (bc[i] ^ ((~bc[(i + 1) % 5] & MASK64) & bc[(i + 2) % 5])) & MASK64;
      }
    }
    // Iota
    state[0] = (state[0] ^ KECCAK_RC[round]) & MASK64;
  }
}

export function utf8ToBytes(str) {
  return new TextEncoder().encode(str);
}

export function hexToBytes(hex) {
  const clean = String(hex || "").startsWith("0x") ? String(hex).slice(2) : String(hex || "");
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes) {
  let out = "0x";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function concatBytes(...arrays) {
  let total = 0;
  for (const a of arrays) total += a.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

export function keccak256Bytes(input) {
  const data = typeof input === "string" ? utf8ToBytes(input) : input;
  const rate = 136; // 1088 bits
  const state = new Array(25).fill(0n);

  let offset = 0;
  while (offset + rate <= data.length) {
    for (let i = 0; i < 17; i += 1) {
      let lane = 0n;
      const base = offset + i * 8;
      for (let b = 0; b < 8; b += 1) {
        lane |= BigInt(data[base + b]) << BigInt(b * 8);
      }
      state[i] ^= lane;
    }
    keccakF1600(state);
    offset += rate;
  }

  // Pad remaining bytes with Ethereum Keccak 0x01 ... 0x80
  const block = new Uint8Array(rate);
  const rem = data.length - offset;
  if (rem > 0) block.set(data.subarray(offset));
  block[rem] ^= 0x01;
  block[rate - 1] ^= 0x80;

  for (let i = 0; i < 17; i += 1) {
    let lane = 0n;
    const base = i * 8;
    for (let b = 0; b < 8; b += 1) {
      lane |= BigInt(block[base + b]) << BigInt(b * 8);
    }
    state[i] ^= lane;
  }
  keccakF1600(state);

  const out = new Uint8Array(32);
  for (let i = 0; i < 4; i += 1) {
    let lane = state[i];
    for (let b = 0; b < 8; b += 1) {
      out[i * 8 + b] = Number((lane >> BigInt(b * 8)) & 0xffn);
    }
  }
  return out;
}

export function keccak256(input) {
  return bytesToHex(keccak256Bytes(input));
}

export function functionSelector(signature) {
  return keccak256(signature).slice(0, 10);
}

export function toChecksumAddress(address) {
  const lower = String(address || "").trim().toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{40}$/.test(lower)) {
    throw new Error(`Invalid Ethereum address: ${address}`);
  }
  const hashHex = keccak256(lower).slice(2);
  let out = "0x";
  for (let i = 0; i < 40; i += 1) {
    const ch = lower[i];
    out += Number.parseInt(hashHex[i], 16) >= 8 ? ch.toUpperCase() : ch;
  }
  return out;
}

export function addressToAgentKey(address) {
  const lower = String(address || "").trim().toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{40}$/.test(lower)) {
    throw new Error(`Invalid Ethereum address: ${address}`);
  }
  return `0x${lower.padStart(64, "0")}`;
}

export function encodeUint256(val) {
  const n = BigInt(val);
  if (n < 0n) throw new Error("uint256 cannot be negative");
  return n.toString(16).padStart(64, "0");
}

export function encodeBytes32(hex) {
  const clean = String(hex || "").toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{1,64}$/.test(clean)) {
    throw new Error(`Invalid bytes32: ${hex}`);
  }
  return clean.padStart(64, "0");
}

// ── secp256k1 BigInt elliptic curve math (recovery + signing) ───────────────

export const SECP256K1_P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
export const SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const SECP256K1_GX = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
const SECP256K1_GY = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;
const SQRT_EXP = (SECP256K1_P + 1n) >> 2n; // p === 3 (mod 4)

function mod(a, m) {
  const r = a % m;
  return r >= 0n ? r : r + m;
}

function modPow(base, exp, m) {
  let result = 1n;
  let b = mod(base, m);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return result;
}

function modInv(a, m) {
  let t = 0n;
  let newT = 1n;
  let r = m;
  let newR = mod(a, m);
  while (newR !== 0n) {
    const q = r / newR;
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  if (r !== 1n) throw new Error("Modular inverse does not exist");
  return t < 0n ? t + m : t;
}

function pointAdd(p1, p2) {
  if (!p1) return p2;
  if (!p2) return p1;
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  if (x1 === x2) {
    if (y1 !== y2 || y1 === 0n) return null;
    const lam = mod(3n * x1 * x1 * modInv(2n * y1, SECP256K1_P), SECP256K1_P);
    const x3 = mod(lam * lam - 2n * x1, SECP256K1_P);
    const y3 = mod(lam * (x1 - x3) - y1, SECP256K1_P);
    return [x3, y3];
  }
  const lam = mod((y2 - y1) * modInv(x2 - x1, SECP256K1_P), SECP256K1_P);
  const x3 = mod(lam * lam - x1 - x2, SECP256K1_P);
  const y3 = mod(lam * (x1 - x3) - y1, SECP256K1_P);
  return [x3, y3];
}

export function pointMul(k, point = [SECP256K1_GX, SECP256K1_GY]) {
  let scalar = mod(k, SECP256K1_N);
  let res = null;
  let addend = point;
  while (scalar > 0n) {
    if (scalar & 1n) res = pointAdd(res, addend);
    addend = pointAdd(addend, addend);
    scalar >>= 1n;
  }
  return res;
}

function bigintTo32Bytes(n) {
  const hex = n.toString(16).padStart(64, "0");
  return hexToBytes(hex);
}

function bytesToBigInt(bytes) {
  let n = 0n;
  for (let i = 0; i < bytes.length; i += 1) {
    n = (n << 8n) | BigInt(bytes[i]);
  }
  return n;
}

export function publicKeyPointToAddress(point) {
  const pub64 = concatBytes(bigintTo32Bytes(point[0]), bigintTo32Bytes(point[1]));
  const hash = keccak256Bytes(pub64);
  const addrHex = bytesToHex(hash.subarray(12));
  return toChecksumAddress(addrHex);
}

export function privateKeyToAddress(privateKeyHex) {
  const priv = bytesToBigInt(hexToBytes(privateKeyHex));
  if (priv <= 0n || priv >= SECP256K1_N) throw new Error("Invalid secp256k1 private key");
  const pt = pointMul(priv);
  return publicKeyPointToAddress(pt);
}

/**
 * Recovers the Ethereum checksummed signer address from a 32-byte digest and 65-byte r||s||v signature.
 */
export function ecrecover(digestBytes32, signatureHex) {
  const sigBytes = hexToBytes(signatureHex);
  if (sigBytes.length !== 65) {
    throw new Error("Invalid ECDSA signature length (expected 65 bytes)");
  }
  const r = bytesToBigInt(sigBytes.subarray(0, 32));
  const s = bytesToBigInt(sigBytes.subarray(32, 64));
  let v = sigBytes[64];
  if (v >= 27) v -= 27;
  if (v !== 0 && v !== 1) {
    throw new Error(`Invalid ECDSA recovery id: ${sigBytes[64]}`);
  }
  if (r <= 0n || r >= SECP256K1_N || s <= 0n || s >= SECP256K1_N) {
    throw new Error("Invalid ECDSA signature scalar bounds");
  }

  const x = r;
  const rhs = mod(modPow(x, 3n, SECP256K1_P) + 7n, SECP256K1_P);
  let y = modPow(rhs, SQRT_EXP, SECP256K1_P);
  if (mod(y * y, SECP256K1_P) !== rhs) {
    throw new Error("Signature r does not correspond to a valid secp256k1 point");
  }
  if (Number(y & 1n) !== v) {
    y = SECP256K1_P - y;
  }

  const z = bytesToBigInt(digestBytes32);
  const rInv = modInv(r, SECP256K1_N);
  const u1 = mod(-z * rInv, SECP256K1_N);
  const u2 = mod(s * rInv, SECP256K1_N);

  const q = pointAdd(pointMul(u1), pointMul(u2, [x, y]));
  if (!q) throw new Error("Recovered point at infinity");
  return publicKeyPointToAddress(q);
}

/**
 * EIP-191 Ethereum Signed Message hash matching `ethers.hashMessage(ethers.getBytes(messageHex))`.
 */
export function hashPersonalMessage(messageBytes) {
  const prefix = utf8ToBytes(`\x19Ethereum Signed Message:\n${messageBytes.length}`);
  return keccak256Bytes(concatBytes(prefix, messageBytes));
}

/**
 * Recovers the signer address for an EIP-191 `personal_sign` signature over raw bytes.
 * Matches `ethers.verifyMessage(ethers.getBytes(messageHex), signature)` used by `@selfxyz/agent-sdk`.
 */
export function verifyPersonalMessage(messageHexOrBytes, signatureHex) {
  const msgBytes =
    typeof messageHexOrBytes === "string" ? hexToBytes(messageHexOrBytes) : messageHexOrBytes;
  const ethDigest = hashPersonalMessage(msgBytes);
  return ecrecover(ethDigest, signatureHex);
}

/**
 * Deterministic secp256k1 EIP-191 signer (used in tests and CLI verification scripts; never called on edge).
 */
export function signPersonalMessage(messageHexOrBytes, privateKeyHex) {
  const msgBytes =
    typeof messageHexOrBytes === "string" ? hexToBytes(messageHexOrBytes) : messageHexOrBytes;
  const priv = bytesToBigInt(hexToBytes(privateKeyHex));
  if (priv <= 0n || priv >= SECP256K1_N) throw new Error("Invalid private key");
  const digest = hashPersonalMessage(msgBytes);
  const z = bytesToBigInt(digest);

  // Deterministic nonce k derived via keccak256(priv || digest || counter)
  let counter = 0;
  while (counter < 16) {
    const kBytes = keccak256Bytes(
      concatBytes(bigintTo32Bytes(priv), digest, new Uint8Array([counter]))
    );
    const k = mod(bytesToBigInt(kBytes), SECP256K1_N - 1n) + 1n;
    const pt = pointMul(k);
    if (pt) {
      const r = mod(pt[0], SECP256K1_N);
      if (r !== 0n) {
        const kInv = modInv(k, SECP256K1_N);
        let s = mod(kInv * (z + r * priv), SECP256K1_N);
        let recId = Number(pt[1] & 1n);
        if (s > SECP256K1_N >> 1n) {
          s = SECP256K1_N - s;
          recId ^= 1;
        }
        if (s !== 0n) {
          const out = concatBytes(
            bigintTo32Bytes(r),
            bigintTo32Bytes(s),
            new Uint8Array([27 + recId])
          );
          return bytesToHex(out);
        }
      }
    }
    counter += 1;
  }
  throw new Error("Failed to derive valid ECDSA signature");
}

/**
 * Ed25519 signature verification via WebCrypto SubtleCrypto (supported natively in Cloudflare Workers & Node 22).
 */
export async function verifyEd25519Message(messageHex, signatureHex, publicKeyHex) {
  try {
    const msgBytes = hexToBytes(messageHex);
    const sigBytes = hexToBytes(signatureHex);
    const pubBytes = hexToBytes(publicKeyHex);
    if (sigBytes.length !== 64 || pubBytes.length !== 32) return false;
    const key = await crypto.subtle.importKey("raw", pubBytes, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify("Ed25519", key, sigBytes, msgBytes);
  } catch {
    return false;
  }
}

export function deriveEd25519Address(publicKeyHex) {
  const pubBytes = hexToBytes(publicKeyHex);
  const hash = keccak256(pubBytes);
  return toChecksumAddress(`0x${hash.slice(-40)}`);
}

// ── Exact `@selfxyz/agent-sdk` request-signing canonicalization ─────────────

/**
 * Byte-for-byte match to `@selfxyz/agent-sdk` `canonicalizeSigningUrl()`.
 */
export function canonicalizeSigningUrl(url) {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) {
    try {
      const parsed = new URL(url);
      return (parsed.pathname || "/") + parsed.search;
    } catch {
      return url;
    }
  }
  if (url.startsWith("?")) return `/${url}`;
  if (url.startsWith("/")) return url;
  try {
    const parsed = new URL(url, "http://self.local");
    return (parsed.pathname || "/") + parsed.search;
  } catch {
    return url;
  }
}

/**
 * Byte-for-byte match to `@selfxyz/agent-sdk` `computeBodyHash()`.
 */
export function computeBodyHash(body) {
  return keccak256(body ?? "");
}

/**
 * Byte-for-byte match to `@selfxyz/agent-sdk` `computeSigningMessage()`:
 * keccak256(timestamp + METHOD + canonicalUrl + keccak256(rawBody))
 */
export function computeSelfSigningMessage(timestamp, method, url, rawBody) {
  const canonicalUrl = canonicalizeSigningUrl(url);
  const bodyHash = computeBodyHash(rawBody);
  return keccak256(String(timestamp) + String(method).toUpperCase() + canonicalUrl + bodyHash);
}
