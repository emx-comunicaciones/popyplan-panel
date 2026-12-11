/**
 * Cuenta atrás del periodo de prueba (`MembershipMe.trial_ends_at`, que
 * pone el backend con `MEMBERSHIP_TRIAL_DAYS`): el panel nunca fija la
 * duración, solo cuenta los días que quedan hasta esa fecha.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/** Días enteros que quedan (redondeo hacia arriba, mínimo 0), o `null` si no hay prueba o la fecha no vale. */
export function trialDaysLeft(trialEndsAt: string | null | undefined, now: Date = new Date()): number | null {
  if (!trialEndsAt) return null;
  const end = new Date(trialEndsAt).getTime();
  if (Number.isNaN(end)) return null;
  return Math.max(0, Math.ceil((end - now.getTime()) / DAY_MS));
}

/** ¿Hay una prueba en curso? (`status: 'trialing'` con fecha de fin válida.) */
export function isTrialing(me: { status?: string; trial_ends_at?: string | null } | null | undefined): boolean {
  return me?.status === "trialing" && trialDaysLeft(me.trial_ends_at) !== null;
}
