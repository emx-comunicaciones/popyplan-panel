"use client";

/**
 * Plan destacado de un negocio (`/api/panel/negocio/{org_id}/promotions/`,
 * `NEGOCIOS.md` §6.11, solo la persona titular): 7 días en que un plan futuro
 * y abierto sale primero en la agenda de su municipio. Pago único por Redsys
 * con el mismo formulario que la suscripción (`submitRedsysForm`): la
 * promoción **solo se activa con la notificación firmada** de Redsys, nunca
 * con la página de retorno, así que tras volver se sondea la lista un rato.
 *
 * El contrato **no expone el precio** (es `EVENT_PROMOTION_PRICE_CENTS` del
 * backend): el panel no lo supone, lo muestra la pasarela de pago. Los 409 del
 * checkout traen un `code` y cada uno tiene texto propio.
 */
import { useMutation, useQuery, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { NEGOCIO } from "@/lib/api/endpoints";
import type { MembershipCheckoutResponse, Promotion } from "@/lib/api/types";

export type PromotionErrorKind =
  | "negocio_sin_aprobar"
  | "negocio_inactivo"
  | "plan_no_destacable"
  | "ya_destacado"
  | "no_configurado"
  | "sin_permiso"
  | "no_encontrado"
  | "invalido"
  | "desconocido";

export class PromotionError extends Error {
  readonly kind: PromotionErrorKind;
  readonly detail?: string;

  constructor(kind: PromotionErrorKind, message: string, detail?: string) {
    super(message);
    this.name = "PromotionError";
    this.kind = kind;
    this.detail = detail;
  }
}

const CONFLICT_KINDS: Record<string, PromotionErrorKind> = {
  business_not_approved: "negocio_sin_aprobar",
  business_inactive: "negocio_inactivo",
  event_not_promotable: "plan_no_destacable",
  promotion_active: "ya_destacado",
};

function bodyCode(error: ApiError): string | undefined {
  const code = error.body && typeof error.body === "object" ? (error.body as { code?: unknown }).code : undefined;
  return typeof code === "string" ? code : undefined;
}

/** Los textos de cada `kind` los pone el componente (claves `errors.promotion.*`): aquí `message` es solo el de respaldo. */
function toPromotionError(error: unknown, fallback: string): PromotionError {
  if (error instanceof ApiError) {
    const code = bodyCode(error);
    if (error.status === 409 && code && CONFLICT_KINDS[code]) {
      return new PromotionError(CONFLICT_KINDS[code], "No se puede destacar este plan ahora mismo.");
    }
    if (error.status === 503 && code === "not_configured") {
      return new PromotionError("no_configurado", "El pago no está disponible ahora mismo.");
    }
    if (error.status === 400) return new PromotionError("invalido", "No se pudo preparar el pago.", detailOf(error));
    if (error.status === 403) return new PromotionError("sin_permiso", "Solo la persona titular puede destacar planes.");
    if (error.status === 404) return new PromotionError("no_encontrado", "Esa actividad ya no existe o no es de tu negocio.");
  }
  return new PromotionError("desconocido", fallback);
}

const promotionsKey = (orgId: number | string) => ["promotions", String(orgId)] as const;

/** Máximo de sondeos tras volver del banco (cada 3 s): la notificación de Redsys suele llegar en segundos. */
const MAX_POLLS = 10;

/**
 * Mis planes destacados. Con `pollWhilePending` se vuelve a pedir cada 3 s
 * mientras alguna promoción siga `pending` (pago sin confirmar), hasta
 * `MAX_POLLS` veces: es lo que se hace al volver del TPV.
 */
export function usePromotions(
  orgId: number | string,
  enabled = true,
  pollWhilePending = false,
): UseQueryResult<Promotion[]> {
  return useQuery<Promotion[]>({
    queryKey: promotionsKey(orgId),
    enabled,
    queryFn: () => apiFetch<Promotion[]>(NEGOCIO.PROMOTIONS(orgId)),
    refetchInterval: (query) =>
      pollWhilePending && query.state.dataUpdateCount < MAX_POLLS && query.state.data?.some((promotion) => promotion.status === "pending")
        ? 3000
        : false,
  });
}

export interface PromotionCheckoutInput {
  event: string;
  successUrl: string;
  cancelUrl: string;
}

export function useStartPromotionCheckout(
  orgId: number | string,
): UseMutationResult<MembershipCheckoutResponse, PromotionError, PromotionCheckoutInput> {
  return useMutation<MembershipCheckoutResponse, PromotionError, PromotionCheckoutInput>({
    mutationFn: async ({ event, successUrl, cancelUrl }) => {
      try {
        return await apiFetch<MembershipCheckoutResponse>(NEGOCIO.PROMOTIONS_CHECKOUT(orgId), {
          method: "POST",
          body: { event, success_url: successUrl, cancel_url: cancelUrl },
        });
      } catch (error) {
        throw toPromotionError(error, "No se pudo preparar el pago.");
      }
    },
  });
}
