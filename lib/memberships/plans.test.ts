import { describe, expect, it } from "vitest";

import type { MembershipMe } from "@/lib/api/types";

import {
  checkoutReturnUrls,
  formatPlanPrice,
  hasActiveSubscription,
  parsePlanParam,
  portalReturnUrl,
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
    expect(parsePlanParam("organizer")).toBe("organizer");
    expect(parsePlanParam(["community_owner", "x"])).toBe("community_owner");
    expect(parsePlanParam("otro")).toBeNull();
    expect(parsePlanParam(undefined)).toBeNull();
  });

  it("hasActiveSubscription: active, trialing y past_due dan acceso", () => {
    expect(hasActiveSubscription(me({ plan: "organizer", status: "active" }))).toBe(true);
    expect(hasActiveSubscription(me({ plan: "organizer", status: "trialing" }))).toBe(true);
    expect(hasActiveSubscription(me({ plan: "community_owner", status: "past_due" }))).toBe(true);
    expect(hasActiveSubscription(me({ plan: "organizer", status: "canceled" }))).toBe(false);
    expect(hasActiveSubscription(me({ plan: "none", status: "active" }))).toBe(false);
    expect(hasActiveSubscription(undefined)).toBe(false);
  });

  it("formatPlanPrice quita decimales si el importe es redondo", () => {
    expect(formatPlanPrice(2000, "eur", "es")).toMatch(/^20\s€$/);
    expect(formatPlanPrice(1999, "eur", "es")).toMatch(/19,99/);
  });

  it("checkoutReturnUrls deja el marcador de Stripe sin codificar", () => {
    expect(checkoutReturnUrls("https://panel.test")).toEqual({
      success_url: "https://panel.test/cuenta/suscripcion/gracias?session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "https://panel.test/cuenta/suscripcion",
    });
    expect(portalReturnUrl("https://panel.test")).toBe("https://panel.test/cuenta/suscripcion");
  });
});
