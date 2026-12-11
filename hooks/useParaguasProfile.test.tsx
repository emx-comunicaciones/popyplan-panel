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
import { PARAGUAS_PERFIL } from "@/lib/api/endpoints";

import { useParaguasProfile, useUpdateParaguasProfile } from "./useParaguasProfile";

afterEach(() => apiFetchMock.mockReset());

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper };
}

describe("useParaguasProfile", () => {
  it("lee el perfil", async () => {
    apiFetchMock.mockResolvedValue({ id: 7, name: "Ayto" });
    const { wrapper } = setup();
    const { result } = renderHook(() => useParaguasProfile(7), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(PARAGUAS_PERFIL.DETAIL(7));
  });

  it("traduce 403/404, 400 (con su detalle) y un fallo cualquiera", async () => {
    for (const [error, kind] of [
      [new ApiError(403, {}), "sin_acceso"],
      [new ApiError(404, {}), "sin_acceso"],
      [new ApiError(400, { primary_color: ["Color no válido."] }), "invalido"],
      [new Error("red"), "desconocido"],
    ] as const) {
      apiFetchMock.mockRejectedValueOnce(error);
      const { wrapper } = setup();
      const { result } = renderHook(() => useParaguasProfile(7), { wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error?.kind).toBe(kind);
    }
  });

  it("guarda por JSON sin logo, quita lo undefined y deja el perfil en caché", async () => {
    apiFetchMock.mockResolvedValue({ id: 7, name: "Ayto", description: "Hola" });
    const { wrapper, queryClient } = setup();
    queryClient.setQueryData(["panel-organization", "7"], { id: 7 });
    const { result } = renderHook(() => useUpdateParaguasProfile(7), { wrapper });
    result.current.mutate({ description: "Hola", website: undefined });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(PARAGUAS_PERFIL.DETAIL(7), { method: "PATCH", body: { description: "Hola" } });
    expect(queryClient.getQueryData(["paraguas-profile", "7"])).toMatchObject({ description: "Hola" });
    expect(queryClient.getQueryState(["panel-organization", "7"])?.isInvalidated).toBe(true);
  });

  it("con logo manda multipart con los campos y el fichero", async () => {
    apiFetchMock.mockResolvedValue({ id: 7 });
    const { wrapper } = setup();
    const { result } = renderHook(() => useUpdateParaguasProfile(7), { wrapper });
    const file = new File(["x"], "logo.png", { type: "image/png" });
    result.current.mutate({ logo: file, listed_in_directory: false, website: undefined });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const body = apiFetchMock.mock.calls[0][1].body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("logo")).toBeInstanceOf(File);
    expect(body.get("listed_in_directory")).toBe("false");
    expect(body.has("website")).toBe(false);
  });

  it("un 400 al guardar trae el mensaje del backend", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(400, { detail: "La web debe ser https." }));
    const { wrapper } = setup();
    const { result } = renderHook(() => useUpdateParaguasProfile(7), { wrapper });
    result.current.mutate({ website: "http://x" });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.detail).toBe("La web debe ser https.");
  });
});
