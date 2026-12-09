"use client";

import { ActividadesTable } from "@/components/entidad/ActividadesTable";
import { useBusinessReview } from "@/hooks/useBusiness";
import type { EventAudience } from "@/lib/api/types";

export interface NegocioActividadesProps {
  orgId: number | string;
  slug: string;
  canManage: boolean;
  /** `business_plan` de la membresía (visible para todo el equipo). */
  plan?: string | null;
  /** La persona titular es la única que puede leer la revisión del negocio (`business_review`). */
  isOwner?: boolean;
}

/**
 * Actividades de un negocio: la misma tabla y formulario que las de una
 * entidad, salvo que un negocio no tiene «solo la entidad» como espacio y
 * publicar en una comunidad suya exige el plan `business_plus`: con otro plan
 * `business`, el formulario no ofrece la comunidad. Con el negocio
 * **suspendido** por la plataforma no se ofrece publicar ni editar nada
 * (el backend responde 403 `business_suspended`).
 */
export function NegocioActividades({ orgId, slug, canManage, plan, isOwner = false }: NegocioActividadesProps) {
  const review = useBusinessReview(isOwner);
  // Solo el plan básico bloquea las comunidades (con `none` y cobro apagado el servidor las deja).
  const knownWithoutCommunities = plan === "business";
  const audiences: readonly EventAudience[] = knownWithoutCommunities ? ["anyone"] : ["anyone", "community"];
  return (
    <ActividadesTable orgId={orgId} slug={slug} canOpenAttendance canManage={canManage && !review.suspended} audiences={audiences} />
  );
}
