/**
 * Enlaces que el panel manda al backend y que luego se enlazan en la app
 * o en la ficha pública (`Event.external_url`, `Organization.public_website`):
 * vacío vale; si no, tiene que empezar por `https://` y caber en 500
 * caracteres. Mismo criterio que `validate_external_url` /
 * `validate_public_website` del backend (`startswith('https://')` sin
 * distinguir mayúsculas): un `http:` o un `javascript:` nunca se enlaza.
 */
export const HTTPS_URL_MAX_LENGTH = 500;

export function isHttpsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === "") return true;
  return trimmed.length <= HTTPS_URL_MAX_LENGTH && trimmed.toLowerCase().startsWith("https://");
}
