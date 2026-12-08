import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchWithAuthMock = vi.hoisted(() => vi.fn());
const triggerDownloadMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ fetchWithAuth: fetchWithAuthMock }));
vi.mock("@/lib/download/triggerDownload", () => ({ triggerDownload: triggerDownloadMock }));

import { downloadResourceFile, resourceFilePath, ResourceFileUrlError } from "@/lib/resources/downloadResourceFile";

const FILE = "https://api.popyplan.com/api/organizations/7/resources/12/file/";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.popyplan.com");
  fetchWithAuthMock.mockReset();
  triggerDownloadMock.mockReset();
});

describe("resourceFilePath", () => {
  it("acepta la URL absoluta del API y la ruta relativa, y devuelve la ruta", () => {
    expect(resourceFilePath(FILE)).toBe("/api/organizations/7/resources/12/file/");
    expect(resourceFilePath("/api/organizations/7/resources/12/file/")).toBe("/api/organizations/7/resources/12/file/");
  });
  it.each([
    "https://evil.example/api/organizations/7/resources/12/file/",
    "https://api.popyplan.com/media/resources/a.pdf",
    "https://api.popyplan.com/api/organizations/7/resources/12/",
    "javascript:alert(1)",
  ])("rechaza %s (el Bearer no viaja a otro sitio)", (url) => {
    expect(() => resourceFilePath(url)).toThrow(ResourceFileUrlError);
  });
});

describe("downloadResourceFile", () => {
  it("pide el fichero con la sesión y lo descarga como octet-stream", async () => {
    fetchWithAuthMock.mockResolvedValue({
      blob: async () => new Blob(["x"], { type: "text/html" }),
      headers: { get: () => 'attachment; filename="guia.pdf"' },
    });
    await downloadResourceFile(FILE, "Guía");
    expect(fetchWithAuthMock).toHaveBeenCalledWith("/api/organizations/7/resources/12/file/");
    const [blob, name] = triggerDownloadMock.mock.calls[0];
    expect((blob as Blob).type).toBe("application/octet-stream");
    expect(name).toBe("guia.pdf");
  });
  it("sin Content-Disposition usa el nombre de reserva", async () => {
    fetchWithAuthMock.mockResolvedValue({ blob: async () => new Blob(["x"]), headers: { get: () => null } });
    await downloadResourceFile(FILE, "Guía");
    expect(triggerDownloadMock.mock.calls[0][1]).toBe("Guía");
  });
  it("una URL ajena ni siquiera se pide", async () => {
    await expect(downloadResourceFile("https://evil.example/x", "a")).rejects.toThrow(ResourceFileUrlError);
    expect(fetchWithAuthMock).not.toHaveBeenCalled();
  });
});
