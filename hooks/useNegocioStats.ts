"use client";

/**
 * `GET /api/panel/negocio/{org_id}/stats/?from&to&group_by=day|week|month`
 * (`popyplan/docs/NEGOCIOS.md` §3): resumen, serie y planes más vistos del
 * negocio. `followers` llega `null` (con `followers_suppressed`) cuando hay
 * menos de `PANEL_MIN_GROUP_SIZE` seguidores: se pinta «—», nunca un cero.
 * Sin `from`/`to` el backend usa los últimos 30 días; tope 1461 días.
 *
 * Las cifras de la agenda municipal (`GET
 * /api/panel/paraguas/{org}/actividades/stats/`, `NEGOCIOS.md` §6.8) tienen
 * **la misma forma** (mismo servicio en el backend): se piden con
 * `scope: "agenda"` y el resto del hook, el CSV y el tablero se reutilizan.
 */
import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch, fetchWithAuth } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { AGENDA, NEGOCIO } from "@/lib/api/endpoints";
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

/** De quién son las cifras: un negocio (`negocio/stats`) o la agenda de un ayuntamiento (`actividades/stats`). */
export type StatsScope = "negocio" | "agenda";

const STATS_PATHS = {
  negocio: { stats: NEGOCIO.STATS, export: NEGOCIO.STATS_EXPORT },
  agenda: { stats: AGENDA.STATS, export: AGENDA.STATS_EXPORT },
} as const;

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
  scope: StatsScope = "negocio",
): UseQueryResult<NegocioStats, NegocioStatsError> {
  return useQuery<NegocioStats, NegocioStatsError>({
    queryKey: ["negocio-stats", scope, String(orgId), params.from, params.to, params.groupBy],
    enabled,
    queryFn: async () => {
      try {
        return await apiFetch<NegocioStats>(`${STATS_PATHS[scope].stats(orgId)}?${query(params)}`);
      } catch (error) {
        throw toStatsError(error);
      }
    },
  });
}

/** Descarga el CSV (`stats/export/`, `exportar_informes`) con el mismo periodo y agrupación. */
export async function downloadNegocioStats(
  orgId: number | string,
  params: NegocioStatsParams,
  scope: StatsScope = "negocio",
): Promise<void> {
  let response: Response;
  try {
    response = await fetchWithAuth(`${STATS_PATHS[scope].export(orgId)}?${query(params)}`);
  } catch (error) {
    throw toStatsError(error);
  }
  const blob = await response.blob();
  triggerDownload(blob, filenameFromContentDisposition(response.headers.get("Content-Disposition"), "estadisticas.csv"));
}
