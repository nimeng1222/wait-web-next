import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRatesWithCache, toCNY } from "./fxRate";

// review-2026-09-20 R09: conversion must never invent a one-to-one rate.
describe("currency conversion", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("converts the EUR base and USD cross rate", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ base: "EUR", rates: { CNY: 7.8, USD: 1.1 } }) }));
    const payload = await getRatesWithCache(true);
    expect(payload?.rates.CNY).toBe(1);
    expect(toCNY(10, "EUR", payload!.rates)).toBe(78);
    expect(toCNY(11, "$", payload!.rates)).toBeCloseTo(78);
    expect(toCNY(10, "CNY", payload!.rates)).toBe(10);
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("https://api.frankfurter."), expect.objectContaining({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" }));
  });

  it("reports unavailable currencies instead of assuming parity", () => {
    expect(toCNY(10, "EUR", { CNY: 1 })).toBeNull();
    expect(toCNY(10, "EUR", { EUR: Infinity })).toBeNull();
    expect(toCNY(10, "EUR", { EUR: -1 })).toBeNull();
  });

  it("rejects missing/invalid CNY rates and expired cached data", async () => {
    localStorage.setItem("wait_fx_rates_cache_v2", JSON.stringify({ rates: { CNY: 1, EUR: 7 }, fetchedAt: 1 }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ rates: { USD: 1.1 } }) }));
    expect(await getRatesWithCache(true)).toBeNull();
  });

  it("does not query third parties without explicit consent", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await getRatesWithCache()).toBeNull();
    expect(await getRatesWithCache(false)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
