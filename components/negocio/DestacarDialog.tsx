"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useMembershipMe } from "@/hooks/useMemberships";
import { useStartPromotionCheckout, type PromotionError, type PromotionErrorKind } from "@/hooks/usePromotions";
import type { EntityEventRow } from "@/lib/api/types";
import { TERMS_URL, formatPlanPrice, promotionReturnUrls } from "@/lib/memberships/plans";
import { submitRedsysForm } from "@/lib/memberships/redsys";
import { useQueryClient } from "@tanstack/react-query";

/** Un texto propio por cada 409 del contrato y por los demás fallos del checkout. */
const ERROR_KEYS: Record<PromotionErrorKind, string> = {
  negocio_sin_aprobar: "errors.promotion.negocioSinAprobar",
  negocio_inactivo: "errors.promotion.negocioInactivo",
  plan_no_destacable: "errors.promotion.planNoDestacable",
  ya_destacado: "errors.promotion.yaDestacado",
  no_configurado: "errors.promotion.noConfigurado",
  sin_permiso: "errors.promotion.sinPermiso",
  no_encontrado: "errors.promotion.noEncontrado",
  invalido: "errors.promotion.invalido",
  desconocido: "errors.promotion.desconocido",
};

/** Tras estos 409 el estado que vemos ya no es el real: se vuelve a pedir la lista. */
const STALE_AFTER: readonly PromotionErrorKind[] = ["negocio_inactivo", "negocio_sin_aprobar", "plan_no_destacable", "ya_destacado"];

export interface DestacarDialogProps {
  orgId: number | string;
  slug: string;
  /** El plan que se quiere destacar; `null` con el diálogo cerrado. */
  event: EntityEventRow | null;
  onClose: () => void;
}

/**
 * «Destacar» un plan (`NEGOCIOS.md` §6.11): explica qué es —7 días en los que
 * el plan sale primero en la agenda de su municipio—, pide el consentimiento
 * y lleva al pago único por Redsys con el mismo formulario que la
 * suscripción. **Sin cifra de precio**: el contrato no lo expone y no se
 * supone; la pasarela lo muestra antes de confirmar. El error del backend se
 * pinta dentro del diálogo, que solo se cierra al cancelar.
 */
export function DestacarDialog({ orgId, slug, event, onClose }: DestacarDialogProps) {
  const t = useTranslations("negocio.destacar");
  const tAll = useTranslations();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const me = useMembershipMe();
  // Precio y días los manda el backend; sin dato (versión anterior) se cae a textos sin cifra.
  const days = me.data?.promotion_days;
  const priceCents = me.data?.promotion_price_cents;
  const checkout = useStartPromotionCheckout(orgId);
  const [accepted, setAccepted] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [formError, setFormError] = useState(false);
  const titleId = useId();
  const busy = checkout.isPending || redirecting;

  function close() {
    if (busy) return;
    checkout.reset();
    setAccepted(false);
    setFormError(false);
    onClose();
  }

  function pay() {
    if (!event || !accepted || busy) return;
    setFormError(false);
    checkout.mutate(
      { event: event.id, ...promotionReturnUrls(window.location.origin, slug) },
      {
        onSuccess: (data) => {
          if (submitRedsysForm(data?.redsys)) setRedirecting(true);
          else setFormError(true);
        },
        onError: (error: PromotionError) => {
          if (STALE_AFTER.includes(error.kind)) void queryClient.invalidateQueries({ queryKey: ["promotions", String(orgId)] });
        },
      },
    );
  }

  return (
    <Dialog open={event !== null} titleId={titleId} title={t("title")} pending={busy} onClose={close}>
      {event ? (
        <div className="flex flex-col gap-3 text-[15px] text-text-base">
          <p className="font-medium">{t("forPlan", { title: event.title })}</p>
          <p>{days ? t("whatDays", { days }) : t("what")}</p>
          <ul className="list-disc pl-5 text-text-secondary">
            <li>{days ? t("pointDurationDays", { days }) : t("pointDuration")}</li>
            <li>{t("pointFirst")}</li>
            <li>{t("pointLimit")}</li>
            <li>{t("pointOnePayment")}</li>
          </ul>
          <p>
            {priceCents !== undefined
              ? t("priceKnown", { price: formatPlanPrice(priceCents, "eur", locale) })
              : t("price")}
          </p>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              required
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0"
            />
            <span>
              {t("consent")}{" "}
              <a
                href={TERMS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary-700 underline underline-offset-2"
              >
                {tAll("cuenta.suscripcion.plans.consentLink")}
              </a>
            </span>
          </label>
          {checkout.isError ? (
            <p role="alert" className="text-error">
              {checkout.error.detail ?? tAll(ERROR_KEYS[checkout.error.kind])}
            </p>
          ) : null}
          {formError ? (
            <p role="alert" className="text-error">
              {tAll("errors.promotion.desconocido")}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={close} disabled={busy} className="w-full sm:w-auto">
              {t("cancel")}
            </Button>
            <Button type="button" onClick={pay} disabled={!accepted || busy} className="w-full sm:w-auto">
              {busy ? t("redirecting") : t("pay")}
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
