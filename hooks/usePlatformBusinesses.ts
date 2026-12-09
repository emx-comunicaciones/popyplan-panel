"use client";

/**
 * Revisión de negocios por la plataforma (`NEGOCIOS.md` §6.5):
 * `GET /api/panel/plataforma/negocios/?review=&q=&page=` y
 * `POST .../negocios/{id}/review/ {status, reason?}` (`superadmin`,
 * `moderator`, `verifier`). El esquema declara la lista como array, pero la
 * vista **pagina** (50 por página): se acepta cualquiera de las dos formas.
 * Suspender exige `reason` (400 del backend si falta); aprobar no.
 */
import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { PLATAFORMA_NEGOCIOS } from "@/lib/api/endpoints";
import type { BusinessReview, PlatformBusiness, PlatformBusinessPage } from "@/lib/api/types";

export type PlatformBusinessesErrorKind = "sin_acceso" | "invalido" | "no_encontrado" | "desconocido";

export class PlatformBusinessesError extends Error {
  readonly kind: PlatformBusinessesErrorKind;
  readonly detail?: string;

  constructor(kind: PlatformBusinessesErrorKind, message: string, detail?: string) {
    super(message);
    this.name = "PlatformBusinessesError";
    this.kind = kind;
    this.detail = detail;
  }
}

function toError(error: unknown, fallback: string): PlatformBusinessesError {
  if (error instanceof ApiError) {
    const detail = detailOf(error);
    if (error.status === 403) return new PlatformBusinessesError("sin_acceso", "No tienes acceso a la revisión de negocios.");
    if (error.status === 400) return new PlatformBusinessesError("invalido", detail ?? "Revisa los datos.", detail);
    if (error.status === 404) return new PlatformBusinessesError("no_encontrado", "Ese negocio ya no existe.");
  }
  return new PlatformBusinessesError("desconocido", fallback);
}

export interface PlatformBusinessesFilters {
  review?: BusinessReview;
  search?: string;
  page?: number;
}

const KEY = "platform-businesses";

function normalize(data: PlatformBusinessPage | PlatformBusiness[]): PlatformBusinessPage {
  if (Array.isArray(data)) return { count: data.length, next: null, previous: null, results: data };
  return { ...data, results: data.results ?? [] };
}

export function usePlatformBusinesses(
  filters: PlatformBusinessesFilters = {},
): UseQueryResult<PlatformBusinessPage, PlatformBusinessesError> {
  const params = new URLSearchParams();
  if (filters.review) params.set("review", filters.review);
  if (filters.search) params.set("q", filters.search);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  const query = params.toString();

  return useQuery<PlatformBusinessPage, PlatformBusinessesError>({
    queryKey: [KEY, query],
    queryFn: async () => {
      try {
        const data = await apiFetch<PlatformBusinessPage | PlatformBusiness[]>(
          query ? `${PLATAFORMA_NEGOCIOS.LIST}?${query}` : PLATAFORMA_NEGOCIOS.LIST,
        );
        return normalize(data);
      } catch (error) {
        throw toError(error, "No se pudieron cargar los negocios.");
      }
    },
  });
}

export interface ReviewInput {
  id: number;
  status: BusinessReview;
  reason?: string;
}

export function useReviewBusiness(): UseMutationResult<PlatformBusiness, PlatformBusinessesError, ReviewInput> {
  const queryClient = useQueryClient();
  return useMutation<PlatformBusiness, PlatformBusinessesError, ReviewInput>({
    mutationFn: async ({ id, status, reason }) => {
      try {
        return await apiFetch<PlatformBusiness>(PLATAFORMA_NEGOCIOS.REVIEW(id), {
          method: "POST",
          body: status === "suspended" ? { status, reason: reason ?? "" } : { status },
        });
      } catch (error) {
        throw toError(error, "No se pudo cambiar la revisión del negocio.");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [KEY] });
    },
  });
}
