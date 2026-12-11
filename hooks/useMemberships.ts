"use client";

/**
 * Suscripciones de pago (`/api/memberships/`). Lectura de planes (público) y
 * estado propio, el checkout (devuelve el formulario firmado de Redsys) y las
 * acciones de gestión (cancelar, reanudar, bajar de plan), que devuelven el
 * mismo cuerpo que `/me/`.
 */
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";

import { apiFetch, fetchWithAuth } from "@/lib/api/client";
import { MEMBERSHIPS } from "@/lib/api/endpoints";
import type {
  MembershipCharge,
  MembershipCheckoutResponse,
  MembershipMe,
  MembershipPlan,
  MembershipPlanCode,
} from "@/lib/api/types";
import { filenameFromContentDisposition } from "@/lib/download/filenameFrom";
import { triggerDownload } from "@/lib/download/triggerDownload";
import { checkoutReturnUrls } from "@/lib/memberships/plans";

const ME_KEY = ["memberships", "me"] as const;

export function useMembershipPlans(): UseQueryResult<MembershipPlan[]> {
  return useQuery({
    queryKey: ["memberships", "plans"],
    queryFn: () => apiFetch<MembershipPlan[]>(MEMBERSHIPS.PLANS),
  });
}

export function useMembershipMe(options: { refetchInterval?: number | false } = {}): UseQueryResult<MembershipMe> {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: () => apiFetch<MembershipMe>(MEMBERSHIPS.ME),
    refetchInterval: options.refetchInterval ?? false,
  });
}

export function useStartCheckout() {
  return useMutation({
    mutationFn: (plan: MembershipPlanCode) =>
      apiFetch<MembershipCheckoutResponse>(MEMBERSHIPS.CHECKOUT, {
        method: "POST",
        body: { plan, ...checkoutReturnUrls(window.location.origin) },
      }),
  });
}

function useMeAction<V>(path: string, body: (variables: V) => object | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: V) => {
      const payload = body(variables);
      return apiFetch<MembershipMe>(path, payload ? { method: "POST", body: payload } : { method: "POST" });
    },
    onSuccess: (me) => {
      if (me && typeof me === "object") queryClient.setQueryData(ME_KEY, me);
      else void queryClient.invalidateQueries({ queryKey: ME_KEY });
    },
  });
}

export function useCancelSubscription() {
  return useMeAction<void>(MEMBERSHIPS.CANCEL, () => undefined);
}

export function useResumeSubscription() {
  return useMeAction<void>(MEMBERSHIPS.RESUME, () => undefined);
}

export function useChangePlan() {
  return useMeAction<MembershipPlanCode>(MEMBERSHIPS.CHANGE_PLAN, (plan) => ({ plan }));
}

/** Mis cobros pagados (`GET /api/memberships/charges/`, lista plana), con su factura si ya existe. */
export function useMyCharges(): UseQueryResult<MembershipCharge[]> {
  return useQuery({
    queryKey: ["memberships", "charges"],
    queryFn: () => apiFetch<MembershipCharge[]>(MEMBERSHIPS.CHARGES),
  });
}

/**
 * Descarga el PDF de la factura de un cobro mío. La petición va por
 * `fetchWithAuth` (la respuesta es un PDF adjunto, no JSON); un 404 (sin
 * factura, o no es mío) llega como `ApiError`.
 */
export async function downloadChargeInvoice(chargeId: number, fallbackName: string): Promise<void> {
  const response = await fetchWithAuth(MEMBERSHIPS.CHARGE_INVOICE(chargeId));
  const blob = await response.blob();
  triggerDownload(blob, filenameFromContentDisposition(response.headers.get("Content-Disposition"), fallbackName));
}

export function useDownloadChargeInvoice() {
  return useMutation({
    mutationFn: ({ chargeId, fallbackName }: { chargeId: number; fallbackName: string }) =>
      downloadChargeInvoice(chargeId, fallbackName),
  });
}
