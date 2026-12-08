"use client";

import { useTranslations } from "next-intl";

import { SubscriptionPanel } from "@/components/cuenta/SubscriptionPanel";
import { BusinessForm } from "@/components/negocio/BusinessForm";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { LinkButton } from "@/components/ui/LinkButton";
import { useCreateBusiness } from "@/hooks/useBusiness";
import { useMembershipMe } from "@/hooks/useMemberships";

/**
 * Alta de negocio en dos pasos: 1) datos y marca (`POST /api/businesses/`);
 * 2) elegir tarifa y pagar con el flujo de Redsys de `/cuenta/suscripcion`
 * (`SubscriptionPanel`). Quien ya tiene negocio salta directo al paso 2 (o
 * a su área si ya está activo): una persona solo puede ser titular de un
 * negocio.
 */
export function NegocioAlta() {
  const t = useTranslations("negocio.alta");
  const me = useMembershipMe();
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
    return (
      <Card title={t("step1Title")}>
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

  return (
    <div className="flex flex-col gap-4">
      <Card title={t("step2Title")}>
        <p className="text-[15px] text-text-base">
          {business.active ? t("createdActive", { name: business.name }) : t("created", { name: business.name })}
        </p>
        {business.active ? (
          <div className="mt-3">
            <LinkButton href={`/entidad/${business.slug}`} className="w-full sm:w-auto">
              {t("goToBusiness")}
            </LinkButton>
          </div>
        ) : null}
      </Card>
      {business.active ? null : <SubscriptionPanel initialPlan={null} />}
    </div>
  );
}
