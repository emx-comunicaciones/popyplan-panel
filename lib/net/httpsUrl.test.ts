import { describe, expect, it } from "vitest";

import { HTTPS_URL_MAX_LENGTH, isHttpsUrl } from "./httpsUrl";

describe("isHttpsUrl", () => {
  it("acepta vacío y https (sin distinguir mayúsculas)", () => {
    expect(isHttpsUrl("")).toBe(true);
    expect(isHttpsUrl("   ")).toBe(true);
    expect(isHttpsUrl("https://popyplan.com/x")).toBe(true);
    expect(isHttpsUrl("HTTPS://popyplan.com")).toBe(true);
  });

  it("rechaza http, javascript y texto suelto", () => {
    expect(isHttpsUrl("http://popyplan.com")).toBe(false);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpsUrl("popyplan.com")).toBe(false);
  });

  it("rechaza lo que pasa de 500 caracteres", () => {
    expect(isHttpsUrl(`https://a.es/${"x".repeat(HTTPS_URL_MAX_LENGTH)}`)).toBe(false);
  });
});
