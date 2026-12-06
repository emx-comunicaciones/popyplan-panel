"use client";

/**
 * Suscripciones de pago (`/api/memberships/`). Lectura de planes (público) y
 * estado propio, más las dos acciones que devuelven una URL de Stripe a la
 * que hay que redirigir al navegador (checkout y portal de cliente).
 */
import { useMutation, useQuery, type UseQueryResult } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";
import { MEMBERSHIPS } from "@/lib/api/endpoints";
import type { MembershipMe, MembershipPlan, MembershipPlanCode } from "@/lib/api/types";
import { checkoutReturnUrls, portalReturnUrl } from "@/lib/memberships/plans";

export function useMembershipPlans(): UseQueryResult<MembershipPlan[]> {
  return useQuery({
    queryKey: ["memberships", "plans"],
    queryFn: () => apiFetch<MembershipPlan[]>(MEMBERSHIPS.PLANS),
  });
}

export function useMembershipMe(options: { refetchInterval?: number | false } = {}): UseQueryResult<MembershipMe> {
  return useQuery({
    queryKey: ["memberships", "me"],
    queryFn: () => apiFetch<MembershipMe>(MEMBERSHIPS.ME),
    refetchInterval: options.refetchInterval ?? false,
  });
}

interface StripeUrl {
  url: string;
}

export function useStartCheckout() {
  return useMutation({
    mutationFn: (plan: MembershipPlanCode) =>
      apiFetch<StripeUrl>(MEMBERSHIPS.CHECKOUT, {
        method: "POST",
        body: { plan, ...checkoutReturnUrls(window.location.origin) },
      }),
  });
}

export function useOpenPortal() {
  return useMutation({
    mutationFn: () =>
      apiFetch<StripeUrl>(MEMBERSHIPS.PORTAL, {
        method: "POST",
        body: { return_url: portalReturnUrl(window.location.origin) },
      }),
  });
}
