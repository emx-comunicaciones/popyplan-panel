import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";
import { PLATAFORMA_NEGOCIOS } from "@/lib/api/endpoints";

import { usePlatformBusinesses, useReviewBusiness } from "./usePlatformBusinesses";

afterEach(() => apiFetchMock.mockReset());

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

describe("usePlatformBusinesses", () => {
  it("pide la lista con filtro, búsqueda y página, y la deja paginada", async () => {
    apiFetchMock.mockResolvedValue({ count: 1, next: null, previous: null, results: [{ id: 1 }] });
    const { wrapper } = setup();
    const { result } = renderHook(() => usePlatformBusinesses({ review: "pending", search: "gym", page: 2 }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(`${PLATAFORMA_NEGOCIOS.LIST}?review=pending&q=gym&page=2`);
    expect(result.current.data?.count).toBe(1);
  });

  it("sin filtros no manda query; un array plano (como declara el esquema) se normaliza a página", async () => {
    apiFetchMock.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    const { wrapper } = setup();
    const { result } = renderHook(() => usePlatformBusinesses(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(PLATAFORMA_NEGOCIOS.LIST);
    expect(result.current.data).toEqual({ count: 2, next: null, previous: null, results: [{ id: 1 }, { id: 2 }] });
  });

  it("una página sin results se normaliza a vacía", async () => {
    apiFetchMock.mockResolvedValue({ count: 0, next: null, previous: null });
    const { wrapper } = setup();
    const { result } = renderHook(() => usePlatformBusinesses({ page: 1 }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.results).toEqual([]);
  });

  it("traduce 403, 400 y un fallo cualquiera", async () => {
    for (const [status, kind] of [
      [403, "sin_acceso"],
      [400, "invalido"],
      [500, "desconocido"],
    ] as const) {
      apiFetchMock.mockRejectedValueOnce(new ApiError(status, {}));
      const { wrapper } = setup();
      const { result } = renderHook(() => usePlatformBusinesses(), { wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error?.kind).toBe(kind);
    }
  });
});

describe("useReviewBusiness", () => {
  it("suspender manda el motivo; aprobar no manda motivo; refresca la lista", async () => {
    apiFetchMock.mockResolvedValue({ id: 3 });
    const { wrapper, queryClient } = setup();
    queryClient.setQueryData(["platform-businesses", ""], { count: 0 });
    const { result } = renderHook(() => useReviewBusiness(), { wrapper });

    result.current.mutate({ id: 3, status: "suspended", reason: "Suplantación" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(PLATAFORMA_NEGOCIOS.REVIEW(3), {
      method: "POST",
      body: { status: "suspended", reason: "Suplantación" },
    });
    expect(queryClient.getQueryState(["platform-businesses", ""])?.isInvalidated).toBe(true);

    result.current.mutate({ id: 3, status: "approved" });
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenLastCalledWith(PLATAFORMA_NEGOCIOS.REVIEW(3), {
        method: "POST",
        body: { status: "approved" },
      }),
    );
  });

  it("suspender sin motivo en el input manda cadena vacía y el 400 sale literal; 404 y otros", async () => {
    const { wrapper } = setup();
    apiFetchMock.mockRejectedValueOnce(new ApiError(400, { reason: ["Este campo es obligatorio."] }));
    const first = renderHook(() => useReviewBusiness(), { wrapper });
    first.result.current.mutate({ id: 3, status: "suspended" });
    await waitFor(() => expect(first.result.current.isError).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(PLATAFORMA_NEGOCIOS.REVIEW(3), {
      method: "POST",
      body: { status: "suspended", reason: "" },
    });
    expect(first.result.current.error?.detail).toBe("Este campo es obligatorio.");

    apiFetchMock.mockRejectedValueOnce(new ApiError(404, {}));
    const second = renderHook(() => useReviewBusiness(), { wrapper });
    second.result.current.mutate({ id: 3, status: "approved" });
    await waitFor(() => expect(second.result.current.error?.kind).toBe("no_encontrado"));

    apiFetchMock.mockRejectedValueOnce(new Error("red"));
    const third = renderHook(() => useReviewBusiness(), { wrapper });
    third.result.current.mutate({ id: 3, status: "approved" });
    await waitFor(() => expect(third.result.current.error?.kind).toBe("desconocido"));
  });
});
