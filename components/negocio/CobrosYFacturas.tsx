"use client";

import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useDownloadChargeInvoice, useMyCharges } from "@/hooks/useMemberships";
import type { MembershipCharge } from "@/lib/api/types";
import { formatPlanPrice } from "@/lib/memberships/plans";

/** Tipos de cobro del contrato (`initial|renewal|upgrade|promotion`), con reserva a un texto neutro. */
const KIND_KEYS: Record<string, string> = {
  initial: "negocio.cobros.kind.initial",
  renewal: "negocio.cobros.kind.renewal",
  upgrade: "negocio.cobros.kind.upgrade",
  promotion: "negocio.cobros.kind.promotion",
};

const PLAN_KEYS: Record<string, string> = {
  business: "cuenta.suscripcion.plans.business.name",
  business_plus: "cuenta.suscripcion.plans.business_plus.name",
};

function ChargeRow({ charge, locale }: { charge: MembershipCharge; locale: string }) {
  const t = useTranslations();
  const download = useDownloadChargeInvoice();
  const date = charge.processed_at
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(charge.processed_at))
    : "—";
  const total = formatPlanPrice(charge.amount_cents, "eur", locale);
  // Un cobro de «plan destacado» no lleva tarifa (`plan` vacío): se distingue por su tipo y dice qué actividad destacó.
  const planLabel =
    charge.kind === "promotion"
      ? charge.event
        ? t("negocio.cobros.promotionFor", { title: charge.event.title })
        : null
      : PLAN_KEYS[charge.plan]
        ? t(PLAN_KEYS[charge.plan])
        : charge.plan;

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 text-[15px] text-text-base">
        <p className="font-medium">
          {date} · {KIND_KEYS[charge.kind] ? t(KIND_KEYS[charge.kind]) : t("negocio.cobros.kind.other")}
        </p>
        {planLabel ? <p className="text-text-secondary">{planLabel}</p> : null}
        <p className="text-sm text-text-secondary">
          {t("negocio.cobros.breakdown", {
            base: formatPlanPrice(charge.base_cents, "eur", locale),
            vat: formatPlanPrice(charge.vat_cents, "eur", locale),
            total,
          })}
        </p>
      </div>
      <div className="flex flex-col gap-1 sm:items-end">
        {charge.has_invoice ? (
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={download.isPending}
              onClick={() =>
                download.mutate({
                  chargeId: charge.id,
                  fallbackName: `factura-${charge.invoice_number || charge.order}.pdf`,
                })
              }
              aria-label={t("negocio.cobros.downloadAria", { number: charge.invoice_number || charge.order })}
            >
              {download.isPending ? t("negocio.cobros.downloading") : t("negocio.cobros.download")}
            </Button>
            {charge.invoice_number ? (
              <p className="text-xs text-text-secondary">{t("negocio.cobros.invoiceNumber", { number: charge.invoice_number })}</p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-text-secondary">{t("negocio.cobros.invoiceSoon")}</p>
        )}
        {download.isError ? (
          <p role="alert" className="text-xs text-error">
            {t("negocio.cobros.downloadError")}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Cobros pagados de la suscripción (`GET /api/memberships/charges/`) con
 * base, IVA y total, y su factura: descarga cuando la plataforma ya la ha
 * adjuntado (`has_invoice`) y, mientras no, el aviso de que estará aquí.
 * El sistema no genera facturas: las emite la plataforma fuera.
 */
export function CobrosYFacturas() {
  const t = useTranslations("negocio.cobros");
  const locale = useLocale();
  const charges = useMyCharges();

  return (
    <Card title={t("title")}>
      {charges.isPending ? (
        <p className="text-[15px] text-text-secondary">{t("loading")}</p>
      ) : charges.isError ? (
        <p role="alert" className="text-[15px] text-error">
          {t("loadError")}
        </p>
      ) : charges.data.length === 0 ? (
        <p className="text-[15px] text-text-secondary">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border-light">
          {charges.data.map((charge) => (
            <ChargeRow key={charge.id} charge={charge} locale={locale} />
          ))}
        </ul>
      )}
    </Card>
  );
}
