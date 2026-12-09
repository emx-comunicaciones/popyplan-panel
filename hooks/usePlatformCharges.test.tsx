import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.hoisted(() => vi.fn());
const fetchWithAuthMock = vi.hoisted(() => vi.fn());
const triggerMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock, fetchWithAuth: fetchWithAuthMock };
});
vi.mock("@/lib/download/triggerDownload", () => ({ triggerDownload: triggerMock }));

import { ApiError } from "@/lib/api/client";
import { PLATAFORMA_COBROS } from "@/lib/api/endpoints";

import { downloadChargesCsv, useAttachInvoice, useExportCharges, usePlatformCharges } from "./usePlatformCharges";

afterEach(() => {
  apiFetchMock.mockReset();
  fetchWithAuthMock.mockReset();
  triggerMock.mockReset();
});

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

describe("usePlatformCharges", () => {
  it("lista con y sin filtro de facturados", async () => {
    apiFetchMock.mockResolvedValue([{ id: 1 }]);
    const { wrapper } = setup();
    const all = renderHook(() => usePlatformCharges(""), { wrapper });
    await waitFor(() => expect(all.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenLastCalledWith(PLATAFORMA_COBROS.LIST);

    const open = renderHook(() => usePlatformCharges("false"), { wrapper });
    await waitFor(() => expect(open.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenLastCalledWith(`${PLATAFORMA_COBROS.LIST}?invoiced=false`);
  });

  it("traduce los errores", async () => {
    for (const [status, kind] of [
      [403, "sin_acceso"],
      [400, "invalido"],
      [500, "desconocido"],
    ] as const) {
      apiFetchMock.mockRejectedValueOnce(new ApiError(status, {}));
      const { wrapper } = setup();
      const { result } = renderHook(() => usePlatformCharges("true"), { wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error?.kind).toBe(kind);
    }
  });
});

describe("exportar el CSV", () => {
  it("descarga con el mismo filtro y el nombre del servidor, o el de reserva", async () => {
    fetchWithAuthMock.mockResolvedValueOnce({
      blob: async () => new Blob(["a;b"]),
      headers: new Headers({ "Content-Disposition": 'attachment; filename="cobros-2026-12.csv"' }),
    });
    await downloadChargesCsv("true");
    expect(fetchWithAuthMock).toHaveBeenCalledWith(`${PLATAFORMA_COBROS.EXPORT}?invoiced=true`);
    expect(triggerMock).toHaveBeenCalledWith(expect.any(Blob), "cobros-2026-12.csv");

    fetchWithAuthMock.mockResolvedValueOnce({ blob: async () => new Blob(["a;b"]), headers: new Headers() });
    await downloadChargesCsv("");
    expect(fetchWithAuthMock).toHaveBeenLastCalledWith(PLATAFORMA_COBROS.EXPORT);
    expect(triggerMock).toHaveBeenLastCalledWith(expect.any(Blob), "cobros.csv");
  });

  it("un fallo es error de la clase de cobros", async () => {
    fetchWithAuthMock.mockRejectedValue(new ApiError(403, {}));
    await expect(downloadChargesCsv("")).rejects.toMatchObject({ kind: "sin_acceso" });
  });

  it("useExportCharges lanza la descarga", async () => {
    fetchWithAuthMock.mockResolvedValue({ blob: async () => new Blob(["x"]), headers: new Headers() });
    const { wrapper } = setup();
    const { result } = renderHook(() => useExportCharges(), { wrapper });
    result.current.mutate("false");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });
});

describe("useAttachInvoice", () => {
  it("manda número y PDF como multipart y refresca la lista", async () => {
    apiFetchMock.mockResolvedValue({ id: 7 });
    const { wrapper, queryClient } = setup();
    queryClient.setQueryData(["platform-charges", ""], []);
    const { result } = renderHook(() => useAttachInvoice(), { wrapper });
    const file = new File(["%PDF"], "f.pdf", { type: "application/pdf" });
    result.current.mutate({ id: 7, number: "F-1", file });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const [path, options] = apiFetchMock.mock.calls[0];
    expect(path).toBe(PLATAFORMA_COBROS.INVOICE(7));
    expect(options.method).toBe("POST");
    expect((options.body as FormData).get("number")).toBe("F-1");
    expect((options.body as FormData).get("file")).toBeInstanceOf(File);
    expect(queryClient.getQueryState(["platform-charges", ""])?.isInvalidated).toBe(true);
  });

  it("un 400 trae el mensaje del backend; 404 y otros", async () => {
    const file = new File(["x"], "f.pdf", { type: "application/pdf" });
    const { wrapper } = setup();
    apiFetchMock.mockRejectedValueOnce(new ApiError(400, { file: ["No es un PDF."] }));
    const first = renderHook(() => useAttachInvoice(), { wrapper });
    first.result.current.mutate({ id: 7, number: "F-1", file });
    await waitFor(() => expect(first.result.current.isError).toBe(true));
    expect(first.result.current.error?.detail).toBe("No es un PDF.");

    apiFetchMock.mockRejectedValueOnce(new ApiError(404, {}));
    const second = renderHook(() => useAttachInvoice(), { wrapper });
    second.result.current.mutate({ id: 7, number: "F-1", file });
    await waitFor(() => expect(second.result.current.error?.kind).toBe("no_encontrado"));

    apiFetchMock.mockRejectedValueOnce(new Error("red"));
    const third = renderHook(() => useAttachInvoice(), { wrapper });
    third.result.current.mutate({ id: 7, number: "F-1", file });
    await waitFor(() => expect(third.result.current.error?.kind).toBe("desconocido"));
  });
});
