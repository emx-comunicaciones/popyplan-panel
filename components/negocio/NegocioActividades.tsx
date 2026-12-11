"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { ActividadesTable } from "@/components/entidad/ActividadesTable";
import { DestacarDialog } from "@/components/negocio/DestacarDialog";
import { PlanesDestacados } from "@/components/negocio/PlanesDestacados";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { usePromotions } from "@/hooks/usePromotions";
import type { EntityEventRow, EventAudience, Promotion } from "@/lib/api/types";

export interface NegocioActividadesProps {
  orgId: number | string;
  slug: string;
  canManage: boolean;
  /** `business_plan` de la membresía (visible para todo el equipo). */
  plan?: string | null;
  /** `business_review === "suspended"` de la membresía (visible para todo el equipo). */
  suspended?: boolean;
  /**
   * La persona titular de un negocio **activo y aprobado** (`business_active` y
   * `business_review === "approved"` de la membresía): la única que puede
   * «Destacar» un plan (`NEGOCIOS.md` §6.11, 409 en cualquier otro caso).
   */
  canPromote?: boolean;
  /** La persona titular con el negocio aún sin aprobar (`pending`): se le explica por qué no puede destacar. */
  awaitingApproval?: boolean;
  /** `?order=` con el que el banco devuelve al panel tras pagar un plan destacado. */
  returnedOrder?: string | null;
}

/** Una promoción pagada y vigente o por empezar: el plan ya no se puede volver a destacar (409 `promotion_active`). */
function isHighlighted(promotions: readonly Promotion[] | undefined, eventId: string): boolean {
  return (promotions ?? []).some(
    (promotion) => promotion.event === eventId && (promotion.status === "active" || promotion.status === "scheduled"),
  );
}

/** Un plan se puede destacar si está programado, es futuro y abierto a cualquiera (`event_not_promotable` en otro caso). */
function isPromotable(event: EntityEventRow): boolean {
  return event.status === "scheduled" && event.audience === "anyone" && new Date(event.starts_at).getTime() > Date.now();
}

/**
 * Actividades de un negocio: la misma tabla y formulario que las de una
 * entidad, salvo que un negocio no tiene «solo la entidad» como espacio y
 * publicar en una comunidad suya exige el plan `business_plus`: con otro plan
 * `business`, el formulario no ofrece la comunidad. Con el negocio
 * **suspendido** por la plataforma no se ofrece publicar ni editar nada
 * (el backend responde 403 `business_suspended`).
 *
 * La persona titular de un negocio activo y aprobado ve además «Destacar» en
 * cada plan futuro y abierto, y la lista de sus planes destacados debajo.
 */
export function NegocioActividades({
  orgId,
  slug,
  canManage,
  plan,
  suspended = false,
  canPromote = false,
  awaitingApproval = false,
  returnedOrder = null,
}: NegocioActividadesProps) {
  const t = useTranslations("negocio.destacar");
  const [promoting, setPromoting] = useState<EntityEventRow | null>(null);
  const promotions = usePromotions(orgId, canPromote);
  // Solo el plan básico bloquea las comunidades (con `none` y cobro apagado el servidor las deja).
  const knownWithoutCommunities = plan === "business";
  const audiences: readonly EventAudience[] = knownWithoutCommunities ? ["anyone"] : ["anyone", "community"];

  return (
    <div className="flex flex-col gap-4">
      {awaitingApproval ? (
        <p role="status" className="rounded-lg border border-border bg-white p-3 text-[15px] text-text-base">
          {t("awaitingApproval")}
        </p>
      ) : null}
      <ActividadesTable
        orgId={orgId}
        slug={slug}
        canOpenAttendance
        canManage={canManage && !suspended}
        audiences={audiences}
        renderRowAction={
          canPromote
            ? (event) =>
                isHighlighted(promotions.data, event.id) ? (
                  <Badge tone="success" className="self-center">
                    {t("highlighted")}
                  </Badge>
                ) : isPromotable(event) ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setPromoting(event)}
                    aria-label={t("actionAria", { title: event.title })}
                  >
                    {t("action")}
                  </Button>
                ) : null
            : undefined
        }
      />
      {canPromote ? (
        <>
          <PlanesDestacados orgId={orgId} returnedOrder={returnedOrder} />
          <DestacarDialog orgId={orgId} slug={slug} event={promoting} onClose={() => setPromoting(null)} />
        </>
      ) : null}
    </div>
  );
}
