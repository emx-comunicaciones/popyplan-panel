"use client";

import { useLocale, useTranslations } from "next-intl";

import { ComunidadesPanel } from "@/components/entidad/ComunidadesPanel";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/LinkButton";
import { useMembershipPlans } from "@/hooks/useMemberships";
import { FALLBACK_PLANS, formatPlanPrice } from "@/lib/memberships/plans";

export interface NegocioComunidadesProps {
  orgId: number | string;
  slug: string;
  canManage: boolean;
  /** `business_plan` de la membresía (visible para todo el equipo); `null`/ausente = desconocido. */
  plan?: string | null;
  /** Solo la persona titular gestiona la suscripción: a ella se le ofrece el botón. */
  isOwner?: boolean;
  /** `business_review === "suspended"` de la membresía (visible para todo el equipo). */
  suspended?: boolean;
}

/**
 * Comunidades con la marca del negocio: solo con el plan `business_plus`
 * (50 €/mes). El titular con el plan básico (o sin suscripción) ve una
 * tarjeta para subir de tarifa en vez de la lista; el resto del equipo, que
 * no ve el plan, ve el panel y, si el backend rechaza, su mensaje. Con el
 * negocio suspendido por la plataforma no se ofrece crear ni editar.
 */
export function NegocioComunidades({ orgId, slug, canManage, plan, isOwner = false, suspended = false }: NegocioComunidadesProps) {
  const t = useTranslations("negocio.comunidades");
  const locale = useLocale();
  const plans = useMembershipPlans();
  // Solo el plan básico las bloquea: con `none` (cobro apagado) o inactivo manda el aviso de estado.
  if (plan === "business") {
    const plusPlan = (plans.data && plans.data.length > 0 ? plans.data : FALLBACK_PLANS).find(
      (candidate) => candidate.code === "business_plus",
    );
    return (
      <Card title={t("upgradeTitle")}>
        <div className="flex flex-col gap-3">
          <p className="text-[15px] text-text-base">{t("upgradeDescription")}</p>
          {plusPlan ? (
            <p className="text-[15px] text-text-base">
              {t("upgradePrice", { price: formatPlanPrice(plusPlan.price_cents, plusPlan.currency, locale) })}
            </p>
          ) : null}
          {isOwner ? (
            <LinkButton href={`/entidad/${slug}/suscripcion`} className="w-full sm:w-auto sm:self-start">
              {t("upgradeCta")}
            </LinkButton>
          ) : (
            <p className="text-[15px] text-text-secondary">{t("upgradeOwnerOnly")}</p>
          )}
        </div>
      </Card>
    );
  }

  return <ComunidadesPanel orgId={orgId} canManage={canManage && !suspended} />;
}
