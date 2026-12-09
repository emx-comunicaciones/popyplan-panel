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

import { MEMBERSHIPS } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import {
  downloadChargeInvoice,
  useCancelSubscription,
  useChangePlan,
  useDownloadChargeInvoice,
  useMyCharges,
  useMembershipMe,
  useMembershipPlans,
  useResumeSubscription,
  useStartCheckout, } from "./useMemberships";

afterEach(() => {
  apiFetchMock.mockReset();
  fetchWithAuthMock.mockReset();
  triggerMock.mockReset();
});

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe("useMemberships", () => {
  it("pide planes y estado propio", async () => {
    apiFetchMock.mockResolvedValue([]);
    const plans = renderHook(() => useMembershipPlans(), { wrapper });
    await waitFor(() => expect(plans.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.PLANS);

    apiFetchMock.mockResolvedValue({ plan: "none" });
    const me = renderHook(() => useMembershipMe(), { wrapper });
    await waitFor(() => expect(me.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.ME);
  });

  it("checkout manda plan y las dos URLs de vuelta, sin marcador de sesión", async () => {
    apiFetchMock.mockResolvedValue({ redsys: { url: "https://sis.redsys.es/x", params: {} }, order: "2612AB12CD34" });
    const { result } = renderHook(() => useStartCheckout(), { wrapper });
    result.current.mutate("business_plus");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.CHECKOUT, {
      method: "POST",
      body: {
        plan: "business_plus",
        success_url: `${window.location.origin}/cuenta/suscripcion/gracias`,
        cancel_url: `${window.location.origin}/cuenta/suscripcion`,
      },
    });
  });

  it("cancelar, reanudar y cambiar de plan hacen POST a sus rutas", async () => {
    apiFetchMock.mockResolvedValue({ plan: "business" });
    const cancel = renderHook(() => useCancelSubscription(), { wrapper });
    cancel.result.current.mutate();
    await waitFor(() => expect(cancel.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.CANCEL, { method: "POST" });

    const resume = renderHook(() => useResumeSubscription(), { wrapper });
    resume.result.current.mutate();
    await waitFor(() => expect(resume.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.RESUME, { method: "POST" });

    const change = renderHook(() => useChangePlan(), { wrapper });
    change.result.current.mutate("business");
    await waitFor(() => expect(change.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.CHANGE_PLAN, { method: "POST", body: { plan: "business" } });
  });

  it("si el servidor no devuelve el estado de membresía, se invalida en vez de guardarlo", async () => {
    apiFetchMock.mockResolvedValue(null);
    const cancel = renderHook(() => useCancelSubscription(), { wrapper });
    cancel.result.current.mutate();
    await waitFor(() => expect(cancel.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.CANCEL, { method: "POST" });
  });

  it("lee mis cobros (lista plana)", async () => {
    apiFetchMock.mockResolvedValue([{ id: 1, order: "2612AB12CD34" }]);
    const { result } = renderHook(() => useMyCharges(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.CHARGES);
    expect(result.current.data).toEqual([{ id: 1, order: "2612AB12CD34" }]);
  });

  it("descarga la factura con el nombre del servidor, o el de reserva", async () => {
    fetchWithAuthMock.mockResolvedValueOnce({
      blob: async () => new Blob(["%PDF"]),
      headers: new Headers({ "Content-Disposition": 'attachment; filename="F-2026-001.pdf"' }),
    });
    await downloadChargeInvoice(4, "factura-x.pdf");
    expect(fetchWithAuthMock).toHaveBeenCalledWith(MEMBERSHIPS.CHARGE_INVOICE(4));
    expect(triggerMock).toHaveBeenCalledWith(expect.any(Blob), "F-2026-001.pdf");

    fetchWithAuthMock.mockResolvedValueOnce({ blob: async () => new Blob(["%PDF"]), headers: new Headers() });
    await downloadChargeInvoice(4, "factura-x.pdf");
    expect(triggerMock).toHaveBeenLastCalledWith(expect.any(Blob), "factura-x.pdf");
  });

  it("useDownloadChargeInvoice descarga y propaga un 404", async () => {
    fetchWithAuthMock.mockResolvedValueOnce({ blob: async () => new Blob(["%PDF"]), headers: new Headers() });
    const ok = renderHook(() => useDownloadChargeInvoice(), { wrapper });
    ok.result.current.mutate({ chargeId: 9, fallbackName: "f.pdf" });
    await waitFor(() => expect(ok.result.current.isSuccess).toBe(true));

    fetchWithAuthMock.mockRejectedValueOnce(new ApiError(404, {}));
    const bad = renderHook(() => useDownloadChargeInvoice(), { wrapper });
    bad.result.current.mutate({ chargeId: 9, fallbackName: "f.pdf" });
    await waitFor(() => expect(bad.result.current.isError).toBe(true));
  });
});
