"use client";

import { useLocale, useTranslations } from "next-intl";

import { LinkButton } from "@/components/ui/LinkButton";
import { useMembershipMe } from "@/hooks/useMemberships";
import { isTrialing, trialDaysLeft } from "@/lib/memberships/trial";

/**
 * Aviso con cuenta atrás del periodo de prueba gratuito, para la persona
 * titular (la suscripción es suya). Los días salen de `trial_ends_at` de
 * `GET /api/memberships/me/`, nunca de una cifra fija. Sin prueba en curso
 * no pinta nada.
 */
export function NegocioTrialBanner({ slug }: { slug: string }) {
  const t = useTranslations("negocio.trial");
  const locale = useLocale();
  const me = useMembershipMe();
  const data = me.data;
  if (!data || !isTrialing(data)) return null;
  const days = trialDaysLeft(data.trial_ends_at) ?? 0;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(data.trial_ends_at as string));

  return (
    <div
      role="status"
      className="mb-4 flex flex-col gap-2 rounded-lg border border-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p className="text-[15px] font-semibold text-text-base">{t("title")}</p>
        <p className="text-[15px] text-text-base">{days === 0 ? t("lastDay", { date }) : t("remaining", { count: days, date })}</p>
        <p className="text-sm text-text-secondary">{t("description")}</p>
      </div>
      <LinkButton href={`/entidad/${slug}/suscripcion`} className="w-full sm:w-auto">
        {t("cta")}
      </LinkButton>
    </div>
  );
}
