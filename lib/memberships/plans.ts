/**
 * Reglas de suscripción compartidas por las pantallas de `/cuenta/suscripcion`.
 * El precio real sale de `GET /api/memberships/plans/`; estos valores son
 * solo el respaldo si esa llamada falla (contrato: 20 €/mes y 50 €/mes).
 */
import type { MembershipMe, MembershipPlan, MembershipPlanCode } from "@/lib/api/types";

export const PLAN_CODES: readonly MembershipPlanCode[] = ["organizer", "community_owner"];

export const FALLBACK_PLANS: MembershipPlan[] = [
  {
    code: "organizer",
    price_cents: 2000,
    currency: "eur",
    interval: "month",
    tax_included: true,
    includes: ["create_events"],
  },
  {
    code: "community_owner",
    price_cents: 5000,
    currency: "eur",
    interval: "month",
    tax_included: true,
    includes: ["create_events", "own_community"],
  },
];

/** `?plan=` válido o `null`; cualquier otro valor se ignora. */
export function parsePlanParam(value: string | string[] | null | undefined): MembershipPlanCode | null {
  const single = Array.isArray(value) ? value[0] : value;
  return (PLAN_CODES as readonly string[]).includes(single ?? "") ? (single as MembershipPlanCode) : null;
}

/** Estados que dan acceso (contrato: `active`, `trialing`, `past_due`). */
const ACCESS_STATUSES = new Set(["active", "trialing", "past_due"]);

export function hasActiveSubscription(me: MembershipMe | undefined): boolean {
  return !!me && me.plan !== "none" && ACCESS_STATUSES.has(me.status);
}

/** Importe en el idioma del panel, sin decimales si es redondo (`20 €`). */
export function formatPlanPrice(priceCents: number, currency: string, locale: string): string {
  const whole = priceCents % 100 === 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(priceCents / 100);
}

/**
 * URLs de vuelta de Stripe. `{CHECKOUT_SESSION_ID}` es un marcador literal
 * que rellena Stripe: se manda sin codificar (va en el cuerpo JSON).
 */
export function checkoutReturnUrls(origin: string) {
  return {
    success_url: `${origin}/cuenta/suscripcion/gracias?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/cuenta/suscripcion`,
  };
}

export function portalReturnUrl(origin: string): string {
  return `${origin}/cuenta/suscripcion`;
}
