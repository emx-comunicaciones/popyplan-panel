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
import type { Business, BusinessWriteFields } from "@/lib/api/types";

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
 * Motivo de la última suspensión del negocio (`business_review_reason` de
 * `GET /api/businesses/mine/`, `NEGOCIOS.md` §6.5): vacío si no está
 * suspendido y solo lo lee la persona titular. **Que esté suspendido** lo sabe
 * todo el equipo por `me.org_memberships[].business_review`; esta consulta solo
 * añade el motivo (`null` si no hay, si la ficha no se puede leer o mientras se
 * lee). Con `enabled` en `false` no se pide nada.
 */
export function useBusinessSuspensionReason(enabled: boolean): string | null {
  const query = useBusinessMine(enabled);
  const reason = query.data?.business_review_reason;
  return reason ? reason : null;
}
