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
import { useMembershipMe, useMembershipPlans, useOpenPortal, useStartCheckout } from "./useMemberships";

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

  it("checkout manda plan y las dos URLs de vuelta con el origen actual", async () => {
    apiFetchMock.mockResolvedValue({ url: "https://checkout.stripe.com/x" });
    const { result } = renderHook(() => useStartCheckout(), { wrapper });
    result.current.mutate("community_owner");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.CHECKOUT, {
      method: "POST",
      body: {
        plan: "community_owner",
        success_url: `${window.location.origin}/cuenta/suscripcion/gracias?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${window.location.origin}/cuenta/suscripcion`,
      },
    });
  });

  it("portal manda return_url", async () => {
    apiFetchMock.mockResolvedValue({ url: "https://billing.stripe.com/x" });
    const { result } = renderHook(() => useOpenPortal(), { wrapper });
    result.current.mutate();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(MEMBERSHIPS.PORTAL, {
      method: "POST",
      body: { return_url: `${window.location.origin}/cuenta/suscripcion` },
    });
  });
});
