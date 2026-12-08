import { describe, expect, it } from "vitest";

import type { OrgMembershipForArea } from "@/lib/api/types";

import { isNegocioMembership, negocioMenuFor, sectionsForMembership } from "./negocioMenu";

const FORBIDDEN_FOR_BUSINESS = [
  "guardia",
  "familias",
  "seguimiento",
  "programas",
  "reportes",
  "encuestas",
  "personas",
  "comunicaciones",
  "biblioteca",
  "informes",
  "configuracion",
];

describe("negocioMenuFor", () => {
  it("titular ve todas las secciones del negocio", () => {
    expect(negocioMenuFor("titular")).toEqual([
      "inicio",
      "actividades",
      "asistencia",
      "comunidades",
      "equipo",
      "marca",
      "suscripcion",
    ]);
  });

  it("equipo, marca y suscripción son solo del titular", () => {
    for (const role of ["moderador", "dinamizador", "analista", "referente"]) {
      const menu = negocioMenuFor(role);
      expect(menu).not.toContain("equipo");
      expect(menu).not.toContain("marca");
      expect(menu).not.toContain("suscripcion");
    }
  });

  it("analista solo ve las estadísticas; dinamizador y referente no ven comunidades", () => {
    expect(negocioMenuFor("analista")).toEqual(["inicio"]);
    expect(negocioMenuFor("dinamizador")).toEqual(["inicio", "actividades", "asistencia"]);
    expect(negocioMenuFor("referente")).toEqual(["inicio", "actividades", "asistencia"]);
    expect(negocioMenuFor("moderador")).toContain("comunidades");
  });

  it("nunca ofrece lo que es solo de asociación", () => {
    for (const role of ["titular", "moderador", "dinamizador", "analista", "referente"]) {
      for (const item of FORBIDDEN_FOR_BUSINESS) expect(negocioMenuFor(role)).not.toContain(item);
    }
  });

  it("un rol desconocido no ve nada", () => {
    expect(negocioMenuFor("voluntario")).toEqual([]);
  });
});

describe("isNegocioMembership / sectionsForMembership", () => {
  const base = { organization_slug: "x", organization_name: "X", organization_id: 1, role: "titular" } as const;

  it("lee organization_type y cae a org_type", () => {
    expect(isNegocioMembership({ ...base, organization_type: "negocio" } as unknown as OrgMembershipForArea)).toBe(true);
    expect(isNegocioMembership({ ...base, org_type: "negocio" } as unknown as OrgMembershipForArea)).toBe(true);
    expect(isNegocioMembership({ ...base, organization_type: "asociacion" } as unknown as OrgMembershipForArea)).toBe(false);
  });

  it("un negocio usa su menú y una asociación el de entidad", () => {
    const negocio = { ...base, organization_type: "negocio" } as unknown as OrgMembershipForArea;
    const asociacion = { ...base, organization_type: "asociacion" } as unknown as OrgMembershipForArea;
    expect(sectionsForMembership(negocio)).not.toContain("guardia");
    expect(sectionsForMembership(asociacion)).toContain("guardia");
  });
});
