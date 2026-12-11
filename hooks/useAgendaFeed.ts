"use client";

/**
 * Calendario iCal que se sincroniza cada día con la agenda municipal
 * (`/api/panel/paraguas/{org_id}/actividades/feed/`, `NEGOCIOS.md` §6.9,
 * rol `publicar_actividades`, solo administraciones): `GET` (404 si no hay
 * calendario configurado, que **no es un error**: es «sin configurar»), `PUT
 * {url, active?}` crea o cambia (reactivar o cambiar la dirección pone a cero
 * los fallos), `DELETE` lo borra y `POST feed/sync/` lo sincroniza ahora.
 * Un fallo del propio calendario no es un 4xx: la sincronización responde 200
 * con `status: "error"` y el resumen. Tras 3 fallos seguidos el backend lo
 * desactiva y avisa por correo. Los 400 (no es https, red privada) viajan
 * literales (`detailOf`).
 */
import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { AGENDA } from "@/lib/api/endpoints";
import type { AgendaFeed, AgendaFeedSync } from "@/lib/api/types";

export type AgendaFeedErrorKind = "invalido" | "sin_acceso" | "sin_calendario" | "desconocido";

export class AgendaFeedError extends Error {
  readonly kind: AgendaFeedErrorKind;
  readonly detail?: string;

  constructor(kind: AgendaFeedErrorKind, message: string, detail?: string) {
    super(message);
    this.name = "AgendaFeedError";
    this.kind = kind;
    this.detail = detail;
  }
}

function toFeedError(error: unknown, fallback: string): AgendaFeedError {
  if (error instanceof ApiError) {
    const detail = detailOf(error);
    if (error.status === 400) return new AgendaFeedError("invalido", detail ?? "Revisa la dirección del calendario.", detail);
    if (error.status === 403) return new AgendaFeedError("sin_acceso", "No puedes gestionar el calendario de la agenda.", detail);
    if (error.status === 404) return new AgendaFeedError("sin_calendario", "No hay ningún calendario configurado.");
  }
  return new AgendaFeedError("desconocido", fallback);
}

const feedKey = (orgId: number | string) => ["agenda-feed", String(orgId)] as const;

/** El calendario configurado, o `null` si no hay (404). Cualquier otro fallo es un error de la consulta. */
export function useAgendaFeed(orgId: number | string): UseQueryResult<AgendaFeed | null, AgendaFeedError> {
  return useQuery<AgendaFeed | null, AgendaFeedError>({
    queryKey: feedKey(orgId),
    queryFn: async () => {
      try {
        return await apiFetch<AgendaFeed>(AGENDA.FEED(orgId));
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw toFeedError(error, "No se pudo cargar el calendario.");
      }
    },
  });
}

export interface SaveFeedInput {
  url: string;
  active: boolean;
}

export function useSaveAgendaFeed(orgId: number | string): UseMutationResult<AgendaFeed, AgendaFeedError, SaveFeedInput> {
  const queryClient = useQueryClient();
  return useMutation<AgendaFeed, AgendaFeedError, SaveFeedInput>({
    mutationFn: async (input) => {
      try {
        return await apiFetch<AgendaFeed>(AGENDA.FEED(orgId), { method: "PUT", body: input });
      } catch (error) {
        throw toFeedError(error, "No se pudo guardar el calendario.");
      }
    },
    onSuccess: (feed) => {
      queryClient.setQueryData(feedKey(orgId), feed);
    },
  });
}

export function useDeleteAgendaFeed(orgId: number | string): UseMutationResult<void, AgendaFeedError, void> {
  const queryClient = useQueryClient();
  return useMutation<void, AgendaFeedError, void>({
    mutationFn: async () => {
      try {
        await apiFetch<void>(AGENDA.FEED(orgId), { method: "DELETE" });
      } catch (error) {
        throw toFeedError(error, "No se pudo borrar el calendario.");
      }
    },
    onSuccess: () => {
      queryClient.setQueryData(feedKey(orgId), null);
    },
  });
}

/** «Sincronizar ahora»: refleja el feed devuelto y vuelve a pedir la agenda (puede haber actividades nuevas). */
export function useSyncAgendaFeed(orgId: number | string): UseMutationResult<AgendaFeedSync, AgendaFeedError, void> {
  const queryClient = useQueryClient();
  return useMutation<AgendaFeedSync, AgendaFeedError, void>({
    mutationFn: async () => {
      try {
        return await apiFetch<AgendaFeedSync>(AGENDA.FEED_SYNC(orgId), { method: "POST" });
      } catch (error) {
        throw toFeedError(error, "No se pudo sincronizar el calendario.");
      }
    },
    onSuccess: (result) => {
      queryClient.setQueryData(feedKey(orgId), result.feed);
      void queryClient.invalidateQueries({ queryKey: ["panel-agenda", String(orgId)] });
    },
  });
}
