import { describe, expect, it } from "vitest";

import { asDownloadBlob, baseMimeType, inlinePreviewType } from "@/lib/download/downloadBlob";

describe("asDownloadBlob", () => {
  it("conserva el contenido y fuerza application/octet-stream", async () => {
    const out = asDownloadBlob(new Blob(["<script>1</script>"], { type: "text/html" }));
    expect(out.type).toBe("application/octet-stream");
    expect(await out.text()).toBe("<script>1</script>");
  });
});

describe("inlinePreviewType", () => {
  it("solo admite PDF e imágenes de mapa de bits", () => {
    expect(inlinePreviewType(new Blob([], { type: "application/pdf" }))).toBe("application/pdf");
    expect(inlinePreviewType(new Blob([], { type: "image/PNG" }))).toBe("image/png");
    for (const type of ["text/html", "image/svg+xml", "text/xml", "application/javascript", ""]) {
      expect(inlinePreviewType(new Blob([], { type }))).toBeNull();
    }
  });
  it("baseMimeType quita parámetros", () => {
    expect(baseMimeType("Text/HTML; charset=utf-8")).toBe("text/html");
  });
});
