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
import { AGENDA, NEGOCIO } from "@/lib/api/endpoints";

import { downloadNegocioStats, useNegocioStats } from "./useNegocioStats";

afterEach(() => {
  apiFetchMock.mockReset();
  fetchWithAuthMock.mockReset();
  triggerMock.mockReset();
});

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

const PARAMS = { from: "2026-11-01", to: "2026-11-30", groupBy: "week" as const };

describe("useNegocioStats", () => {
  it("pide las estadísticas con from, to y group_by", async () => {
    apiFetchMock.mockResolvedValue({ summary: {}, series: [], top_events: [], period: {} });
    const { result } = renderHook(() => useNegocioStats(7, PARAMS), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(`${NEGOCIO.STATS(7)}?from=2026-11-01&to=2026-11-30&group_by=week`);
  });

  it("traduce 400 y 403 a un kind", async () => {
    apiFetchMock.mockRejectedValueOnce(new ApiError(400, { detail: "Periodo inválido." }));
    const bad = renderHook(() => useNegocioStats(7, PARAMS), { wrapper });
    await waitFor(() => expect(bad.result.current.isError).toBe(true));
    expect(bad.result.current.error?.kind).toBe("periodo_invalido");

    apiFetchMock.mockRejectedValueOnce(new ApiError(403, {}));
    const denied = renderHook(() => useNegocioStats(8, PARAMS), { wrapper });
    await waitFor(() => expect(denied.result.current.isError).toBe(true));
    expect(denied.result.current.error?.kind).toBe("sin_acceso");
  });

  it("exporta el CSV con el mismo periodo y el nombre del servidor", async () => {
    fetchWithAuthMock.mockResolvedValue({
      blob: async () => new Blob(["a;b"]),
      headers: new Headers({ "Content-Disposition": 'attachment; filename="popyplan-gym.csv"' }),
    });
    await downloadNegocioStats(7, PARAMS);
    expect(fetchWithAuthMock).toHaveBeenCalledWith(`${NEGOCIO.STATS_EXPORT(7)}?from=2026-11-01&to=2026-11-30&group_by=week`);
    expect(triggerMock).toHaveBeenCalledWith(expect.any(Blob), "popyplan-gym.csv");
  });

  it("un 403 al exportar lanza sin_acceso", async () => {
    fetchWithAuthMock.mockRejectedValue(new ApiError(403, {}));
    await expect(downloadNegocioStats(7, PARAMS)).rejects.toMatchObject({ kind: "sin_acceso" });
  });

  it("un fallo no HTTP es «desconocido»", async () => {
    apiFetchMock.mockRejectedValueOnce(new Error("red caída"));
    const { result } = renderHook(() => useNegocioStats(9, PARAMS), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("desconocido");
    expect(result.current.error?.message).toBe("No se pudieron cargar las estadísticas.");
  });

  it("con scope agenda pide las cifras de la agenda municipal y su CSV", async () => {
    apiFetchMock.mockResolvedValue({ summary: {}, series: [], top_events: [], period: {} });
    const { result } = renderHook(() => useNegocioStats(7, PARAMS, true, "agenda"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(`${AGENDA.STATS(7)}?from=2026-11-01&to=2026-11-30&group_by=week`);

    fetchWithAuthMock.mockResolvedValue({ blob: async () => new Blob(["a"]), headers: new Headers() });
    await downloadNegocioStats(7, PARAMS, "agenda");
    expect(fetchWithAuthMock).toHaveBeenCalledWith(`${AGENDA.STATS_EXPORT(7)}?from=2026-11-01&to=2026-11-30&group_by=week`);
  });
});
