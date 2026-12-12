/**
 * Optional pre-payment check against vet402 (https://vet402.com/docs/api).
 * Off unless VET402_API_KEY is set. Before a usebuy.ai call is signed, it looks the URL up in vet402 and
 * asks for a decision about paying it.
 * - BLOCK: the call is refused before any EIP-3009 authorization is signed.
 * - ALLOW / WARN, a URL outside the vet402 catalog, or vet402 unreachable: the call goes ahead.
 */
const API = (process.env.VET402_API || "https://vet402.com/api/v1").replace(/\/+$/, "");
const TIMEOUT_MS = 3000;
const ids = new Map();

async function getJson(fetchImpl, url, headers = {}) {
  const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`vet402 HTTP ${res.status}`);
  return res.json();
}

export async function checkBeforePay(url, method = "POST", fetchImpl = globalThis.fetch) {
  const key = process.env.VET402_API_KEY;
  if (!key) return { checked: false };
  try {
    const k = `${method} ${url}`;
    if (!ids.has(k)) {
      const r = await getJson(fetchImpl, `${API}/resolve?method=${method}&q=${encodeURIComponent(url)}`);
      ids.set(k, r?.resource?.resource_id ?? null);
    }
    const id = ids.get(k);
    if (!id) return { checked: false, note: "vet402: url not in catalog" };
    const d = await getJson(fetchImpl, `${API}/resources/${id}/decision?role=payer`, {
      authorization: `Bearer ${key}`,
    });
    return { checked: true, recommendation: d.recommendation, resourceId: id };
  } catch (e) {
    return { checked: false, note: `vet402: ${String(e?.message || e).slice(0, 80)}` };
  }
}
