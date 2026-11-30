export type RateMap = Record<string, number>;

export interface RateCachePayload {
  rates: RateMap;
  fetchedAt: number;
}

const FX_CACHE_KEY = "wait_fx_rates_cache_v2";
const FX_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function hasRates(rates: RateMap | null | undefined): rates is RateMap {
  return !!rates && typeof rates === "object" && rates.CNY === 1 && Object.values(rates).every((rate) => Number.isFinite(rate) && rate > 0);
}

function readRateCache(): RateCachePayload | null {
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RateCachePayload>;

    if (!parsed || typeof parsed.fetchedAt !== "number" || !hasRates(parsed.rates as RateMap)) {
      return null;
    }

    return {
      rates: parsed.rates as RateMap,
      fetchedAt: parsed.fetchedAt,
    };
  } catch {
    return null;
  }
}

function writeRateCache(payload: RateCachePayload) {
  try {
    localStorage.setItem(FX_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

function isCacheFresh(fetchedAt: number) {
  const age = Date.now() - fetchedAt;
  return Number.isFinite(age) && age >= 0 && age < FX_CACHE_TTL_MS;
}

export function normalizeCurrency(currency: string): string {
  currency = currency.trim().toUpperCase();
  const map: Record<string, string> = {
    $: "USD",
    "€": "EUR",
    "£": "GBP",
    "₩": "KRW",
    "₽": "RUB",
    "₹": "INR",
    "¥": "CNY",
  };

  return map[currency] ?? currency;
}

async function fetchRates(): Promise<RateMap> {
  const endpoints = [
    "https://api.frankfurter.dev/v1/latest?from=EUR",
    "https://api.frankfurter.app/latest?from=EUR",
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000), credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
      if (!response.ok) continue;
      const data = await response.json();
      // 严格校验响应结构（review-2026-07-21 F1）：data.rates 可能为 undefined，
      // 直接 data.rates.CNY 会抛 TypeError（?? 不保护属性访问本身）。
      if (!data || typeof data !== "object" || !data.rates || typeof data.rates !== "object") {
        continue;
      }
      // review-2026-09-20 R09: EUR is the base, absent from the returned rate map.
      const cnyRate = data.rates.CNY;
      if (typeof cnyRate !== "number" || !Number.isFinite(cnyRate) || cnyRate <= 0) continue;
      const rates: RateMap = { CNY: 1, EUR: cnyRate };

      for (const [code, value] of Object.entries<number>(data.rates)) {
        if (code !== "CNY" && typeof value === "number" && Number.isFinite(value) && value > 0) {
          rates[code] = cnyRate / value;
        }
      }

      if (hasRates(rates)) {
        return rates;
      }
    } catch {
      // try next endpoint
    }
  }

  return {};
}

let ratesRequest: Promise<RateCachePayload | null> | null = null;

export async function getRatesWithCache(allowExternal = false): Promise<RateCachePayload | null> {
  // An old backend or a caller that forgets the policy must remain private.
  // Consent is checked before cache reuse or joining an in-flight request.
  // review-2026-10-24 S06
  if (!allowExternal) return null;
  const cache = readRateCache();
  if (cache && isCacheFresh(cache.fetchedAt)) {
    return cache;
  }

  if (ratesRequest) {
    return ratesRequest;
  }

  ratesRequest = (async () => {
    const rates = await fetchRates();
    if (hasRates(rates)) {
      const payload = { rates, fetchedAt: Date.now() };
      writeRateCache(payload);
      return payload;
    }

    return null; // Expired rates must not silently masquerade as current rates.
  })();

  try {
    return await ratesRequest;
  } finally {
    ratesRequest = null;
  }
}

export function toCNY(amount: number, currency: string, rates: RateMap): number | null {
  const code = normalizeCurrency(currency);
  if (!Number.isFinite(amount)) return null;
  if (code === "CNY") return amount;
  if (!Number.isFinite(rates[code]) || rates[code] <= 0) return null;
  const converted = amount * rates[code];
  return Number.isFinite(converted) ? converted : null;
}
