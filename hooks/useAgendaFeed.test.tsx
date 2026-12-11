import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";
import { AGENDA } from "@/lib/api/endpoints";

import { useAgendaFeed, useDeleteAgendaFeed, useSaveAgendaFeed, useSyncAgendaFeed } from "./useAgendaFeed";

afterEach(() => apiFetchMock.mockReset());

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper };
}

const FEED = { url: "https://ayto.test/agenda.ics", active: true, last_run_at: null, last_status: "", last_summary: null, consecutive_failures: 0 };

describe("useAgendaFeed", () => {
  it("lee el calendario configurado", async () => {
    apiFetchMock.mockResolvedValue(FEED);
    const { wrapper } = setup();
    const { result } = renderHook(() => useAgendaFeed(7), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(AGENDA.FEED(7));
    expect(result.current.data).toEqual(FEED);
  });

  it("un 404 es «sin calendario»: null, no un error", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(404, {}));
    const { wrapper } = setup();
    const { result } = renderHook(() => useAgendaFeed(7), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("traduce 403 y un fallo cualquiera", async () => {
    for (const [error, kind] of [
      [new ApiError(403, {}), "sin_acceso"],
      [new Error("red"), "desconocido"],
    ] as const) {
      apiFetchMock.mockRejectedValueOnce(error);
      const { wrapper } = setup();
      const { result } = renderHook(() => useAgendaFeed(7), { wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error?.kind).toBe(kind);
    }
  });

  it("guarda con PUT y deja el calendario en caché", async () => {
    apiFetchMock.mockResolvedValue(FEED);
    const { wrapper, queryClient } = setup();
    const { result } = renderHook(() => useSaveAgendaFeed(7), { wrapper });
    await act(async () => {
      result.current.mutate({ url: FEED.url, active: true });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(AGENDA.FEED(7), { method: "PUT", body: { url: FEED.url, active: true } });
    expect(queryClient.getQueryData(["agenda-feed", "7"])).toEqual(FEED);
  });

  it("un 400 al guardar viaja literal", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(400, { url: ["La dirección apunta a una red privada."] }));
    const { wrapper } = setup();
    const { result } = renderHook(() => useSaveAgendaFeed(7), { wrapper });
    result.current.mutate({ url: "https://10.0.0.1/a.ics", active: true });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("invalido");
    expect(result.current.error?.detail).toBe("La dirección apunta a una red privada.");
  });

  it("borra con DELETE y vacía la caché", async () => {
    apiFetchMock.mockResolvedValue(undefined);
    const { wrapper, queryClient } = setup();
    queryClient.setQueryData(["agenda-feed", "7"], FEED);
    const { result } = renderHook(() => useDeleteAgendaFeed(7), { wrapper });
    result.current.mutate();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(AGENDA.FEED(7), { method: "DELETE" });
    expect(queryClient.getQueryData(["agenda-feed", "7"])).toBeNull();
  });

  it("un fallo al borrar es «sin_calendario» si ya no existe", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(404, {}));
    const { wrapper } = setup();
    const { result } = renderHook(() => useDeleteAgendaFeed(7), { wrapper });
    result.current.mutate();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("sin_calendario");
  });

  it("sincroniza ahora, refleja el calendario devuelto y refresca la agenda", async () => {
    const synced = { ...FEED, last_status: "ok", last_run_at: "2026-12-09T10:00:00Z" };
    apiFetchMock.mockResolvedValue({ status: "ok", summary: { created: 2 }, feed: synced });
    const { wrapper, queryClient } = setup();
    queryClient.setQueryData(["panel-agenda", "7", "x"], { results: [] });
    const { result } = renderHook(() => useSyncAgendaFeed(7), { wrapper });
    result.current.mutate();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(AGENDA.FEED_SYNC(7), { method: "POST" });
    expect(queryClient.getQueryData(["agenda-feed", "7"])).toEqual(synced);
    expect(queryClient.getQueryState(["panel-agenda", "7", "x"])?.isInvalidated).toBe(true);
  });

  it("un fallo al sincronizar es desconocido", async () => {
    apiFetchMock.mockRejectedValue(new Error("red"));
    const { wrapper } = setup();
    const { result } = renderHook(() => useSyncAgendaFeed(7), { wrapper });
    result.current.mutate();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("desconocido");
  });
});
