"use client";

import { useTranslations } from "next-intl";

import { LinkButton } from "@/components/ui/LinkButton";
import { useBusinessReview } from "@/hooks/useBusiness";

/**
 * Aviso del área de un negocio sin suscripción activa. El estado sale de la
 * membresía (`business_active`), así que lo ve todo el equipo; el botón a la
 * suscripción solo lo ofrece a quien puede gestionarla (la persona titular).
 *
 * Si la plataforma ha **suspendido** el negocio (`business_review`,
 * `NEGOCIOS.md` §6.5) el aviso cambia: no hay suscripción que arregle una
 * suspensión, así que no ofrece ninguna acción de publicar ni de pagar, y
 * pinta el motivo si el backend lo manda. Solo la persona titular puede leer
 * la ficha donde viaja la revisión; el resto del equipo ve el aviso de
 * siempre.
 */
export function NegocioStatusBanner({ slug, canManage }: { slug: string; canManage: boolean }) {
  const t = useTranslations("negocio.inactive");
  const tSuspended = useTranslations("negocio.suspended");
  const review = useBusinessReview(canManage);

  // Sin saber aún si está suspendido no se enseña el aviso de suscripción: parpadearía un botón de pago.
  if (review.loading) return null;

  if (review.suspended) {
    return (
      <div role="alert" className="mb-4 rounded-lg border border-error bg-white p-3">
        <p className="text-[15px] font-semibold text-error">{tSuspended("title")}</p>
        <p className="text-[15px] text-text-base">{tSuspended("description")}</p>
        {review.reason ? (
          <p className="mt-1 text-[15px] text-text-base">{tSuspended("reason", { reason: review.reason })}</p>
        ) : null}
        <p className="mt-1 text-sm text-text-secondary">{tSuspended("contact")}</p>
      </div>
    );
  }

  return (
    <div role="status" className="mb-4 flex flex-col gap-2 rounded-lg border border-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-[15px] font-semibold text-text-base">{t("title")}</p>
        <p className="text-[15px] text-text-base">{canManage ? t("description") : t("descriptionTeam")}</p>
      </div>
      {canManage ? (
        <LinkButton href={`/entidad/${slug}/suscripcion`} className="w-full sm:w-auto">
          {t("cta")}
        </LinkButton>
      ) : null}
    </div>
  );
}
