"use client";

import { useLocale, useTranslations } from "next-intl";

import { ComunidadesPanel } from "@/components/entidad/ComunidadesPanel";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/LinkButton";
import { useMembershipMe, useMembershipPlans } from "@/hooks/useMemberships";
import { FALLBACK_PLANS, formatPlanPrice, planIncludesCommunities } from "@/lib/memberships/plans";

export interface NegocioComunidadesProps {
  orgId: number | string;
  slug: string;
  canManage: boolean;
}

/**
 * Comunidades con la marca del negocio: solo con el plan `business_plus`
 * (50 €/mes). El titular con el plan básico (o sin suscripción) ve una
 * tarjeta para subir de tarifa en vez de la lista; el resto del equipo, que
 * no ve el plan, ve el panel y, si el backend rechaza, su mensaje.
 */
export function NegocioComunidades({ orgId, slug, canManage }: NegocioComunidadesProps) {
  const t = useTranslations("negocio.comunidades");
  const locale = useLocale();
  const me = useMembershipMe();
  const plans = useMembershipPlans();
  const business = me.data?.business;

  if (me.isPending) return <p className="text-[15px] text-text-secondary">{t("loading")}</p>;

  if (business && business.slug === slug && !planIncludesCommunities(business.plan)) {
    const plus = (plans.data && plans.data.length > 0 ? plans.data : FALLBACK_PLANS).find(
      (plan) => plan.code === "business_plus",
    );
    return (
      <Card title={t("upgradeTitle")}>
        <div className="flex flex-col gap-3">
          <p className="text-[15px] text-text-base">{t("upgradeDescription")}</p>
          {plus ? (
            <p className="text-[15px] text-text-base">
              {t("upgradePrice", { price: formatPlanPrice(plus.price_cents, plus.currency, locale) })}
            </p>
          ) : null}
          <LinkButton href={`/entidad/${slug}/suscripcion`} className="w-full sm:w-auto sm:self-start">
            {t("upgradeCta")}
          </LinkButton>
        </div>
      </Card>
    );
  }

  return <ComunidadesPanel orgId={orgId} canManage={canManage} />;
}
