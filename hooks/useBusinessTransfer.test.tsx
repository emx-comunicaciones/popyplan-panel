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
import { BUSINESSES } from "@/lib/api/endpoints";
import { buildEntityInvitation } from "@/test-utils/fixtures/invitation";

import { useBusinessTransfer, useRequestTransfer, useRevokeTransfer } from "./useBusinessTransfer";

afterEach(() => apiFetchMock.mockReset());

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

const TRANSFER = buildEntityInvitation({ id: 9, team_role: "titular" });

describe("useBusinessTransfer", () => {
  it("lee el traspaso pendiente", async () => {
    apiFetchMock.mockResolvedValue(TRANSFER);
    const { wrapper } = setup();
    const { result } = renderHook(() => useBusinessTransfer(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(TRANSFER));
    expect(apiFetchMock).toHaveBeenCalledWith(BUSINESSES.TRANSFER);
  });

  it("un 404 es «no hay traspaso» (null), no un error", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(404, {}));
    const { wrapper } = setup();
    const { result } = renderHook(() => useBusinessTransfer(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("otro fallo es error con su detalle", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(403, { detail: "No eres titular." }));
    const { wrapper } = setup();
    const { result } = renderHook(() => useBusinessTransfer(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("sin_permiso");
  });

  it("no pide nada si está desactivado", () => {
    const { wrapper } = setup();
    renderHook(() => useBusinessTransfer(false), { wrapper });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("invitar manda correo y nombre y deja el traspaso en caché", async () => {
    apiFetchMock.mockResolvedValue(TRANSFER);
    const { wrapper, queryClient } = setup();
    const { result } = renderHook(() => useRequestTransfer(), { wrapper });
    result.current.mutate({ email: "nuevo@example.com", displayName: "Nuevo" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(BUSINESSES.TRANSFER, {
      method: "POST",
      body: { email: "nuevo@example.com", display_name: "Nuevo" },
    });
    expect(queryClient.getQueryData(["business", "mine", "transfer"])).toEqual(TRANSFER);
  });

  it("invitar sin nombre manda vacío; los errores se traducen a su clase", async () => {
    const cases: Array<[number, string]> = [
      [400, "invalido"],
      [409, "ya_pendiente"],
      [403, "sin_permiso"],
      [404, "no_encontrado"],
      [500, "desconocido"],
    ];
    for (const [status, kind] of cases) {
      apiFetchMock.mockRejectedValueOnce(new ApiError(status, status === 400 ? { detail: "Correo inválido." } : {}));
      const { wrapper } = setup();
      const { result } = renderHook(() => useRequestTransfer(), { wrapper });
      result.current.mutate({ email: "x@y.z" });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error?.kind).toBe(kind);
      if (status === 400) expect(result.current.error?.detail).toBe("Correo inválido.");
    }
    expect(apiFetchMock).toHaveBeenLastCalledWith(BUSINESSES.TRANSFER, {
      method: "POST",
      body: { email: "x@y.z", display_name: "" },
    });
  });

  it("un fallo que no es de la API es «desconocido»", async () => {
    apiFetchMock.mockRejectedValue(new Error("red"));
    const { wrapper } = setup();
    const { result } = renderHook(() => useRequestTransfer(), { wrapper });
    result.current.mutate({ email: "x@y.z" });
    await waitFor(() => expect(result.current.error?.kind).toBe("desconocido"));
  });

  it("revocar borra y deja la caché en null; un 404 también cuenta como hecho", async () => {
    apiFetchMock.mockResolvedValueOnce(null);
    const { wrapper, queryClient } = setup();
    queryClient.setQueryData(["business", "mine", "transfer"], TRANSFER);
    const { result } = renderHook(() => useRevokeTransfer(), { wrapper });
    result.current.mutate();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(BUSINESSES.TRANSFER, { method: "DELETE" });
    expect(queryClient.getQueryData(["business", "mine", "transfer"])).toBeNull();

    apiFetchMock.mockRejectedValueOnce(new ApiError(404, {}));
    const second = renderHook(() => useRevokeTransfer(), { wrapper });
    second.result.current.mutate();
    await waitFor(() => expect(second.result.current.isSuccess).toBe(true));
  });

  it("un fallo al revocar es error", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(500, {}));
    const { wrapper } = setup();
    const { result } = renderHook(() => useRevokeTransfer(), { wrapper });
    result.current.mutate();
    await waitFor(() => expect(result.current.error?.kind).toBe("desconocido"));
  });
});
