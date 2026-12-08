"use client";

/**
 * `GET /api/panel/negocio/{org_id}/stats/?from&to&group_by=day|week|month`
 * (`popyplan/docs/NEGOCIOS.md` §3): resumen, serie y planes más vistos del
 * negocio. `followers` llega `null` (con `followers_suppressed`) cuando hay
 * menos de `PANEL_MIN_GROUP_SIZE` seguidores: se pinta «—», nunca un cero.
 * Sin `from`/`to` el backend usa los últimos 30 días; tope 1461 días.
 */
import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch, fetchWithAuth } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { NEGOCIO } from "@/lib/api/endpoints";
import type { NegocioStats, NegocioStatsGroupBy } from "@/lib/api/types";
import { triggerDownload } from "@/lib/download/triggerDownload";
import { filenameFromContentDisposition } from "@/lib/download/filenameFrom";

export type NegocioStatsErrorKind = "periodo_invalido" | "sin_acceso" | "desconocido";

export class NegocioStatsError extends Error {
  readonly kind: NegocioStatsErrorKind;
  readonly detail?: string;

  constructor(kind: NegocioStatsErrorKind, message: string, detail?: string) {
    super(message);
    this.name = "NegocioStatsError";
    this.kind = kind;
    this.detail = detail;
  }
}

export interface NegocioStatsParams {
  from: string;
  to: string;
  groupBy: NegocioStatsGroupBy;
}

function toStatsError(error: unknown): NegocioStatsError {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return new NegocioStatsError("periodo_invalido", "El periodo elegido no es válido.", detailOf(error));
    }
    if (error.status === 403) {
      return new NegocioStatsError("sin_acceso", "No tienes acceso a las estadísticas de este negocio.");
    }
  }
  return new NegocioStatsError("desconocido", "No se pudieron cargar las estadísticas.");
}

function query(params: NegocioStatsParams): string {
  return new URLSearchParams({ from: params.from, to: params.to, group_by: params.groupBy }).toString();
}

export function useNegocioStats(
  orgId: number | string,
  params: NegocioStatsParams,
  enabled = true,
): UseQueryResult<NegocioStats, NegocioStatsError> {
  return useQuery<NegocioStats, NegocioStatsError>({
    queryKey: ["negocio-stats", String(orgId), params.from, params.to, params.groupBy],
    enabled,
    queryFn: async () => {
      try {
        return await apiFetch<NegocioStats>(`${NEGOCIO.STATS(orgId)}?${query(params)}`);
      } catch (error) {
        throw toStatsError(error);
      }
    },
  });
}

/** Descarga el CSV (`stats/export/`, `exportar_informes`) con el mismo periodo y agrupación. */
export async function downloadNegocioStats(orgId: number | string, params: NegocioStatsParams): Promise<void> {
  let response: Response;
  try {
    response = await fetchWithAuth(`${NEGOCIO.STATS_EXPORT(orgId)}?${query(params)}`);
  } catch (error) {
    throw toStatsError(error);
  }
  const blob = await response.blob();
  triggerDownload(blob, filenameFromContentDisposition(response.headers.get("Content-Disposition"), "estadisticas.csv"));
}
