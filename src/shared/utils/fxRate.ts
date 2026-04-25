export type RateMap = Record<string, number>;

export interface RateCachePayload {
  rates: RateMap;
  fetchedAt: number;
}

const FX_CACHE_KEY = "wait_fx_rates_cache_v1";
const FX_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function hasRates(rates: RateMap | null | undefined): rates is RateMap {
  return !!rates && Object.keys(rates).length > 0;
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
  return Date.now() - fetchedAt < FX_CACHE_TTL_MS;
}

export function normalizeCurrency(currency: string): string {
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
    "https://api.frankfurter.dev/v1/latest?from=EUR&to=CNY,USD,GBP,JPY,KRW,HKD,SGD,INR,CAD,AUD,THB,SEK,NOK,DKK,PLN,TWD",
    "https://api.frankfurter.app/latest?from=EUR&to=CNY,USD,GBP,JPY,KRW,HKD,SGD,INR,CAD,AUD,THB,SEK,NOK,DKK,PLN,TWD",
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint);
      if (!response.ok) continue;
      const data = await response.json();
      const rates: RateMap = { CNY: data.rates.CNY ?? 1 };

      for (const [code, value] of Object.entries<number>(data.rates ?? {})) {
        if (code !== "CNY") {
          rates[code] = (data.rates.CNY ?? 1) / value;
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

export async function getRatesWithCache(): Promise<RateCachePayload | null> {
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

    return cache ?? null;
  })();

  try {
    return await ratesRequest;
  } finally {
    ratesRequest = null;
  }
}

export function toCNY(amount: number, currency: string, rates: RateMap): number {
  const code = normalizeCurrency(currency);
  if (code === "CNY") return amount;
  if (!rates[code]) return amount;
  return amount * rates[code];
}
