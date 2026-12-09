import { describe, expect, it } from "vitest";

import { isAdultBirthDate, latestAdultBirthDate } from "./adult";

describe("mayoría de edad del registro", () => {
  const today = new Date(2026, 11, 9); // 9 dic 2026

  it("la última fecha válida es hoy hace 18 años", () => {
    expect(latestAdultBirthDate(today)).toBe("2008-12-09");
  });

  it("cumplir 18 hoy ya vale; mañana no", () => {
    expect(isAdultBirthDate("2008-12-09", today)).toBe(true);
    expect(isAdultBirthDate("2008-12-10", today)).toBe(false);
  });

  it("un 29 de febrero cuenta como 28", () => {
    const leap = new Date(2028, 1, 29);
    expect(latestAdultBirthDate(leap)).toBe("2010-02-28");
  });

  it("vacío o mal formado no es adulto", () => {
    expect(isAdultBirthDate("", today)).toBe(false);
    expect(isAdultBirthDate("09/12/1990", today)).toBe(false);
  });

  it("sin fecha de referencia usa hoy", () => {
    expect(isAdultBirthDate("1990-01-01")).toBe(true);
    expect(isAdultBirthDate("2999-01-01")).toBe(false);
  });
});
