"use client";

/**
 * Perfil público del ayuntamiento (`GET`/`PATCH
 * /api/panel/paraguas/{org_id}/perfil/`, `NEGOCIOS.md` §6.10): descripción,
 * logo, colores, web, correo, salir en el directorio y lo que enseña el
 * directorio público (`public_*`). Solo la persona titular de una
 * administración. Con logo la petición pasa a `multipart/form-data`; sin él va
 * como JSON, y solo viajan los campos que cambiaron. Un 400 (color no hex, web
 * sin https, teléfono…) trae el mensaje del backend, que se pinta literal.
 */
import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { PARAGUAS_PERFIL } from "@/lib/api/endpoints";
import type { ParaguasProfile, ParaguasProfileWrite } from "@/lib/api/types";

export type ParaguasProfileErrorKind = "invalido" | "sin_acceso" | "desconocido";

export class ParaguasProfileError extends Error {
  readonly kind: ParaguasProfileErrorKind;
  readonly detail?: string;

  constructor(kind: ParaguasProfileErrorKind, message: string, detail?: string) {
    super(message);
    this.name = "ParaguasProfileError";
    this.kind = kind;
    this.detail = detail;
  }
}

function toProfileError(error: unknown, fallback: string): ParaguasProfileError {
  if (error instanceof ApiError) {
    const detail = detailOf(error);
    if (error.status === 400) return new ParaguasProfileError("invalido", detail ?? "Revisa los datos: alguno no es válido.", detail);
    if (error.status === 403 || error.status === 404) {
      return new ParaguasProfileError("sin_acceso", "No puedes editar el perfil de este ayuntamiento.", detail);
    }
  }
  return new ParaguasProfileError("desconocido", fallback);
}

function toBody(fields: ParaguasProfileWrite): Record<string, unknown> | FormData {
  const { logo, ...rest } = fields;
  if (!logo) return Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined));
  const form = new FormData();
  for (const [key, value] of Object.entries(rest)) {
    if (value !== undefined) form.append(key, String(value));
  }
  form.append("logo", logo);
  return form;
}

const profileKey = (orgId: number | string) => ["paraguas-profile", String(orgId)] as const;

export function useParaguasProfile(orgId: number | string): UseQueryResult<ParaguasProfile, ParaguasProfileError> {
  return useQuery<ParaguasProfile, ParaguasProfileError>({
    queryKey: profileKey(orgId),
    queryFn: async () => {
      try {
        return await apiFetch<ParaguasProfile>(PARAGUAS_PERFIL.DETAIL(orgId));
      } catch (error) {
        throw toProfileError(error, "No se pudo cargar el perfil.");
      }
    },
  });
}

export function useUpdateParaguasProfile(
  orgId: number | string,
): UseMutationResult<ParaguasProfile, ParaguasProfileError, ParaguasProfileWrite> {
  const queryClient = useQueryClient();
  return useMutation<ParaguasProfile, ParaguasProfileError, ParaguasProfileWrite>({
    mutationFn: async (fields) => {
      try {
        return await apiFetch<ParaguasProfile>(PARAGUAS_PERFIL.DETAIL(orgId), { method: "PATCH", body: toBody(fields) });
      } catch (error) {
        throw toProfileError(error, "No se pudieron guardar los cambios.");
      }
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(profileKey(orgId), profile);
      // La cabecera del área y el directorio leen la ficha de la organización.
      void queryClient.invalidateQueries({ queryKey: ["panel-organization"] });
    },
  });
}
