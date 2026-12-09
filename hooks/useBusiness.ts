"use client";

/**
 * Negocios (`popyplan/docs/NEGOCIOS.md`): alta de «mi negocio»
 * (`POST /api/businesses/`) y lectura/edición del negocio del que la
 * persona es titular (`GET`/`PATCH /api/businesses/mine/`, 404 si no tiene).
 * Con logo la petición pasa a `multipart/form-data`; sin él va como JSON.
 * Un 400 trae el mensaje del backend (CIF inválido o repetido, ya eres
 * titular de otro negocio…) y viaja literal, sin traducir (`detailOf`).
 */
import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { BUSINESSES } from "@/lib/api/endpoints";
import type { Business, BusinessReview, BusinessWriteFields } from "@/lib/api/types";

export type BusinessErrorKind = "invalido" | "sin_permiso" | "sin_negocio" | "desconocido";

export class BusinessError extends Error {
  readonly kind: BusinessErrorKind;
  readonly detail?: string;

  constructor(kind: BusinessErrorKind, message: string, detail?: string) {
    super(message);
    this.name = "BusinessError";
    this.kind = kind;
    this.detail = detail;
  }
}

function toBusinessError(error: unknown, fallback: string): BusinessError {
  if (error instanceof ApiError) {
    const detail = detailOf(error);
    if (error.status === 400) return new BusinessError("invalido", detail ?? "Revisa los datos: alguno no es válido.", detail);
    if (error.status === 403) return new BusinessError("sin_permiso", detail ?? "No puedes dar de alta un negocio.", detail);
    if (error.status === 404) return new BusinessError("sin_negocio", "No tienes ningún negocio.");
  }
  return new BusinessError("desconocido", fallback);
}

/** JSON sin logo; `multipart` con él. Los campos vacíos opcionales no viajan en el alta. */
function toBody(fields: BusinessWriteFields): Record<string, unknown> | FormData {
  const { logo, ...rest } = fields;
  if (!logo) return Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined));
  const form = new FormData();
  for (const [key, value] of Object.entries(rest)) {
    if (value !== undefined) form.append(key, String(value));
  }
  form.append("logo", logo);
  return form;
}

const MINE_KEY = ["business", "mine"] as const;

export function useBusinessMine(enabled = true): UseQueryResult<Business, BusinessError> {
  return useQuery<Business, BusinessError>({
    queryKey: MINE_KEY,
    enabled,
    queryFn: async () => {
      try {
        return await apiFetch<Business>(BUSINESSES.MINE);
      } catch (error) {
        throw toBusinessError(error, "No se pudo cargar tu negocio.");
      }
    },
  });
}

/** El negocio recién creado ya existe: la suscripción (`business`) y la ficha se vuelven a pedir. */
export function useCreateBusiness(): UseMutationResult<Business, BusinessError, BusinessWriteFields> {
  const queryClient = useQueryClient();
  return useMutation<Business, BusinessError, BusinessWriteFields>({
    mutationFn: async (fields) => {
      try {
        return await apiFetch<Business>(BUSINESSES.CREATE, { method: "POST", body: toBody(fields) });
      } catch (error) {
        throw toBusinessError(error, "No se pudo dar de alta el negocio.");
      }
    },
    onSuccess: (business) => {
      queryClient.setQueryData(MINE_KEY, business);
      void queryClient.invalidateQueries({ queryKey: ["memberships", "me"] });
    },
  });
}

export function useUpdateBusiness(): UseMutationResult<Business, BusinessError, BusinessWriteFields> {
  const queryClient = useQueryClient();
  return useMutation<Business, BusinessError, BusinessWriteFields>({
    mutationFn: async (fields) => {
      try {
        return await apiFetch<Business>(BUSINESSES.MINE, { method: "PATCH", body: toBody(fields) });
      } catch (error) {
        throw toBusinessError(error, "No se pudieron guardar los cambios.");
      }
    },
    onSuccess: (business) => {
      queryClient.setQueryData(MINE_KEY, business);
      // La cabecera del área lee la ficha de la organización.
      void queryClient.invalidateQueries({ queryKey: ["panel-organization"] });
    },
  });
}

/**
 * Estado de revisión del negocio de la persona titular (`business_review`
 * de `GET /api/businesses/mine/`): `suspended` quita el sello, la ficha
 * pública y la publicación (`NEGOCIOS.md` §6.5). El motivo de la
 * suspensión solo se pinta si el backend lo manda (`business_review_reason`,
 * hoy no forma parte de la ficha: llega por correo). El resto del equipo no
 * puede leer la ficha (404/403): para ellos `status` es `null`.
 */
export interface BusinessReviewState {
  status: BusinessReview | null;
  reason: string | null;
  suspended: boolean;
  /** `true` mientras se lee la ficha (solo con `enabled`): aún no se sabe si está suspendido. */
  loading: boolean;
}

export function useBusinessReview(enabled: boolean): BusinessReviewState {
  const query = useBusinessMine(enabled);
  const data = query.data as (Business & { business_review_reason?: unknown }) | undefined;
  const reason = typeof data?.business_review_reason === "string" && data.business_review_reason !== "" ? data.business_review_reason : null;
  const status = data?.business_review ?? null;
  return { status, reason, suspended: status === "suspended", loading: enabled && query.isPending };
}
