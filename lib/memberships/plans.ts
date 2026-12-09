/**
 * Reglas de suscripción compartidas por las pantallas de `/cuenta/suscripcion`.
 * El precio real sale de `GET /api/memberships/plans/`; estos valores son
 * solo el respaldo si esa llamada falla (contrato: 20 €/mes y 50 €/mes).
 */
import type { MembershipMe, MembershipPlan, MembershipPlanCode } from "@/lib/api/types";

/** Condiciones de contratación (suscripción y plan destacado). */
export const TERMS_URL = "https://popyplan.com/terms";

export const PLAN_CODES: readonly MembershipPlanCode[] = ["business", "business_plus"];

export const FALLBACK_PLANS: MembershipPlan[] = [
  {
    code: "business",
    price_cents: 2000,
    currency: "eur",
    interval: "month",
    tax_included: true,
    includes: ["publish_as_business", "business_stats"],
  },
  {
    code: "business_plus",
    price_cents: 5000,
    currency: "eur",
    interval: "month",
    tax_included: true,
    includes: ["publish_as_business", "business_stats", "business_communities"],
  },
];

/** `?plan=` válido o `null`; cualquier otro valor se ignora. */
export function parsePlanParam(value: string | string[] | null | undefined): MembershipPlanCode | null {
  const single = Array.isArray(value) ? value[0] : value;
  return (PLAN_CODES as readonly string[]).includes(single ?? "") ? (single as MembershipPlanCode) : null;
}

/** Estados que dan acceso (contrato: `active`, `trialing`, `past_due`). */
const ACCESS_STATUSES = new Set(["active", "trialing", "past_due"]);

/** ¿Incluye el plan las comunidades con la marca del negocio? */
export function planIncludesCommunities(plan: string | null | undefined): boolean {
  return plan === "business_plus";
}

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

/** URLs de vuelta del TPV; el backend añade `?order=` a `success_url`. */
export function checkoutReturnUrls(origin: string) {
  return {
    success_url: `${origin}/cuenta/suscripcion/gracias`,
    cancel_url: `${origin}/cuenta/suscripcion`,
  };
}

/**
 * Días de prueba que anuncia el backend (`trial_days` de cada plan de
 * `GET /memberships/plans/`, `MEMBERSHIP_TRIAL_DAYS`): el panel nunca los fija.
 * `null` si el backend no los manda (versión anterior) o la llamada falló; `0`
 * si la prueba está apagada.
 */
export function trialDaysOf(plans: readonly MembershipPlan[] | undefined): number | null {
  const values = (plans ?? []).map((plan) => plan.trial_days).filter((days): days is number => typeof days === "number");
  return values.length > 0 ? Math.max(...values) : null;
}

/**
 * URLs de vuelta del TPV para un plan destacado: la lista de actividades del
 * negocio. El backend añade `?order=` a `success_url`; la promoción solo se
 * activa con la notificación firmada, nunca por esta página.
 */
export function promotionReturnUrls(origin: string, slug: string) {
  const back = `${origin}/entidad/${slug}/actividades`;
  return { successUrl: back, cancelUrl: back };
}
