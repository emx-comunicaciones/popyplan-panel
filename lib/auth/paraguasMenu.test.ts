import { describe, expect, it } from "vitest";

import { paraguasMenuFor } from "./paraguasMenu";

describe("paraguasMenuFor", () => {
  // Literales, no `[...PARAGUAS_MENU_ITEMS]`: con la constante, añadir una
  // sección al menú del paraguas dejaría estos casos en verde sin que
  // nadie hubiera decidido que ese rol la ve.
  it("el titular ve las siete secciones, con Perfil público y Equipo", () => {
    expect(paraguasMenuFor("titular")).toEqual([
      "inicio",
      "territorio",
      "red-financiada",
      "actividades",
      "informes",
      "perfil",
      "equipo",
    ]);
  });

  it("el moderador ve las cinco de siempre: Perfil público y Equipo piden el permiso equipo", () => {
    expect(paraguasMenuFor("moderador")).toEqual(["inicio", "territorio", "red-financiada", "actividades", "informes"]);
  });

  it("analista no publica actividades: ve todo salvo Actividades", () => {
    expect(paraguasMenuFor("analista")).toEqual(["inicio", "territorio", "red-financiada", "informes"]);
  });

  it("dinamizador y referente ven Actividades pero no Informes (no exportan)", () => {
    for (const role of ["dinamizador", "referente"]) {
      expect(paraguasMenuFor(role)).toEqual(["inicio", "territorio", "red-financiada", "actividades"]);
    }
  });

  it("un rol desconocido no ve ninguna sección", () => {
    expect(paraguasMenuFor("voluntario")).toEqual([]);
  });
});
