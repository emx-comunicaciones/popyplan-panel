/**
 * Menú del área de un negocio (`Organization.org_type === 'negocio'`,
 * `popyplan/docs/NEGOCIOS.md`). Reutiliza `/entidad/[slug]` pero con
 * secciones propias: Inicio (estadísticas), Actividades, Asistencia,
 * Comunidades (solo con el plan `business_plus`; sin él, la página
 * enseña cómo subir de tarifa), Equipo, Marca y datos, y Suscripción.
 *
 * Nada de lo que es solo de asociación: Guardia, Familias, Seguimiento,
 * Programas, Reportes, Encuestas, Comunicaciones, Biblioteca, Personas,
 * Informes ni Configuración. Qué ve cada rol sale de la matriz real del
 * backend (`entities/permissions.py`): `ver_panel` (los cinco roles) para
 * las estadísticas, `publicar_actividades` (titular, moderador,
 * dinamizador, referente) para actividades y asistencia, y solo el
 * titular para equipo, marca y suscripción (la suscripción es suya).
 */
import type { OrgMembershipForArea } from "@/lib/api/types";

import { isEntidadPanelRole } from "./area";
import { entidadMenuFor, type EntidadMenuContext } from "./entidadMenu";

export const NEGOCIO_MENU_ITEMS = [
  "inicio",
  "actividades",
  "asistencia",
  "comunidades",
  "equipo",
  "marca",
  "suscripcion",
] as const;

export type NegocioMenuItem = (typeof NEGOCIO_MENU_ITEMS)[number];

/** Claves de `messages/*.json::menu.negocio.*` (mapa explícito, sin concatenar). */
export const NEGOCIO_MENU_LABELS: Record<NegocioMenuItem, string> = {
  inicio: "menu.negocio.inicio",
  actividades: "menu.negocio.actividades",
  asistencia: "menu.negocio.asistencia",
  comunidades: "menu.negocio.comunidades",
  equipo: "menu.negocio.equipo",
  marca: "menu.negocio.marca",
  suscripcion: "menu.negocio.suscripcion",
};

/** ¿La membresía es de un negocio? (`organization_type`, con `org_type` de respaldo.) */
export function isNegocioMembership(membership: OrgMembershipForArea): boolean {
  return (membership.organization_type ?? membership.org_type) === "negocio";
}

export function negocioMenuFor(role: string): NegocioMenuItem[] {
  if (!isEntidadPanelRole(role)) return [];
  switch (role) {
    case "titular":
      return [...NEGOCIO_MENU_ITEMS];
    case "moderador":
      return ["inicio", "actividades", "asistencia", "comunidades"];
    case "dinamizador":
    case "referente":
      return ["inicio", "actividades", "asistencia"];
    case "analista":
      return ["inicio"];
  }
}

/**
 * Secciones que la membresía puede abrir: el menú de negocio para un
 * negocio y el de entidad (`entidadMenuFor`) para el resto. Los gates de
 * las páginas compartidas (Actividades, Asistencia, Comunidades) usan esto
 * en vez de llamar a `entidadMenuFor` a secas.
 */
export function sectionsForMembership(
  membership: OrgMembershipForArea,
  context?: EntidadMenuContext,
): string[] {
  return isNegocioMembership(membership)
    ? negocioMenuFor(membership.role)
    : entidadMenuFor(membership.role, context);
}
