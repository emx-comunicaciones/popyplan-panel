"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { LinkButton } from "@/components/ui/LinkButton";
import { useMembershipMe } from "@/hooks/useMemberships";
import { hasActiveSubscription } from "@/lib/memberships/plans";

export const POLL_INTERVAL_MS = 2000;
export const POLL_TIMEOUT_MS = 30000;

/**
 * Vuelta del TPV de Redsys (puede venir con `?order=`). El acceso solo lo da la notificación del
 * backend (no el redirect), así que se consulta `/me/` cada 2 s, hasta 30 s,
 * hasta ver la suscripción activa.
 */
export function GraciasPanel() {
  const t = useTranslations("cuenta.suscripcion.gracias");
  const [timedOut, setTimedOut] = useState(false);
  const [done, setDone] = useState(false);
  const meQuery = useMembershipMe({ refetchInterval: done || timedOut ? false : POLL_INTERVAL_MS });
  const active = hasActiveSubscription(meQuery.data);

  useEffect(() => {
    if (active) setDone(true);
  }, [active]);

  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), POLL_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, []);

  const business = meQuery.data?.business ?? null;
  const community = meQuery.data?.plan === "business_plus";

  return (
    <div className="flex flex-col gap-3">
      {active ? (
        <div role="status" className="rounded-lg border border-border bg-white p-4">
          <p className="text-base font-semibold text-text-base">{t("successTitle")}</p>
          <p className="mt-1 text-[15px] text-text-base">
            {community ? t("successCommunity") : t("successBusiness")}
          </p>
        </div>
      ) : timedOut ? (
        <div role="status" className="rounded-lg border border-border bg-white p-4">
          <p className="text-base font-semibold text-text-base">{t("pendingTitle")}</p>
          <p className="mt-1 text-[15px] text-text-base">{t("pendingDescription")}</p>
        </div>
      ) : (
        <p role="status" className="text-[15px] text-text-secondary">
          {t("confirming")}
        </p>
      )}
      {active && business ? (
        <LinkButton href={`/entidad/${business.slug}`} className="w-full sm:w-auto sm:self-start">
          {t("goToBusiness")}
        </LinkButton>
      ) : null}
      <Link
        href="/cuenta/suscripcion"
        className="text-sm font-medium text-primary-700 underline underline-offset-2"
      >
        {t("backToSubscription")}
      </Link>
    </div>
  );
}
