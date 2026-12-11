"use client";

import { useLocale, useTranslations } from "next-intl";

import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { useMembershipMe } from "@/hooks/useMemberships";
import { usePromotions } from "@/hooks/usePromotions";
import type { Promotion, PromotionStatus } from "@/lib/api/types";
import { localeForUseLocale } from "@/lib/i18n/locale";
import { formatPlanPrice } from "@/lib/memberships/plans";

const STATUS_KEYS: Record<PromotionStatus, string> = {
  pending: "negocio.destacar.status.pending",
  scheduled: "negocio.destacar.status.scheduled",
  active: "negocio.destacar.status.active",
  ended: "negocio.destacar.status.ended",
};

const STATUS_TONES: Record<PromotionStatus, BadgeTone> = {
  pending: "neutral",
  scheduled: "info",
  active: "success",
  ended: "neutral",
};

function PromotionRow({ promotion, locale }: { promotion: Promotion; locale: string }) {
  const t = useTranslations("negocio.destacar");
  const tAll = useTranslations();
  const format = (iso: string) => new Date(iso).toLocaleDateString(localeForUseLocale(locale), { dateStyle: "medium" });
  return (
    <li className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 text-[15px] text-text-base">
        <p className="font-medium">{promotion.event_title}</p>
        <p className="text-sm text-text-secondary">
          {promotion.starts_at && promotion.ends_at
            ? t("period", { from: format(promotion.starts_at), to: format(promotion.ends_at) })
            : promotion.status === "pending"
              ? t("pendingHint")
              : "—"}
        </p>
        <p className="text-xs text-text-secondary">
          {t("amount", { amount: formatPlanPrice(promotion.amount_cents, "eur", locale), order: promotion.order })}
        </p>
      </div>
      <Badge tone={STATUS_TONES[promotion.status]} className="self-start sm:self-center">
        {tAll(STATUS_KEYS[promotion.status])}
      </Badge>
    </li>
  );
}

/**
 * «Planes destacados» del negocio (`GET panel/negocio/{org}/promotions/`):
 * qué es, la lista de sus promociones con su estado y, al volver del banco
 * (`?order=`), el aviso de que **solo la notificación firmada de Redsys
 * activa** la promoción (se sondea la lista unos segundos). Solo la persona
 * titular; el cobro de cada una sale también en «Cobros y facturas».
 */
export function PlanesDestacados({ orgId, returnedOrder }: { orgId: number | string; returnedOrder?: string | null }) {
  const t = useTranslations("negocio.destacar");
  const locale = useLocale();
  const promotions = usePromotions(orgId, true, Boolean(returnedOrder));
  const days = useMembershipMe().data?.promotion_days;
  const returned = returnedOrder ? promotions.data?.find((promotion) => promotion.order === returnedOrder) : undefined;

  return (
    <Card title={t("sectionTitle")}>
      <div className="flex flex-col gap-3">
        <p className="text-[15px] text-text-base">{days ? t("sectionIntroDays", { days }) : t("sectionIntro")}</p>
        {returnedOrder ? (
          <p role="status" className="rounded-md bg-primary-100/50 p-3 text-[15px] text-text-base">
            {returned && (returned.status === "active" || returned.status === "scheduled")
              ? t("returnedConfirmed")
              : t("returnedPending")}
          </p>
        ) : null}
        {promotions.isPending ? (
          <p className="text-[15px] text-text-secondary">{t("loading")}</p>
        ) : promotions.isError ? (
          <p role="alert" className="text-[15px] text-error">
            {t("loadError")}
          </p>
        ) : promotions.data.length === 0 ? (
          <p className="text-[15px] text-text-secondary">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-light">
            {promotions.data.map((promotion) => (
              <PromotionRow key={promotion.id} promotion={promotion} locale={locale} />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
