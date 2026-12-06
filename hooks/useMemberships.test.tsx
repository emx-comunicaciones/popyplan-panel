import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { MEMBERSHIPS } from "@/lib/api/endpoints";
import { useCancelSubscription,
  useChangePlan,
  useMembershipMe,
  useMembershipPlans,
  useResumeSubscription,
  useStartCheckout, } from "./useMemberships";

afterEach(() => apiFetchMock.mockReset());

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
    result.current.mutate("community_owner");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.CHECKOUT, {
      method: "POST",
      body: {
        plan: "community_owner",
        success_url: `${window.location.origin}/cuenta/suscripcion/gracias`,
        cancel_url: `${window.location.origin}/cuenta/suscripcion`,
      },
    });
  });

  it("cancelar, reanudar y cambiar de plan hacen POST a sus rutas", async () => {
    apiFetchMock.mockResolvedValue({ plan: "organizer" });
    const cancel = renderHook(() => useCancelSubscription(), { wrapper });
    cancel.result.current.mutate();
    await waitFor(() => expect(cancel.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.CANCEL, { method: "POST" });

    const resume = renderHook(() => useResumeSubscription(), { wrapper });
    resume.result.current.mutate();
    await waitFor(() => expect(resume.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.RESUME, { method: "POST" });

    const change = renderHook(() => useChangePlan(), { wrapper });
    change.result.current.mutate("organizer");
    await waitFor(() => expect(change.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.CHANGE_PLAN, { method: "POST", body: { plan: "organizer" } });
  });
});
