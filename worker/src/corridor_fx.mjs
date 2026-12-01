/**
 * Upswing BRL-Rail Agent — Textile FX Corridor Math, Live RFQ Preview Client & Zero-Ruin Guard.
 */
import { ALLOWLISTED_CONTRACTS, BLOCKED_FEE_ADAPTERS, CELO_CHAIN_ID, CONTRACTS } from "./constants.mjs";

export const FALLBACK_CORRIDOR = Object.freeze({
  source: "cached_fallback",
  chainId: CELO_CHAIN_ID,
  asOf: "2026-11-26T20:20:00Z",
  textileTakerFeeBps: 2,
  usdtToWbrl: {
    sellToken: CONTRACTS.USDT,
    buyToken: CONTRACTS.WBRL,
    sellDecimals: 6,
    buyDecimals: 18,
    minSellAmount: "1000000",
    maxSellAmount: "7174363509",
    minSellHuman: 1.0,
    maxSellHuman: 7174.363509,
    effectiveRate: 5.735958,
    levels: [
      { sellHuman: 1.0, buyHuman: 5.735958, rate: 5.735958 },
      { sellHuman: 71.743635, buyHuman: 411.518109, rate: 5.735953 },
      { sellHuman: 358.718175, buyHuman: 2057.590524, rate: 5.735953 },
      { sellHuman: 1793.590877, buyHuman: 10284.476195, rate: 5.734015 },
      { sellHuman: 7174.363509, buyHuman: 41131.152754, rate: 5.733073 },
    ],
  },
  wbrlToUsdt: {
    sellToken: CONTRACTS.WBRL,
    buyToken: CONTRACTS.USDT,
    sellDecimals: 18,
    buyDecimals: 6,
    minSellAmount: "5733900000000000000",
    maxSellAmount: "95880864551762849430",
    minSellHuman: 5.7339,
    maxSellHuman: 95.880865,
    effectiveRate: 0.174208,
    impliedBrlPerUsd: 5.740249,
    levels: [
      { sellHuman: 5.7339, buyHuman: 0.998894, rate: 0.174208, impliedBrlPerUsd: 5.740249 },
      { sellHuman: 23.970216, buyHuman: 4.175815, rate: 0.174208, impliedBrlPerUsd: 5.740249 },
      { sellHuman: 95.880865, buyHuman: 16.698601, rate: 0.17416, impliedBrlPerUsd: 5.74185 },
    ],
  },
  usdtToCelo: {
    sellToken: CONTRACTS.USDT,
    buyToken: CONTRACTS.CELO,
    sellDecimals: 6,
    buyDecimals: 18,
    minSellAmount: "100000",
    maxSellAmount: "23433237576",
    minSellHuman: 0.1,
    maxSellHuman: 23433.237576,
    effectiveRate: 17.28,
    levels: [],
  },
  midRateBrlPerUsd: 5.738104,
  roundTripSpreadBps: 7.48,
  recommendedRoundTripMinUsdt: 1.05,
});


export function formatAtomicUnits(raw, decimals, precision = 6) {
  try {
    const val = BigInt(String(raw));
    const scale = 10n ** BigInt(decimals);
    const whole = val / scale;
    const rem = val % scale;
    const fracStr = rem.toString().padStart(decimals, "0").slice(0, precision);
    return Number(`${whole.toString()}.${fracStr}`);
  } catch {
    return 0;
  }
}

export function roundNum(n, digits = 6) {
  if (!Number.isFinite(n)) return 0;
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
}


export function parseTextilePair(pair, isReverse = false) {
  if (!pair) return null;
  const sellDec = Number(pair.sellDecimals ?? 6);
  const buyDec = Number(pair.buyDecimals ?? 18);
  const minSellHuman = formatAtomicUnits(pair.minSellAmount || "0", sellDec, 6);
  const maxSellHuman = formatAtomicUnits(pair.maxSellAmount || "0", sellDec, 6);
  const levels = (pair.levels || []).map((lvl) => {
    const sellHuman = formatAtomicUnits(lvl.sellAmount, sellDec, 6);
    const buyHuman = formatAtomicUnits(lvl.buyAmount, buyDec, 6);
    const rate = sellHuman > 0 ? roundNum(buyHuman / sellHuman, 6) : 0;
    const entry = {
      sellAmount: String(lvl.sellAmount),
      buyAmount: String(lvl.buyAmount),
      sellHuman,
      buyHuman,
      rate,
    };
    if (isReverse && buyHuman > 0) {
      entry.impliedBrlPerUsd = roundNum(sellHuman / buyHuman, 6);
    }
    return entry;
  });

  const top = levels[0];
  const effectiveRate = top ? top.rate : 0;
  const result = {
    sellToken: pair.sellToken,
    buyToken: pair.buyToken,
    sellDecimals: sellDec,
    buyDecimals: buyDec,
    minSellAmount: String(pair.minSellAmount || "0"),
    maxSellAmount: String(pair.maxSellAmount || "0"),
    minSellHuman,
    maxSellHuman,
    effectiveRate,
    levels,
  };
  if (isReverse && top?.impliedBrlPerUsd) {
    result.impliedBrlPerUsd = top.impliedBrlPerUsd;
  }
  return result;
}

export function interpolateCorridorOutput(levels, sellHuman, fallbackRate) {
  if (!Number.isFinite(sellHuman) || sellHuman <= 0) {
    return { outputHuman: 0, effectiveRate: fallbackRate, depthWarning: "invalid_amount" };
  }
  if (!Array.isArray(levels) || levels.length === 0) {
    return {
      outputHuman: roundNum(sellHuman * fallbackRate, 6),
      effectiveRate: roundNum(fallbackRate, 6),
      depthWarning: null,
    };
  }
  const sorted = [...levels].sort((a, b) => a.sellHuman - b.sellHuman);
  if (sellHuman <= sorted[0].sellHuman) {
    const rate = sorted[0].rate || fallbackRate;
    return {
      outputHuman: roundNum(sellHuman * rate, 6),
      effectiveRate: roundNum(rate, 6),
      depthWarning: sellHuman < sorted[0].sellHuman ? "below_min_rfq_size" : null,
    };
  }
  const last = sorted[sorted.length - 1];
  if (sellHuman >= last.sellHuman) {
    const rate = last.rate || fallbackRate;
    return {
      outputHuman: roundNum(sellHuman * rate, 6),
      effectiveRate: roundNum(rate, 6),
      depthWarning: sellHuman > last.sellHuman ? "exceeds_instant_rfq_depth" : null,
    };
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const lo = sorted[i];
    const hi = sorted[i + 1];
    if (sellHuman >= lo.sellHuman && sellHuman <= hi.sellHuman) {
      const span = hi.sellHuman - lo.sellHuman;
      const weight = span > 0 ? (sellHuman - lo.sellHuman) / span : 0;
      const rate = lo.rate + (hi.rate - lo.rate) * weight;
      return {
        outputHuman: roundNum(sellHuman * rate, 6),
        effectiveRate: roundNum(rate, 6),
        depthWarning: null,
      };
    }
  }
  return {
    outputHuman: roundNum(sellHuman * fallbackRate, 6),
    effectiveRate: roundNum(fallbackRate, 6),
    depthWarning: null,
  };
}

export function computeRemittanceComparison(amountUsd, corridor) {
  const amt = Math.max(0.01, Number(amountUsd) || 100);
  const fwd = corridor.usdtToWbrl;
  const quote = interpolateCorridorOutput(fwd.levels, amt, fwd.effectiveRate || 5.7359);
  const midRate = corridor.midRateBrlPerUsd || quote.effectiveRate;

  // Textile FX already folds 2 bps (0.02%) taker fee into buyAmount
  const textileFeeUsd = roundNum(amt * 0.0002, 6);
  const celoGasUsd = 0.0015;
  const netWbrl = quote.outputHuman;

  // Traditional Brazil wire / PayPal / legacy remittance benchmark: 4.5% total FX spread + wire + IOF
  const legacyFeePct = 0.045;
  const legacyNetBrl = roundNum(amt * midRate * (1 - legacyFeePct), 2);
  const savingsBrl = roundNum(netWbrl - legacyNetBrl, 2);
  const savingsUsd = midRate > 0 ? roundNum(savingsBrl / midRate, 2) : 0;
  const effectiveSpreadBps =
    midRate > 0 ? roundNum(((midRate - quote.effectiveRate) / midRate) * 10000, 2) : corridor.roundTripSpreadBps;

  return {
    amountUsd: roundNum(amt, 6),
    direction: "USDT_TO_WBRL",
    textileRateBrlPerUsd: quote.effectiveRate,
    midRateBrlPerUsd: roundNum(midRate, 6),
    effectiveSpreadBps: Math.max(0, effectiveSpreadBps),
    textileTakerFeeBps: 2,
    textileFeeUsd,
    estimatedCeloGasUsd: celoGasUsd,
    estimatedNetWbrl: netWbrl,
    legacyBankWireBenchmark: {
      assumedTotalCostPct: 4.5,
      estimatedNetBrl: legacyNetBrl,
      settlementTime: "1-3 business days",
    },
    upswingCeloRail: {
      estimatedNetBrl: roundNum(netWbrl, 2),
      settlementTime: "~2 seconds atomic (Celo 1s block + Ripio PIX off-ramp)",
      savingsBrl,
      savingsUsd,
    },
    minRfqSwapUsdt: fwd.minSellHuman || 1.0,
    recommendedRoundTripMinUsdt: corridor.recommendedRoundTripMinUsdt || 1.05,
    maxInstantDepthUsdt: fwd.maxSellHuman || 0,
    depthWarning: quote.depthWarning,
    ripioPixOfframpUrl: `https://ramp.ripio.com/?country=BR&chain=42220&token=WBRL&amount=${Math.max(1, Math.floor(netWbrl))}`,
    recommendedAction:
      amt < (fwd.minSellHuman || 1.0)
        ? "INCREASE_ABOVE_1_USDT_FLOOR"
        : quote.depthWarning === "exceeds_instant_rfq_depth"
          ? "SPLIT_ORDER_FOR_RFQ_DEPTH"
          : "EXECUTE_VIA_ALTANA_SESSION",
  };
}


export function evaluateGuardCheck({
  targetContract,
  amountUsd = 10,
  dailyCapUsd = 50,
  maxSlippageBps = 75,
  roundTrip = false,
  corridor,
  selfAgentVerification = null,
}) {
  const normalizedTarget = (targetContract || CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR).trim();
  const targetLower = normalizedTarget.toLowerCase();
  const isValidHexAddress = /^0x[0-9a-f]{40}$/i.test(normalizedTarget);

  const checks = [];
  const riskFlags = [];

  if (!isValidHexAddress) {
    riskFlags.push("INVALID_EVM_ADDRESS");
    checks.push({ id: "address_format", passed: false, detail: "Target is not a valid 20-byte EVM address." });
  } else {
    checks.push({ id: "address_format", passed: true, detail: "Valid 20-byte Celo Mainnet address format." });
  }

  const blockedReason = BLOCKED_FEE_ADAPTERS[targetLower];
  if (blockedReason) {
    riskFlags.push("CELO_FEE_CURRENCY_ADAPTER_TRAP");
    checks.push({ id: "fee_adapter_trap", passed: false, detail: blockedReason });
  } else {
    checks.push({ id: "fee_adapter_trap", passed: true, detail: "Target is not a 18-decimal Celo feeCurrency adapter." });
  }

  const allowEntry = ALLOWLISTED_CONTRACTS[targetLower];
  if (allowEntry) {
    checks.push({
      id: "contract_allowlist",
      passed: true,
      detail: `Verified allowlisted contract: ${allowEntry.name} (${allowEntry.role})`,
    });
  } else {
    riskFlags.push("UNALLOWLISTED_TARGET_CONTRACT");
    checks.push({
      id: "contract_allowlist",
      passed: false,
      detail: "Target contract is NOT in the Upswing Zero-Ruin Celo Mainnet allowlist.",
    });
  }

  const amt = Number(amountUsd);
  const cap = Number(dailyCapUsd);
  const minFloor = roundTrip ? 1.05 : corridor.usdtToWbrl?.minSellHuman || 1.0;

  if (!Number.isFinite(amt) || amt <= 0) {
    riskFlags.push("INVALID_AMOUNT");
    checks.push({ id: "amount_positive", passed: false, detail: "Amount must be positive." });
  } else if (amt < minFloor) {
    riskFlags.push("BELOW_TEXTILE_RFQ_FLOOR");
    checks.push({
      id: "textile_min_floor",
      passed: false,
      detail: `Amount $${amt} is below Textile FX ${roundTrip ? "round-trip" : "forward"} floor ($${minFloor} USDt).`,
    });
  } else {
    checks.push({
      id: "textile_min_floor",
      passed: true,
      detail: `Amount $${amt} satisfies Textile FX minimum floor ($${minFloor} USDt).`,
    });
  }

  if (Number.isFinite(amt) && Number.isFinite(cap) && amt > cap) {
    riskFlags.push("EXCEEDS_ALTANA_SPEND_CAP");
    checks.push({
      id: "altana_spend_cap",
      passed: false,
      detail: `Amount $${amt} exceeds Altana session daily cap ($${cap} USDt).`,
    });
  } else {
    checks.push({
      id: "altana_spend_cap",
      passed: true,
      detail: `Amount $${amt} is within Altana session daily cap ($${cap} USDt).`,
    });
  }

  const liveSpreadBps = corridor.roundTripSpreadBps ?? 10;
  const maxSlip = Number(maxSlippageBps) || 75;
  if (liveSpreadBps > maxSlip) {
    riskFlags.push("SPREAD_EXCEEDS_SLIPPAGE_GUARD");
    checks.push({
      id: "corridor_spread_guard",
      passed: false,
      detail: `Live corridor spread (${liveSpreadBps} bps) exceeds maxSlippageBps (${maxSlip} bps).`,
    });
  } else {
    checks.push({
      id: "corridor_spread_guard",
      passed: true,
      detail: `Live corridor spread (${liveSpreadBps} bps) is within maxSlippageBps (${maxSlip} bps).`,
    });
  }

  const selfVerified = Boolean(selfAgentVerification?.valid);
  const effectiveCap = selfVerified ? Math.max(cap, cap * 2) : cap;
  const verdict = riskFlags.length === 0 ? "ALLOW" : "BLOCK";
  const capAtomicUsdt = String(Math.max(1, Math.round(effectiveCap * 1_000_000)));
  const capAtomicWbrl = String(BigInt(Math.max(1, Math.ceil(effectiveCap * (corridor.midRateBrlPerUsd || 5.8)))) * 10n ** 18n);

  return {
    verdict,
    safeToExecute: verdict === "ALLOW",
    chainId: CELO_CHAIN_ID,
    targetContract: normalizedTarget,
    matchedAllowlistEntry: allowEntry || null,
    selfAgentTrustTier: selfVerified ? "HUMAN_VERIFIED_INSTITUTIONAL" : "STANDARD_UNVERIFIED",
    selfAgentAttestation: selfVerified
      ? {
          verified: true,
          agentId: selfAgentVerification.agentId,
          agentAddress: selfAgentVerification.agentAddress,
          nullifier: selfAgentVerification.nullifier,
          proofExpiresAt: selfAgentVerification.proofExpiresAt,
          capMultiplier: 2,
        }
      : {
          verified: false,
          capMultiplier: 1,
          note: "Sign request with @selfxyz/agent-sdk (Self Agent ID) to unlock 2x institutional guard headroom and 60% x402 fee discount.",
        },
    riskFlags,
    checks,
    corridorSnapshot: {
      source: corridor.source,
      usdtToWbrlRate: corridor.usdtToWbrl?.effectiveRate,
      roundTripSpreadBps: liveSpreadBps,
      maxInstantDepthUsdt: corridor.usdtToWbrl?.maxSellHuman,
    },
    recommendedAltanaSessionPolicy: {
      chainId: CELO_CHAIN_ID,
      keyStore: CONTRACTS.ALTANA_KEYSTORE,
      register: true,
      ttlSeconds: 86400,
      killSwitch: "revokeSession(wallet, admin, session)",
      permissions: {
        calls: [
          { to: CONTRACTS.USDT, signature: "approve(address,uint256)" },
          { to: CONTRACTS.USDT, signature: "transfer(address,uint256)" },
          { to: CONTRACTS.WBRL, signature: "approve(address,uint256)" },
          { to: CONTRACTS.WBRL, signature: "transfer(address,uint256)" },
          { to: CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR },
          { to: CONTRACTS.TEXTILE_VAULT_ORDER_EXECUTOR },
          { to: CONTRACTS.PERMIT2 },
        ],
        spend: [
          { token: CONTRACTS.USDT, symbol: "USDt", limit: capAtomicUsdt, period: "day" },
          { token: CONTRACTS.WBRL, symbol: "wBRL", limit: capAtomicWbrl, period: "day" },
          { symbol: "CELO", limit: "500000000000000000", period: "day" },
        ],
      },
    },
  };
}



const PREVIEW_PAIRS = Object.freeze({
  "usdt-wbrl": {
    label: "USDt -> Ripio wBRL",
    sellTokenKey: "USDT",
    buyTokenKey: "WBRL",
    sellDecimals: 6,
    buyDecimals: 18,
    minSellHuman: 1.0,
    defaultAmount: "1.10",
  },
  "wbrl-usdt": {
    label: "Ripio wBRL -> USDt",
    sellTokenKey: "WBRL",
    buyTokenKey: "USDT",
    sellDecimals: 18,
    buyDecimals: 6,
    minSellHuman: 5.5,
    defaultAmount: "6.00",
  },
  "usdt-celo": {
    label: "USDt -> CELO",
    sellTokenKey: "USDT",
    buyTokenKey: "CELO",
    sellDecimals: 6,
    buyDecimals: 18,
    minSellHuman: 0.1,
    defaultAmount: "0.10",
  },
});

function decimalToAtomicString(amountStr, decimals) {
  const cleaned = String(amountStr || "1").trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error(`Invalid numeric amount: "${amountStr}"`);
  }
  const [whole, frac = ""] = cleaned.split(".");
  const padded = frac.slice(0, decimals).padEnd(decimals, "0");
  return (BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || "0")).toString();
}

/**
 * Requests a live indicative Textile FX RFQ preview (`POST /v2/rfq/preview`) directly from the Worker.
 * Note: Signing firm swaps stays strictly client/script-side so Cloudflare Edge holds zero private keys.
 */
export async function fetchLiveTextilePreview(
  cfg,
  { pairKey = "usdt-wbrl", amountHuman = null, fetchFn = fetch, contracts = CONTRACTS } = {}
) {
  const key = String(pairKey || "usdt-wbrl").toLowerCase();
  const spec = PREVIEW_PAIRS[key];
  if (!spec) {
    throw new Error(`Unsupported corridor pair "${key}". Supported: ${Object.keys(PREVIEW_PAIRS).join(", ")}`);
  }
  const amountStr = String(amountHuman ?? spec.defaultAmount).trim();
  const sellToken = contracts[spec.sellTokenKey];
  const buyToken = contracts[spec.buyTokenKey];
  const sellAmount = decimalToAtomicString(amountStr, spec.sellDecimals);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetchFn(`${cfg.textileApiBase}/v2/rfq/preview`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "Upswing-BRL-Rail/1.0",
      },
      body: JSON.stringify({
        chainId: cfg.chainId,
        sellToken,
        buyToken,
        sellAmount,
      }),
      signal: controller.signal,
    });
    const raw = await res.json().catch(() => null);
    const data = raw?.data || raw;
    if (!res.ok || !data?.buyAmount) {
      return {
        ok: false,
        source: "textile_rfq_preview_unavailable",
        upstreamHttpStatus: res.status,
        pair: key,
        sellAmountAtomic: sellAmount,
      };
    }
    const buyHuman = formatAtomicUnits(data.buyAmount, spec.buyDecimals, 6);
    const sellHuman = Number(amountStr);
    return {
      ok: true,
      source: "live_textile_rfq_preview",
      endpoint: `${cfg.textileApiBase}/v2/rfq/preview`,
      chainId: cfg.chainId,
      pair: key,
      label: spec.label,
      sellToken,
      buyToken,
      sellAmountHuman: sellHuman,
      sellAmountAtomic: sellAmount,
      indicativeBuyAmountHuman: buyHuman,
      indicativeBuyAmountAtomic: String(data.buyAmount),
      indicativeRate: sellHuman > 0 ? roundNum(buyHuman / sellHuman, 6) : 0,
      feeBps: Number(data.feeBps ?? 2),
      signingCustodyNote: "Read-only Textile RFQ preview on edge; firm swap signing stays client/script-side with zero edge private keys.",
    };
  } catch (err) {
    return {
      ok: false,
      source: "textile_rfq_preview_error",
      pair: key,
      error: String(err?.message || err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Creates a cached Textile FX corridor fetcher (`GET /v2/rfq/levels?chainId=42220`)
 * with automatic stale-cache & static fallback when upstream is unreachable.
 */
export function createLiveCorridorFetcher({ fetchFn = fetch, nowFn = () => Date.now(), cacheTtlMs = 30_000 } = {}) {
  let corridorCache = null;
  let corridorCacheExpiresAt = 0;

  return async function fetchLiveCorridor(cfg, { bypassCache = false } = {}) {
    const now = nowFn();
    if (!bypassCache && corridorCache && now < corridorCacheExpiresAt) {
      return { ...corridorCache, cached: true };
    }

    const url = `${cfg.textileApiBase}/v2/rfq/levels?chainId=${cfg.chainId}`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      let res;
      try {
        res = await fetchFn(url, {
          headers: { Accept: "application/json", "User-Agent": "Upswing-BRL-Rail/1.0" },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      if (!res.ok) {
        throw new Error(`Textile upstream HTTP ${res.status}`);
      }
      const payload = await res.json();
      const pairs = payload?.data?.pairs || payload?.pairs || [];
      const usdtLower = CONTRACTS.USDT.toLowerCase();
      const wbrlLower = CONTRACTS.WBRL.toLowerCase();
      const celoLower = CONTRACTS.CELO.toLowerCase();

      const fwdRaw = pairs.find(
        (p) => p.sellToken?.toLowerCase() === usdtLower && p.buyToken?.toLowerCase() === wbrlLower
      );
      const revRaw = pairs.find(
        (p) => p.sellToken?.toLowerCase() === wbrlLower && p.buyToken?.toLowerCase() === usdtLower
      );
      const celoRaw = pairs.find(
        (p) => p.sellToken?.toLowerCase() === usdtLower && p.buyToken?.toLowerCase() === celoLower
      );

      if (!fwdRaw || !revRaw) {
        throw new Error("USDt <-> wBRL pairs missing from Textile levels response");
      }

      const usdtToWbrl = parseTextilePair(fwdRaw, false);
      const wbrlToUsdt = parseTextilePair(revRaw, true);
      const usdtToCelo = parseTextilePair(celoRaw, false) || FALLBACK_CORRIDOR.usdtToCelo;

      const fwdRate = usdtToWbrl.effectiveRate;
      const revImplied =
        wbrlToUsdt.impliedBrlPerUsd || (wbrlToUsdt.effectiveRate > 0 ? 1 / wbrlToUsdt.effectiveRate : fwdRate);
      const midRateBrlPerUsd = roundNum((fwdRate + revImplied) / 2, 6);
      const roundTripSpreadBps =
        midRateBrlPerUsd > 0 ? roundNum(Math.abs((revImplied - fwdRate) / midRateBrlPerUsd) * 10000, 2) : 0;

      const snapshot = {
        source: "live_textile_rfq",
        chainId: cfg.chainId,
        asOf: payload?.data?.asOf || new Date(now).toISOString(),
        textileTakerFeeBps: 2,
        usdtToWbrl,
        wbrlToUsdt,
        usdtToCelo,
        midRateBrlPerUsd,
        roundTripSpreadBps,
        recommendedRoundTripMinUsdt: 1.05,
        cached: false,
      };
      corridorCache = snapshot;
      corridorCacheExpiresAt = now + cacheTtlMs;
      return snapshot;
    } catch (err) {
      if (corridorCache) {
        return { ...corridorCache, source: "cached_fallback", cached: true, upstreamError: String(err?.message || err) };
      }
      return { ...FALLBACK_CORRIDOR, cached: false, upstreamError: String(err?.message || err) };
    }
  };
}
