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

import { useBusinessMine, useBusinessReview, useCreateBusiness, useUpdateBusiness } from "./useBusiness";

afterEach(() => apiFetchMock.mockReset());

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe("useBusiness", () => {
  it("lee mi negocio", async () => {
    apiFetchMock.mockResolvedValue({ id: 5, name: "Gym" });
    const { result } = renderHook(() => useBusinessMine(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(BUSINESSES.MINE);
  });

  it("un 404 de mi negocio es «sin_negocio»", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(404, {}));
    const { result } = renderHook(() => useBusinessMine(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("sin_negocio");
  });

  it("alta sin logo va como JSON", async () => {
    apiFetchMock.mockResolvedValue({ id: 5 });
    const { result } = renderHook(() => useCreateBusiness(), { wrapper });
    result.current.mutate({ name: "Gym", cif: "B12345674", place: "20069" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(BUSINESSES.CREATE, {
      method: "POST",
      body: { name: "Gym", cif: "B12345674", place: "20069" },
    });
  });

  it("alta con logo va como multipart", async () => {
    apiFetchMock.mockResolvedValue({ id: 5 });
    const { result } = renderHook(() => useCreateBusiness(), { wrapper });
    const logo = new File(["x"], "logo.png", { type: "image/png" });
    result.current.mutate({ name: "Gym", cif: "B1", place: "20069", logo });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const body = apiFetchMock.mock.calls[0][1].body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("name")).toBe("Gym");
    expect(body.get("logo")).toBeInstanceOf(File);
  });

  it("un 400 trae el mensaje del backend tal cual", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(400, { cif: ["CIF no válido."] }));
    const { result } = renderHook(() => useCreateBusiness(), { wrapper });
    result.current.mutate({ name: "Gym", cif: "x", place: "20069" });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("invalido");
    expect(result.current.error?.detail).toBe("CIF no válido.");
  });

  it("un 403 es «sin_permiso»", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(403, { detail: "Verifica tu email." }));
    const { result } = renderHook(() => useCreateBusiness(), { wrapper });
    result.current.mutate({ name: "Gym", cif: "x", place: "20069" });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("sin_permiso");
  });

  it("PATCH de mi negocio", async () => {
    apiFetchMock.mockResolvedValue({ id: 5 });
    const { result } = renderHook(() => useUpdateBusiness(), { wrapper });
    result.current.mutate({ phone_public: "943123456" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(BUSINESSES.MINE, { method: "PATCH", body: { phone_public: "943123456" } });
  });

  it("un fallo no HTTP al guardar es «desconocido»", async () => {
    apiFetchMock.mockRejectedValue(new Error("red caída"));
    const { result } = renderHook(() => useUpdateBusiness(), { wrapper });
    result.current.mutate({ phone_public: "943123456" });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("desconocido");
    expect(result.current.error?.message).toBe("No se pudieron guardar los cambios.");
  });

  it("useBusinessReview: suspendido con motivo", async () => {
    apiFetchMock.mockResolvedValue({ id: 5, business_review: "suspended", business_review_reason: "Suplantación" });
    const { result } = renderHook(() => useBusinessReview(true), { wrapper });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.suspended).toBe(true));
    expect(result.current).toMatchObject({ status: "suspended", reason: "Suplantación", loading: false });
  });

  it("useBusinessReview: aprobado y sin motivo vacío", async () => {
    apiFetchMock.mockResolvedValue({ id: 5, business_review: "approved", business_review_reason: "" });
    const { result } = renderHook(() => useBusinessReview(true), { wrapper });
    await waitFor(() => expect(result.current.status).toBe("approved"));
    expect(result.current).toMatchObject({ suspended: false, reason: null });
  });

  it("useBusinessReview: desactivado no pide nada y no está cargando", () => {
    const { result } = renderHook(() => useBusinessReview(false), { wrapper });
    expect(apiFetchMock).not.toHaveBeenCalled();
    expect(result.current).toEqual({ status: null, reason: null, suspended: false, loading: false });
  });
});
