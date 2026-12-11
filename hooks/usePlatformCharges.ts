"use client";

/**
 * Cobros de suscripciones para la plataforma (solo `superadmin`,
 * `SUSCRIPCIONES.md` «Cobros y facturas»): lista plana de cobros pagados con
 * los datos fiscales del negocio (`?invoiced=true|false`), exportación CSV
 * para la gestoría con el mismo filtro y adjuntar la factura que Popyplan
 * emite fuera (número + PDF). El sistema no genera facturas.
 */
import { useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";

import { ApiError, apiFetch, fetchWithAuth } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { PLATAFORMA_COBROS } from "@/lib/api/endpoints";
import type { PlatformCharge } from "@/lib/api/types";
import { filenameFromContentDisposition } from "@/lib/download/filenameFrom";
import { triggerDownload } from "@/lib/download/triggerDownload";

export type PlatformChargesErrorKind = "sin_acceso" | "invalido" | "no_encontrado" | "desconocido";

export class PlatformChargesError extends Error {
  readonly kind: PlatformChargesErrorKind;
  readonly detail?: string;

  constructor(kind: PlatformChargesErrorKind, message: string, detail?: string) {
    super(message);
    this.name = "PlatformChargesError";
    this.kind = kind;
    this.detail = detail;
  }
}

function toError(error: unknown, fallback: string): PlatformChargesError {
  if (error instanceof ApiError) {
    const detail = detailOf(error);
    if (error.status === 403) return new PlatformChargesError("sin_acceso", "Solo el superadmin ve los cobros.");
    if (error.status === 400) return new PlatformChargesError("invalido", detail ?? "Revisa los datos.", detail);
    if (error.status === 404) return new PlatformChargesError("no_encontrado", "Ese cobro ya no existe.");
  }
  return new PlatformChargesError("desconocido", fallback);
}

/** `""` = todos; `true`/`false` = con o sin factura adjunta. */
export type InvoicedFilter = "" | "true" | "false";

function queryOf(invoiced: InvoicedFilter): string {
  return invoiced ? `?invoiced=${invoiced}` : "";
}

const KEY = "platform-charges";

export function usePlatformCharges(invoiced: InvoicedFilter): UseQueryResult<PlatformCharge[], PlatformChargesError> {
  return useQuery<PlatformCharge[], PlatformChargesError>({
    queryKey: [KEY, invoiced],
    queryFn: async () => {
      try {
        return await apiFetch<PlatformCharge[]>(`${PLATAFORMA_COBROS.LIST}${queryOf(invoiced)}`);
      } catch (error) {
        throw toError(error, "No se pudieron cargar los cobros.");
      }
    },
  });
}

/** CSV para la gestoría con el mismo filtro (`;`, UTF-8 con BOM). */
export async function downloadChargesCsv(invoiced: InvoicedFilter): Promise<void> {
  let response: Response;
  try {
    response = await fetchWithAuth(`${PLATAFORMA_COBROS.EXPORT}${queryOf(invoiced)}`);
  } catch (error) {
    throw toError(error, "No se pudo exportar los cobros.");
  }
  const blob = await response.blob();
  triggerDownload(blob, filenameFromContentDisposition(response.headers.get("Content-Disposition"), "cobros.csv"));
}

export function useExportCharges(): UseMutationResult<void, PlatformChargesError, InvoicedFilter> {
  return useMutation<void, PlatformChargesError, InvoicedFilter>({ mutationFn: downloadChargesCsv });
}

export interface AttachInvoiceInput {
  id: number;
  number: string;
  file: File;
}

export function useAttachInvoice(): UseMutationResult<PlatformCharge, PlatformChargesError, AttachInvoiceInput> {
  const queryClient = useQueryClient();
  return useMutation<PlatformCharge, PlatformChargesError, AttachInvoiceInput>({
    mutationFn: async ({ id, number, file }) => {
      const form = new FormData();
      form.append("number", number);
      form.append("file", file);
      try {
        return await apiFetch<PlatformCharge>(PLATAFORMA_COBROS.INVOICE(id), { method: "POST", body: form });
      } catch (error) {
        throw toError(error, "No se pudo adjuntar la factura.");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [KEY] });
    },
  });
}
