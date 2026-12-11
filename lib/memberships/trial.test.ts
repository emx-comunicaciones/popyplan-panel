import { describe, expect, it } from "vitest";

import { isTrialing, trialDaysLeft } from "./trial";

const NOW = new Date("2026-12-09T10:00:00Z");

describe("trialDaysLeft", () => {
  it("cuenta días enteros hacia arriba", () => {
    expect(trialDaysLeft("2027-01-08T10:00:00Z", NOW)).toBe(30);
    expect(trialDaysLeft("2026-12-10T09:00:00Z", NOW)).toBe(1);
    expect(trialDaysLeft("2026-12-09T11:00:00Z", NOW)).toBe(1);
  });

  it("nunca baja de cero", () => {
    expect(trialDaysLeft("2026-12-01T00:00:00Z", NOW)).toBe(0);
  });

  it("sin fecha o con una fecha rota no hay cuenta atrás", () => {
    expect(trialDaysLeft(null, NOW)).toBeNull();
    expect(trialDaysLeft(undefined, NOW)).toBeNull();
    expect(trialDaysLeft("", NOW)).toBeNull();
    expect(trialDaysLeft("no-es-fecha", NOW)).toBeNull();
  });

  it("sin fecha de referencia usa ahora", () => {
    expect(trialDaysLeft(new Date(Date.now() + 3 * 86400000 - 1000).toISOString())).toBe(3);
  });
});

describe("isTrialing", () => {
  it("exige estado trialing y fecha válida", () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    expect(isTrialing({ status: "trialing", trial_ends_at: future })).toBe(true);
    expect(isTrialing({ status: "active", trial_ends_at: future })).toBe(false);
    expect(isTrialing({ status: "trialing", trial_ends_at: null })).toBe(false);
    expect(isTrialing(undefined)).toBe(false);
    expect(isTrialing(null)).toBe(false);
  });
});
