"use client";

/**
 * Traspaso de titularidad de un negocio (`/api/businesses/mine/transfer/`,
 * `NEGOCIOS.md` §6.4). Solo la persona titular. `GET` da la invitación de
 * traspaso pendiente (`team_role: 'titular'`) o 404 → aquí `null`; `POST`
 * invita a la nueva persona titular (400 correo inválido o el suyo; 409 ya
 * hay un traspaso pendiente); `DELETE` lo revoca (404 si no había).
 * La persona invitada lo acepta a propósito en la app: nada cambia hasta
 * entonces. Los mensajes del backend viajan literales (`detail`).
 */
import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { BUSINESSES } from "@/lib/api/endpoints";
import type { BusinessTransfer } from "@/lib/api/types";

export type BusinessTransferErrorKind = "invalido" | "ya_pendiente" | "sin_permiso" | "no_encontrado" | "desconocido";

export class BusinessTransferError extends Error {
  readonly kind: BusinessTransferErrorKind;
  readonly detail?: string;

  constructor(kind: BusinessTransferErrorKind, message: string, detail?: string) {
    super(message);
    this.name = "BusinessTransferError";
    this.kind = kind;
    this.detail = detail;
  }
}

function toTransferError(error: unknown, fallback: string): BusinessTransferError {
  if (error instanceof ApiError) {
    const detail = detailOf(error);
    if (error.status === 400) return new BusinessTransferError("invalido", detail ?? "Revisa el correo.", detail);
    if (error.status === 409) return new BusinessTransferError("ya_pendiente", "Ya hay un traspaso pendiente.", detail);
    if (error.status === 403) return new BusinessTransferError("sin_permiso", "Solo la persona titular puede traspasar el negocio.");
    if (error.status === 404) return new BusinessTransferError("no_encontrado", "No hay ningún traspaso pendiente.");
  }
  return new BusinessTransferError("desconocido", fallback);
}

const TRANSFER_KEY = ["business", "mine", "transfer"] as const;

/** El traspaso pendiente, o `null` si no hay (el 404 del backend es «no hay», no un fallo). */
export function useBusinessTransfer(enabled = true): UseQueryResult<BusinessTransfer | null, BusinessTransferError> {
  return useQuery<BusinessTransfer | null, BusinessTransferError>({
    queryKey: TRANSFER_KEY,
    enabled,
    queryFn: async () => {
      try {
        return await apiFetch<BusinessTransfer>(BUSINESSES.TRANSFER);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw toTransferError(error, "No se pudo cargar el traspaso.");
      }
    },
  });
}

export function useRequestTransfer(): UseMutationResult<
  BusinessTransfer,
  BusinessTransferError,
  { email: string; displayName?: string }
> {
  const queryClient = useQueryClient();
  return useMutation<BusinessTransfer, BusinessTransferError, { email: string; displayName?: string }>({
    mutationFn: async ({ email, displayName }) => {
      try {
        return await apiFetch<BusinessTransfer>(BUSINESSES.TRANSFER, {
          method: "POST",
          body: { email, display_name: displayName ?? "" },
        });
      } catch (error) {
        throw toTransferError(error, "No se pudo iniciar el traspaso.");
      }
    },
    onSuccess: (transfer) => {
      queryClient.setQueryData(TRANSFER_KEY, transfer);
    },
  });
}

export function useRevokeTransfer(): UseMutationResult<void, BusinessTransferError, void> {
  const queryClient = useQueryClient();
  return useMutation<void, BusinessTransferError, void>({
    mutationFn: async () => {
      try {
        await apiFetch<void>(BUSINESSES.TRANSFER, { method: "DELETE" });
      } catch (error) {
        // Ya no había traspaso: el objetivo (que no haya) está cumplido.
        if (error instanceof ApiError && error.status === 404) return;
        throw toTransferError(error, "No se pudo revocar el traspaso.");
      }
    },
    onSuccess: () => {
      queryClient.setQueryData(TRANSFER_KEY, null);
    },
  });
}
