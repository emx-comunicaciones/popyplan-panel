import { describe, expect, it } from "vitest";

import type { MembershipMe } from "@/lib/api/types";

import {
  checkoutReturnUrls,
  formatPlanPrice,
  hasActiveSubscription,
  parsePlanParam,
  planIncludesCommunities,
} from "./plans";

const me = (over: Partial<MembershipMe>): MembershipMe => ({
  plan: "none",
  status: "none",
  current_period_end: null,
  cancel_at_period_end: false,
  exempt: false,
  enforced: true,
  can_create_events: false,
  can_own_community: false,
  ...over,
});

describe("plans", () => {
  it("parsePlanParam solo acepta los dos códigos", () => {
    expect(parsePlanParam("business")).toBe("business");
    expect(parsePlanParam(["business_plus", "x"])).toBe("business_plus");
    expect(parsePlanParam("otro")).toBeNull();
    expect(parsePlanParam(undefined)).toBeNull();
  });

  it("hasActiveSubscription: active, trialing y past_due dan acceso", () => {
    expect(hasActiveSubscription(me({ plan: "business", status: "active" }))).toBe(true);
    expect(hasActiveSubscription(me({ plan: "business", status: "trialing" }))).toBe(true);
    expect(hasActiveSubscription(me({ plan: "business_plus", status: "past_due" }))).toBe(true);
    expect(hasActiveSubscription(me({ plan: "business", status: "canceled" }))).toBe(false);
    expect(hasActiveSubscription(me({ plan: "none", status: "active" }))).toBe(false);
    expect(hasActiveSubscription(undefined)).toBe(false);
  });

  it("formatPlanPrice quita decimales si el importe es redondo", () => {
    expect(formatPlanPrice(2000, "eur", "es")).toMatch(/^20\s€$/);
    expect(formatPlanPrice(1999, "eur", "es")).toMatch(/19,99/);
  });

  it("checkoutReturnUrls no lleva marcadores de pasarela", () => {
    expect(checkoutReturnUrls("https://panel.test")).toEqual({
      success_url: "https://panel.test/cuenta/suscripcion/gracias",
      cancel_url: "https://panel.test/cuenta/suscripcion",
    });
  });

  it("planIncludesCommunities solo es cierto con business_plus", () => {
    expect(planIncludesCommunities("business_plus")).toBe(true);
    expect(planIncludesCommunities("business")).toBe(false);
    expect(planIncludesCommunities(null)).toBe(false);
  });
});
