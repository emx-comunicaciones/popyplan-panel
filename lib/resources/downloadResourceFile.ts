import { apiBaseUrl } from "@/lib/api/baseUrl";
import { fetchWithAuth } from "@/lib/api/client";
import { asDownloadBlob } from "@/lib/download/downloadBlob";
import { filenameFromContentDisposition } from "@/lib/download/filenameFrom";
import { triggerDownload } from "@/lib/download/triggerDownload";

/**
 * Descarga del fichero de un recurso de la Biblioteca. Desde el backend de
 * 2026-12 `EntityResource.file` es una URL de API
 * (`/api/organizations/{org}/resources/{id}/file/`) que exige sesión: un
 * `<a href>` iría sin `Authorization` y daría 401, así que se pide con
 * `fetchWithAuth` y se guarda con `triggerDownload`.
 *
 * Solo se acepta una URL del propio API con esa forma: el `Bearer` nunca
 * viaja a otro host ni a otra ruta.
 */
const FILE_PATH = /^\/api\/organizations\/[^/]+\/resources\/[^/]+\/file\/$/;

export class ResourceFileUrlError extends Error {
  constructor() {
    super("URL de fichero de recurso no válida");
    this.name = "ResourceFileUrlError";
  }
}

/** Ruta de API (para `fetchWithAuth`) de la URL que trae el JSON, o lanza. */
export function resourceFilePath(fileUrl: string): string {
  const base = new URL(apiBaseUrl());
  let url: URL;
  try {
    url = new URL(fileUrl, base);
  } catch {
    throw new ResourceFileUrlError();
  }
  if (url.origin !== base.origin || !FILE_PATH.test(url.pathname)) throw new ResourceFileUrlError();
  return url.pathname;
}

export async function downloadResourceFile(fileUrl: string, fallbackName: string): Promise<void> {
  const path = resourceFilePath(fileUrl);
  const response = await fetchWithAuth(path);
  const blob = await response.blob();
  triggerDownload(
    asDownloadBlob(blob),
    filenameFromContentDisposition(response.headers.get("Content-Disposition"), fallbackName),
  );
}
