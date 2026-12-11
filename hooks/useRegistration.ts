"use client";

/**
 * Alta de cuenta desde la web (`POST /api/auth/registration/`, público) y
 * confirmación del correo con el código de 6 dígitos que llega por email
 * (`POST /api/auth/verify-email/`, reenvío en
 * `POST /api/auth/resend-verification-email/`). El backend no manda un
 * enlace: la confirmación es un código, así que el panel lo pide en la
 * misma página. El registro no inicia sesión (la persona entra por el login
 * de siempre una vez verificado el correo).
 *
 * Los 400 traen los errores por campo de DRF (`username` ya existe, correo
 * repetido, contraseña débil, `birth_date` de menor de 18…): se guardan en
 * `fields` y viajan **literales**, en el idioma de la petición.
 */
import { useMutation, type UseMutationResult } from "@tanstack/react-query";

import { ApiError, apiFetch } from "@/lib/api/client";
import { detailOf } from "@/lib/api/drfError";
import { AUTH } from "@/lib/api/endpoints";

export type RegistrationErrorKind = "invalido" | "demasiados_intentos" | "desconocido";

export class RegistrationError extends Error {
  readonly kind: RegistrationErrorKind;
  readonly detail?: string;
  /** Primer mensaje del backend por campo (`email`, `birth_date`, `password1`…). */
  readonly fields: Record<string, string>;

  constructor(kind: RegistrationErrorKind, message: string, detail?: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "RegistrationError";
    this.kind = kind;
    this.detail = detail;
    this.fields = fields;
  }
}

export interface RegisterInput {
  username: string;
  email: string;
  password1: string;
  password2: string;
  birth_date: string;
  first_name?: string;
  last_name?: string;
}

function fieldErrorsOf(error: ApiError): Record<string, string> {
  const body = error.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) return {};
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    if (Array.isArray(value) && typeof value[0] === "string") fields[key] = value[0];
    else if (typeof value === "string" && key !== "detail") fields[key] = value;
  }
  return fields;
}

function toRegistrationError(error: unknown, fallback: string): RegistrationError {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return new RegistrationError("demasiados_intentos", "Demasiados intentos; espera un minuto.");
    }
    if (error.status === 400) {
      return new RegistrationError(
        "invalido",
        "Revisa los datos: alguno no es válido.",
        detailOf(error),
        fieldErrorsOf(error),
      );
    }
    // El mensaje de `verify-email` viaja en `message`, no en `detail`.
    const body = error.body as { message?: unknown } | null;
    if (typeof body?.message === "string") return new RegistrationError("desconocido", fallback, body.message);
  }
  return new RegistrationError("desconocido", fallback);
}

export function useRegister(): UseMutationResult<unknown, RegistrationError, RegisterInput> {
  return useMutation<unknown, RegistrationError, RegisterInput>({
    mutationFn: async (input) => {
      try {
        return await apiFetch(AUTH.REGISTRATION, { method: "POST", body: input });
      } catch (error) {
        throw toRegistrationError(error, "No se pudo crear la cuenta.");
      }
    },
  });
}

export function useVerifyEmail(): UseMutationResult<unknown, RegistrationError, { email: string; code: string }> {
  return useMutation<unknown, RegistrationError, { email: string; code: string }>({
    mutationFn: async (input) => {
      try {
        return await apiFetch(AUTH.VERIFY_EMAIL, { method: "POST", body: input });
      } catch (error) {
        // Un 400 de `verify-email` es «código inválido o caducado».
        if (error instanceof ApiError && error.status === 400) {
          const body = error.body as { message?: unknown } | null;
          throw new RegistrationError(
            "invalido",
            "El código no es válido o ha caducado.",
            typeof body?.message === "string" ? body.message : undefined,
          );
        }
        throw toRegistrationError(error, "No se pudo verificar el correo.");
      }
    },
  });
}

export function useResendVerification(): UseMutationResult<unknown, RegistrationError, { email: string }> {
  return useMutation<unknown, RegistrationError, { email: string }>({
    mutationFn: async (input) => {
      try {
        return await apiFetch(AUTH.RESEND_VERIFICATION, { method: "POST", body: input });
      } catch (error) {
        throw toRegistrationError(error, "No se pudo reenviar el código.");
      }
    },
  });
}
