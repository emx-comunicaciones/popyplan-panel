/**
 * Blob «solo de descarga»: mismo contenido con tipo `application/octet-stream`.
 *
 * Un `Blob` hereda el `Content-Type` de la respuesta y una URL `blob:` es del
 * origen del panel. Si el tipo lo eligió quien subió el fichero (`text/html`,
 * `image/svg+xml`…), abrirlo en el navegador ejecutaría su script con acceso a
 * la sesión del panel (auditoría 2026-12, hallazgo 3). Toda descarga de un
 * fichero subido por usuarios pasa por aquí antes de `triggerDownload`, que
 * además lo guarda con `<a download>` y nunca lo navega.
 */
export function asDownloadBlob(blob: Blob): Blob {
  return new Blob([blob], { type: "application/octet-stream" });
}

/**
 * Tipos que se pueden previsualizar en línea sin ejecutar código: PDF y
 * imágenes de mapa de bits. Nada de SVG (lleva script), HTML ni XML.
 */
const INLINE_PREVIEW_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

/** Tipo en minúsculas y sin parámetros (`image/png; charset=…`). */
export function baseMimeType(type: string): string {
  return type.split(";")[0].trim().toLowerCase();
}

/** Devuelve el tipo previsualizable de un blob, o `null` si no está en la lista. */
export function inlinePreviewType(blob: Blob): string | null {
  const type = baseMimeType(blob.type);
  return INLINE_PREVIEW_TYPES.has(type) ? type : null;
}
