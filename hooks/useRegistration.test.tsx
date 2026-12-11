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

import { RegistrationError, useRegister, useResendVerification, useVerifyEmail } from "./useRegistration";

afterEach(() => apiFetchMock.mockReset());

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

const INPUT = {
  username: "ana",
  email: "ana@example.com",
  password1: "x",
  password2: "x",
  birth_date: "1990-01-01",
};

describe("useRegistration", () => {
  it("un 400 guarda el primer mensaje por campo (lista o cadena) y no el detail como campo", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError(400, { email: ["Repetido."], birth_date: "Menor.", detail: "Global", otro: 3 }),
    );
    const { result } = renderHook(() => useRegister(), { wrapper });
    result.current.mutate(INPUT);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(RegistrationError);
    expect(result.current.error?.kind).toBe("invalido");
    expect(result.current.error?.fields).toEqual({ email: "Repetido.", birth_date: "Menor." });
    expect(result.current.error?.detail).toBe("Global");
  });

  it("un 400 con cuerpo no objeto no trae campos", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(400, ["x"]));
    const { result } = renderHook(() => useRegister(), { wrapper });
    result.current.mutate(INPUT);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.fields).toEqual({});
  });

  it("un 429 es «demasiados_intentos»; un 500 o un fallo de red, «desconocido»", async () => {
    apiFetchMock.mockRejectedValueOnce(new ApiError(429, {}));
    const first = renderHook(() => useRegister(), { wrapper });
    first.result.current.mutate(INPUT);
    await waitFor(() => expect(first.result.current.error?.kind).toBe("demasiados_intentos"));

    apiFetchMock.mockRejectedValueOnce(new ApiError(500, { message: "Boom" }));
    const second = renderHook(() => useRegister(), { wrapper });
    second.result.current.mutate(INPUT);
    await waitFor(() => expect(second.result.current.error?.kind).toBe("desconocido"));
    expect(second.result.current.error?.detail).toBe("Boom");

    apiFetchMock.mockRejectedValueOnce(new Error("red"));
    const third = renderHook(() => useRegister(), { wrapper });
    third.result.current.mutate(INPUT);
    await waitFor(() => expect(third.result.current.error?.kind).toBe("desconocido"));
  });

  it("verificar: un 400 es código inválido con el mensaje del backend; otro error, desconocido", async () => {
    apiFetchMock.mockRejectedValueOnce(new ApiError(400, { message: "Caducado" }));
    const first = renderHook(() => useVerifyEmail(), { wrapper });
    first.result.current.mutate({ email: "a@b.c", code: "1" });
    await waitFor(() => expect(first.result.current.error?.kind).toBe("invalido"));
    expect(first.result.current.error?.detail).toBe("Caducado");

    apiFetchMock.mockRejectedValueOnce(new ApiError(400, {}));
    const second = renderHook(() => useVerifyEmail(), { wrapper });
    second.result.current.mutate({ email: "a@b.c", code: "1" });
    await waitFor(() => expect(second.result.current.error?.kind).toBe("invalido"));
    expect(second.result.current.error?.detail).toBeUndefined();

    apiFetchMock.mockRejectedValueOnce(new ApiError(503, {}));
    const third = renderHook(() => useVerifyEmail(), { wrapper });
    third.result.current.mutate({ email: "a@b.c", code: "1" });
    await waitFor(() => expect(third.result.current.error?.kind).toBe("desconocido"));
  });

  it("reenviar: éxito y error", async () => {
    apiFetchMock.mockResolvedValueOnce({ success: true });
    const ok = renderHook(() => useResendVerification(), { wrapper });
    ok.result.current.mutate({ email: "a@b.c" });
    await waitFor(() => expect(ok.result.current.isSuccess).toBe(true));

    apiFetchMock.mockRejectedValueOnce(new ApiError(500, {}));
    const bad = renderHook(() => useResendVerification(), { wrapper });
    bad.result.current.mutate({ email: "a@b.c" });
    await waitFor(() => expect(bad.result.current.error?.kind).toBe("desconocido"));
  });
});
