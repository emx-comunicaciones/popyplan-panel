import { describe, expect, it } from "vitest";

import { parseBlocks, parseInline } from "./parse";

describe("parseInline", () => {
  it("separa negrita, cursiva, código y enlaces https", () => {
    expect(parseInline("a **b** *c* `d` [e](https://x.es) f")).toEqual([
      { type: "text", text: "a " },
      { type: "strong", text: "b" },
      { type: "text", text: " " },
      { type: "em", text: "c" },
      { type: "text", text: " " },
      { type: "code", text: "d" },
      { type: "text", text: " " },
      { type: "link", text: "e", href: "https://x.es" },
      { type: "text", text: " f" },
    ]);
  });

  it("un enlace con esquema no permitido queda como texto", () => {
    expect(parseInline("[clic](javascript:alert(1))")).toEqual([
      { type: "text", text: "clic" },
      { type: "text", text: ")" },
    ]);
    expect(parseInline("[clic](http://x.es)")).toEqual([{ type: "text", text: "clic" }]);
    expect(parseInline("[ok](mailto:a@b.es)")).toEqual([{ type: "link", text: "ok", href: "mailto:a@b.es" }]);
  });

  it("el HTML se queda como texto, sin interpretar", () => {
    expect(parseInline("<img src=x onerror=alert(1)>")).toEqual([{ type: "text", text: "<img src=x onerror=alert(1)>" }]);
  });

  it("marcas sin cerrar o vacías son texto", () => {
    expect(parseInline("2 * 3 y ****")).toEqual([{ type: "text", text: "2 * 3 y ****" }]);
    expect(parseInline("")).toEqual([]);
  });
});

describe("parseBlocks", () => {
  it("títulos (con tope en 4), párrafos que se unen y línea horizontal", () => {
    expect(parseBlocks("# Uno\n\n###### Seis\nprimera\nsegunda\n\n---\n")).toEqual([
      { type: "heading", level: 1, text: "Uno" },
      { type: "heading", level: 4, text: "Seis" },
      { type: "paragraph", text: "primera segunda" },
      { type: "hr" },
    ]);
  });

  it("listas con viñetas y numeradas", () => {
    expect(parseBlocks("- a\n- b\n\n1. uno\n2) dos")).toEqual([
      { type: "list", ordered: false, items: ["a", "b"] },
      { type: "list", ordered: true, items: ["uno", "dos"] },
    ]);
  });

  it("citas y bloques de código (también sin cerrar)", () => {
    expect(parseBlocks("> uno\n> dos\n\n```\nx < y\n```\n\n```\nabierto")).toEqual([
      { type: "quote", text: "uno dos" },
      { type: "code", text: "x < y" },
      { type: "code", text: "abierto" },
    ]);
  });

  it("tablas simples con cabecera y filas", () => {
    expect(parseBlocks("| A | B |\n|---|:-:|\n| 1 | 2 |\n| 3 | 4 |\n\nfin")).toEqual([
      { type: "table", header: ["A", "B"], rows: [["1", "2"], ["3", "4"]] },
      { type: "paragraph", text: "fin" },
    ]);
  });

  it("una línea con barra sin separador es un párrafo", () => {
    expect(parseBlocks("a | b")).toEqual([{ type: "paragraph", text: "a | b" }]);
  });

  it("un párrafo se corta ante un título o una lista y acepta CRLF", () => {
    expect(parseBlocks("texto\r\n## T\r\ntexto2\r\n- x")).toEqual([
      { type: "paragraph", text: "texto" },
      { type: "heading", level: 2, text: "T" },
      { type: "paragraph", text: "texto2" },
      { type: "list", ordered: false, items: ["x"] },
    ]);
  });

  it("texto vacío no da bloques", () => {
    expect(parseBlocks("  \n\n")).toEqual([]);
  });
});
