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
import { NEGOCIO } from "@/lib/api/endpoints";

import { usePromotions, useStartPromotionCheckout } from "./usePromotions";

afterEach(() => apiFetchMock.mockReset());

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper };
}

const PENDING = { id: 1, event: "e1", event_title: "Yoga", status: "pending", starts_at: null, ends_at: null, amount_cents: 1000, order: "2612AAAA0001", charge_status: "pending", created_at: "2026-12-09T10:00:00Z" };

describe("usePromotions", () => {
  it("lee mis planes destacados", async () => {
    apiFetchMock.mockResolvedValue([PENDING]);
    const { wrapper } = setup();
    const { result } = renderHook(() => usePromotions(7), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(NEGOCIO.PROMOTIONS(7));
  });

  it("desactivado no pide nada", () => {
    const { wrapper } = setup();
    renderHook(() => usePromotions(7, false), { wrapper });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("al volver del banco sondea mientras haya un pago pendiente y para cuando se confirma", async () => {
    apiFetchMock.mockResolvedValueOnce([PENDING]).mockResolvedValue([{ ...PENDING, status: "active" }]);
    const { wrapper } = setup();
    const { result } = renderHook(() => usePromotions(7, true, true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.data?.[0].status).toBe("active"), { timeout: 6000 });
    expect(apiFetchMock).toHaveBeenCalledTimes(2);
  });

  it("sin pollWhilePending no sondea aunque haya pendientes", async () => {
    apiFetchMock.mockResolvedValue([PENDING]);
    const { wrapper, queryClient } = setup();
    const { result } = renderHook(() => usePromotions(7), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const options = queryClient.getQueryCache().find({ queryKey: ["promotions", "7"] })!.options as unknown as {
      refetchInterval: (query: unknown) => unknown;
    };
    expect(options.refetchInterval({ state: { dataUpdateCount: 1, data: [PENDING] } })).toBe(false);
  });
});

describe("useStartPromotionCheckout", () => {
  const INPUT = { event: "e1", successUrl: "https://p.test/entidad/gym/actividades", cancelUrl: "https://p.test/entidad/gym/actividades" };

  it("manda el plan y las URLs de retorno y devuelve el formulario de Redsys", async () => {
    apiFetchMock.mockResolvedValue({ redsys: { url: "https://sis.redsys.es", params: {} }, order: "2612AAAA0001" });
    const { wrapper } = setup();
    const { result } = renderHook(() => useStartPromotionCheckout(7), { wrapper });
    result.current.mutate(INPUT);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(NEGOCIO.PROMOTIONS_CHECKOUT(7), {
      method: "POST",
      body: { event: "e1", success_url: INPUT.successUrl, cancel_url: INPUT.cancelUrl },
    });
  });

  it.each([
    ["business_not_approved", "negocio_sin_aprobar"],
    ["business_inactive", "negocio_inactivo"],
    ["event_not_promotable", "plan_no_destacable"],
    ["promotion_active", "ya_destacado"],
  ])("el 409 %s es %s", async (code, kind) => {
    apiFetchMock.mockRejectedValue(new ApiError(409, { code }));
    const { wrapper } = setup();
    const { result } = renderHook(() => useStartPromotionCheckout(7), { wrapper });
    result.current.mutate(INPUT);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe(kind);
  });

  it("traduce 503, 400, 403, 404, un 409 desconocido y un fallo cualquiera", async () => {
    for (const [error, kind] of [
      [new ApiError(503, { code: "not_configured" }), "no_configurado"],
      [new ApiError(400, { success_url: ["URL no permitida."] }), "invalido"],
      [new ApiError(403, {}), "sin_permiso"],
      [new ApiError(404, {}), "no_encontrado"],
      [new ApiError(409, { code: "otro" }), "desconocido"],
      [new ApiError(409, "texto"), "desconocido"],
      [new Error("red"), "desconocido"],
    ] as const) {
      apiFetchMock.mockRejectedValueOnce(error);
      const { wrapper } = setup();
      const { result } = renderHook(() => useStartPromotionCheckout(7), { wrapper });
      result.current.mutate(INPUT);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error?.kind).toBe(kind);
    }
  });

  it("un 400 trae el detalle del backend", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(400, { success_url: ["URL no permitida."] }));
    const { wrapper } = setup();
    const { result } = renderHook(() => useStartPromotionCheckout(7), { wrapper });
    result.current.mutate(INPUT);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.detail).toBe("URL no permitida.");
  });
});
