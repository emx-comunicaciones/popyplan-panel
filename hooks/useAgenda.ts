"use client";

/**
 * Agenda municipal de una administración
 * (`/api/panel/paraguas/{org_id}/actividades/`, `popyplan/docs/NEGOCIOS.md`
 * §4). El listado es **paginado** (`{count, next, previous, results}`). Crear,
 * editar y cancelar viven en `hooks/useEventMutations.ts` con
 * `scope: "agenda"`; aquí, la lectura y la importación en dos pasos
 * (`preview` no escribe nada; `commit` publica con el `token` de 30 min).
 * Los mensajes de error del backend (fila inválida, token caducado, URL no
 * permitida…) viajan literales.
 */
import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch, fetchWithAuth } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { AGENDA } from "@/lib/api/endpoints";
import type { AgendaEventRow, AgendaImportCommit, AgendaImportPreview } from "@/lib/api/types";
import { filenameFromContentDisposition } from "@/lib/download/filenameFrom";
import { triggerDownload } from "@/lib/download/triggerDownload";

export type AgendaStatus = "scheduled" | "cancelled" | "completed";

export interface AgendaFilters {
  status: AgendaStatus | "";
  q: string;
  from: string;
  to: string;
  page: number;
}

export interface AgendaPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: AgendaEventRow[];
}

export type AgendaErrorKind = "invalido" | "sin_acceso" | "caducado" | "filas_invalidas" | "desconocido";

export class AgendaError extends Error {
  readonly kind: AgendaErrorKind;
  readonly detail?: string;

  constructor(kind: AgendaErrorKind, message: string, detail?: string) {
    super(message);
    this.name = "AgendaError";
    this.kind = kind;
    this.detail = detail;
  }
}

function toAgendaError(error: unknown, fallback: string): AgendaError {
  if (error instanceof ApiError) {
    const detail = detailOf(error);
    if (error.status === 400) {
      const invalidRows =
        error.body && typeof error.body === "object" && "invalid" in (error.body as Record<string, unknown>);
      return new AgendaError(invalidRows ? "filas_invalidas" : "invalido", detail ?? "Revisa los datos.", detail);
    }
    if (error.status === 403) return new AgendaError("sin_acceso", "No tienes acceso a la agenda.", detail);
    if (error.status === 404) return new AgendaError("caducado", "La vista previa ya no existe.", detail);
  }
  return new AgendaError("desconocido", fallback);
}

function isAgendaPage(data: unknown): data is AgendaPage {
  return typeof data === "object" && data !== null && Array.isArray((data as { results?: unknown }).results);
}

function buildQuery(filters: AgendaFilters): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

export function useAgendaEvents(orgId: number | string, filters: AgendaFilters): UseQueryResult<AgendaPage, AgendaError> {
  const query = buildQuery(filters);
  return useQuery<AgendaPage, AgendaError>({
    queryKey: ["panel-agenda", String(orgId), query],
    queryFn: async () => {
      let data: unknown;
      try {
        data = await apiFetch<AgendaPage>(`${AGENDA.LIST(orgId)}${query ? `?${query}` : ""}`);
      } catch (error) {
        throw toAgendaError(error, "No se pudo cargar la agenda.");
      }
      // Paginado de verdad (a diferencia de varios listados del panel): si
      // llegara un array plano la tabla diría «vacío» sin avisar.
      if (!isAgendaPage(data)) throw new AgendaError("desconocido", "No se pudo cargar la agenda.");
      return data;
    },
  });
}

export interface ImportSource {
  file?: File | null;
  icsUrl?: string;
}

export function useAgendaImportPreview(
  orgId: number | string,
): UseMutationResult<AgendaImportPreview, AgendaError, ImportSource> {
  return useMutation<AgendaImportPreview, AgendaError, ImportSource>({
    mutationFn: async ({ file, icsUrl }) => {
      const body = new FormData();
      if (file) body.append("file", file);
      else if (icsUrl) body.append("ics_url", icsUrl.trim());
      try {
        return await apiFetch<AgendaImportPreview>(AGENDA.IMPORT_PREVIEW(orgId), { method: "POST", body });
      } catch (error) {
        throw toAgendaError(error, "No se pudo leer el fichero.");
      }
    },
  });
}

export interface CommitInput {
  token: string;
  skipInvalid: boolean;
}

export function useAgendaImportCommit(
  orgId: number | string,
): UseMutationResult<AgendaImportCommit, AgendaError, CommitInput> {
  const queryClient = useQueryClient();
  return useMutation<AgendaImportCommit, AgendaError, CommitInput>({
    mutationFn: async ({ token, skipInvalid }) => {
      try {
        return await apiFetch<AgendaImportCommit>(AGENDA.IMPORT_COMMIT(orgId), {
          method: "POST",
          body: { token, skip_invalid: skipInvalid },
        });
      } catch (error) {
        throw toAgendaError(error, "No se pudo publicar la agenda.");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["panel-agenda", String(orgId)] });
    },
  });
}

/** Plantilla CSV (`;`, UTF-8 con BOM) por `fetchWithAuth` + blob. */
export async function downloadAgendaTemplate(orgId: number | string): Promise<void> {
  let response: Response;
  try {
    response = await fetchWithAuth(AGENDA.TEMPLATE(orgId));
  } catch (error) {
    throw toAgendaError(error, "No se pudo descargar la plantilla.");
  }
  const blob = await response.blob();
  triggerDownload(blob, filenameFromContentDisposition(response.headers.get("Content-Disposition"), "plantilla-agenda.csv"));
}
