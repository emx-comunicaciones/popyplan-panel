"use client";

import { useLocale, useTranslations } from "next-intl";

import { SubscriptionPanel } from "@/components/cuenta/SubscriptionPanel";
import { BusinessForm } from "@/components/negocio/BusinessForm";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { LinkButton } from "@/components/ui/LinkButton";
import { useCreateBusiness } from "@/hooks/useBusiness";
import { useMembershipMe, useMembershipPlans } from "@/hooks/useMemberships";
import { FALLBACK_PLANS, formatPlanPrice, trialDaysOf } from "@/lib/memberships/plans";
import { isTrialing, trialDaysLeft } from "@/lib/memberships/trial";

/**
 * Alta de negocio en dos pasos: 1) datos y marca (`POST /api/businesses/`);
 * 2) elegir tarifa y pagar con el flujo de Redsys de `/cuenta/suscripcion`
 * (`SubscriptionPanel`). Quien ya tiene negocio salta directo al paso 2 (o
 * a su área si ya está activo): una persona solo puede ser titular de un
 * negocio. El alta explica el periodo de prueba gratuito: antes de crear, sin
 * cifras (la duración es del backend y no se conoce hasta que existe);
 * después, los días que quedan según `trial_ends_at`. El precio de «desde»
 * sale de `GET /api/memberships/plans/`.
 */
export function NegocioAlta() {
  const t = useTranslations("negocio.alta");
  const locale = useLocale();
  const me = useMembershipMe();
  const plans = useMembershipPlans();
  const create = useCreateBusiness();

  if (me.isPending) return <p className="text-[15px] text-text-secondary">{t("loading")}</p>;
  if (me.isError) {
    return (
      <ErrorState
        title={t("loadError")}
        action={
          <Button variant="secondary" onClick={() => me.refetch()} className="mt-2">
            {t("retry")}
          </Button>
        }
      />
    );
  }

  const business = me.data?.business ?? null;
  if (me.data?.exempt) {
    return (
      <Card title={t("exemptTitle")}>
        <p className="text-[15px] text-text-base">{t("exemptDescription")}</p>
      </Card>
    );
  }

  if (!business) {
    const priced = plans.data && plans.data.length > 0 ? plans.data : FALLBACK_PLANS;
    // Los días de prueba los manda el backend; sin dato (backend anterior) el texto no cita cifra.
    const trialAnnounced = trialDaysOf(plans.data);
    const cheapest = priced.reduce((min, plan) => (plan.price_cents < min.price_cents ? plan : min), priced[0]);
    return (
      <Card title={t("step1Title")}>
        <div className="mb-3 rounded-md bg-primary-100/50 p-3">
          {trialAnnounced === 0 ? (
            <>
              <p className="text-[15px] font-medium text-text-base">{t("noTrialTitle")}</p>
              <p className="mt-1 text-[15px] text-text-base">{t("noTrialBody")}</p>
            </>
          ) : (
            <>
              <p className="text-[15px] font-medium text-text-base">
                {trialAnnounced === null ? t("trialTitle") : t("trialTitleDays", { days: trialAnnounced })}
              </p>
              <p className="mt-1 text-[15px] text-text-base">
                {trialAnnounced === null ? t("trialBody") : t("trialBodyDays", { days: trialAnnounced })}
              </p>
            </>
          )}
          <p className="mt-1 text-sm text-text-secondary">
            {t("trialPrice", { price: formatPlanPrice(cheapest.price_cents, cheapest.currency, locale) })}
          </p>
        </div>
        <BusinessForm
          mode="create"
          pending={create.isPending}
          error={create.error}
          submitLabel={t("createButton")}
          onSubmit={(fields) => create.mutate(fields)}
        />
      </Card>
    );
  }

  const trialDays = isTrialing(me.data) ? trialDaysLeft(me.data?.trial_ends_at) : null;
  const trialDate = me.data?.trial_ends_at
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(me.data.trial_ends_at))
    : "";

  return (
    <div className="flex flex-col gap-4">
      <Card title={t("step2Title")}>
        <p className="text-[15px] text-text-base">
          {business.active ? t("createdActive", { name: business.name }) : t("created", { name: business.name })}
        </p>
        {trialDays !== null ? (
          <p role="status" className="mt-2 text-[15px] text-text-base">
            {trialDays === 0 ? t("trialLastDay", { date: trialDate }) : t("trialRemaining", { count: trialDays, date: trialDate })}
          </p>
        ) : null}
        {business.active ? (
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <LinkButton href={`/entidad/${business.slug}`} className="w-full sm:w-auto">
              {t("goToBusiness")}
            </LinkButton>
            {trialDays !== null ? (
              <LinkButton href={`/entidad/${business.slug}/suscripcion`} variant="secondary" className="w-full sm:w-auto">
                {t("chooseNow")}
              </LinkButton>
            ) : null}
          </div>
        ) : null}
      </Card>
      {business.active ? null : <SubscriptionPanel initialPlan={null} />}
    </div>
  );
}
