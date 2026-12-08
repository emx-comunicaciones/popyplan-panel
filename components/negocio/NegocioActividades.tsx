"use client";

import { ActividadesTable } from "@/components/entidad/ActividadesTable";
import { useMembershipMe } from "@/hooks/useMemberships";
import type { EventAudience } from "@/lib/api/types";
import { planIncludesCommunities } from "@/lib/memberships/plans";

export interface NegocioActividadesProps {
  orgId: number | string;
  slug: string;
  canManage: boolean;
}

/**
 * Actividades de un negocio: la misma tabla y formulario que las de una
 * entidad, con dos diferencias. Un negocio no tiene «solo la entidad» como
 * espacio, y publicar en una comunidad suya exige el plan `business_plus`:
 * si el titular sabemos que tiene el plan básico, el formulario no la ofrece.
 * Para el resto del equipo (que no ve el plan) se ofrece y, si el backend
 * rechaza (403 `subscription_required`), su mensaje sale literal.
 */
export function NegocioActividades({ orgId, slug, canManage }: NegocioActividadesProps) {
  const me = useMembershipMe();
  const business = me.data?.business;
  const knownBasic =
    business && business.slug === slug && !planIncludesCommunities(business.plan);
  const audiences: readonly EventAudience[] = knownBasic ? ["anyone"] : ["anyone", "community"];
  return (
    <ActividadesTable orgId={orgId} slug={slug} canOpenAttendance canManage={canManage} audiences={audiences} />
  );
}
