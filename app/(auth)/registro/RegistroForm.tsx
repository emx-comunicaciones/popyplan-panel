"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Footer } from "@/components/layout/Footer";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { Button } from "@/components/ui/Button";
import { LinkButton } from "@/components/ui/LinkButton";
import { useRegister, useResendVerification, useVerifyEmail, type RegistrationError } from "@/hooks/useRegistration";
import { isAdultBirthDate, latestAdultBirthDate } from "@/lib/auth/adult";
import { safeReturnTo } from "@/lib/auth/returnTo";

/** A dónde vuelve la persona tras verificar: el alta de negocio salvo que venga otro destino válido. */
const DEFAULT_RETURN_TO = "/negocio/alta";

const FIELD =
  "w-full rounded-md border border-border px-3 py-1.5 text-sm text-text-base focus-visible:outline-primary-700";
const LABEL = "mb-1 block text-sm font-medium text-text-form";

type Step = "form" | "verify" | "done";

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="mt-1 text-xs text-error">
      {message}
    </p>
  ) : null;
}

/**
 * Alta de cuenta desde la web (`POST /api/auth/registration/`): usuario,
 * correo, fecha de nacimiento (mayor de 18, igual que exige el backend) y
 * contraseña. Después pide el código de 6 dígitos que llega por correo
 * (`verify-email`) y manda a iniciar sesión con vuelta a `/negocio/alta`.
 * Los errores por campo del backend se pintan literales junto a su campo.
 */
export function RegistroForm() {
  const t = useTranslations("auth.register");
  const searchParams = useSearchParams();
  const returnTo = safeReturnTo(searchParams.get("returnTo")) ?? DEFAULT_RETURN_TO;
  const loginHref = `/login?returnTo=${encodeURIComponent(returnTo)}`;

  const register = useRegister();
  const verify = useVerifyEmail();
  const resend = useResendVerification();

  const [step, setStep] = useState<Step>("form");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [password1, setPassword1] = useState("");
  const [password2, setPassword2] = useState("");
  const [code, setCode] = useState("");
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const [resent, setResent] = useState(false);

  const serverFields = register.error?.kind === "invalido" ? register.error.fields : {};
  const fieldError = (name: string): string | undefined => localErrors[name] ?? serverFields[name];
  // Errores globales: del backend sin campo reconocido, o de límite de intentos.
  const formError = (error: RegistrationError | null): string | null => {
    if (!error) return null;
    if (error.kind === "demasiados_intentos") return t("errors.tooManyAttempts");
    if (error.kind === "invalido") {
      return Object.keys(error.fields).length > 0 ? null : (error.detail ?? t("errors.invalid"));
    }
    return t("errors.generic");
  };

  function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (register.isPending) return;
    const errors: Record<string, string> = {};
    if (!isAdultBirthDate(birthDate)) errors.birth_date = t("errors.underage");
    if (password1 !== password2) errors.password2 = t("errors.passwordMismatch");
    setLocalErrors(errors);
    if (Object.keys(errors).length > 0) return;
    register.mutate(
      {
        username: username.trim(),
        email: email.trim(),
        password1,
        password2,
        birth_date: birthDate,
      },
      {
        onSuccess: () => {
          setPassword1("");
          setPassword2("");
          setStep("verify");
        },
      },
    );
  }

  function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (verify.isPending || code.trim() === "" || email.trim() === "") return;
    verify.mutate({ email: email.trim(), code: code.trim() }, { onSuccess: () => setStep("done") });
  }

  function handleResend() {
    if (resend.isPending || email.trim() === "") return;
    setResent(false);
    resend.mutate({ email: email.trim() }, { onSuccess: () => setResent(true) });
  }

  const registerError = formError(register.error);

  return (
    <div className="flex min-h-screen flex-col bg-border-light">
      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-lg border border-border bg-white p-4 shadow-sm">
          <div className="mb-3 flex justify-end">
            <LanguageSwitcher />
          </div>
          <h1 className="mb-1 text-xl font-semibold text-text-base">{t("brand")}</h1>

          {step === "form" ? (
            <>
              <p className="mb-4 text-sm text-text-secondary">{t("subtitle")}</p>
              <form onSubmit={handleRegister} noValidate>
                <div className="mb-3">
                  <label htmlFor="register-username" className={LABEL}>
                    {t("usernameLabel")}
                  </label>
                  <input
                    id="register-username"
                    type="text"
                    autoComplete="username"
                    required
                    maxLength={150}
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    aria-invalid={fieldError("username") ? true : undefined}
                    aria-describedby={fieldError("username") ? "register-username-error" : undefined}
                    className={FIELD}
                  />
                  <FieldError id="register-username-error" message={fieldError("username")} />
                </div>
                <div className="mb-3">
                  <label htmlFor="register-email" className={LABEL}>
                    {t("emailLabel")}
                  </label>
                  <input
                    id="register-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    aria-invalid={fieldError("email") ? true : undefined}
                    aria-describedby={fieldError("email") ? "register-email-error" : undefined}
                    className={FIELD}
                  />
                  <FieldError id="register-email-error" message={fieldError("email")} />
                </div>
                <div className="mb-3">
                  <label htmlFor="register-birth" className={LABEL}>
                    {t("birthDateLabel")}
                  </label>
                  <input
                    id="register-birth"
                    type="date"
                    autoComplete="bday"
                    required
                    max={latestAdultBirthDate()}
                    value={birthDate}
                    onChange={(event) => setBirthDate(event.target.value)}
                    aria-invalid={fieldError("birth_date") ? true : undefined}
                    aria-describedby={fieldError("birth_date") ? "register-birth-error" : "register-birth-help"}
                    className={FIELD}
                  />
                  <p id="register-birth-help" className="mt-1 text-xs text-text-secondary">
                    {t("birthDateHelp")}
                  </p>
                  <FieldError id="register-birth-error" message={fieldError("birth_date")} />
                </div>
                <div className="mb-3">
                  <label htmlFor="register-password1" className={LABEL}>
                    {t("passwordLabel")}
                  </label>
                  <input
                    id="register-password1"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={password1}
                    onChange={(event) => setPassword1(event.target.value)}
                    aria-invalid={fieldError("password1") ? true : undefined}
                    aria-describedby={fieldError("password1") ? "register-password1-error" : undefined}
                    className={FIELD}
                  />
                  <FieldError id="register-password1-error" message={fieldError("password1")} />
                </div>
                <div className="mb-3">
                  <label htmlFor="register-password2" className={LABEL}>
                    {t("passwordRepeatLabel")}
                  </label>
                  <input
                    id="register-password2"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={password2}
                    onChange={(event) => setPassword2(event.target.value)}
                    aria-invalid={fieldError("password2") ? true : undefined}
                    aria-describedby={fieldError("password2") ? "register-password2-error" : undefined}
                    className={FIELD}
                  />
                  <FieldError id="register-password2-error" message={fieldError("password2")} />
                </div>
                {registerError ? (
                  <p role="alert" className="mb-3 text-sm text-error">
                    {registerError}
                  </p>
                ) : null}
                <Button type="submit" disabled={register.isPending} className="w-full">
                  {register.isPending ? t("submitting") : t("submit")}
                </Button>
              </form>
              <p className="mt-4 text-sm text-text-secondary">
                {t("haveAccount")}{" "}
                <Link href={loginHref} className="font-medium text-primary-700 underline underline-offset-2">
                  {t("loginLink")}
                </Link>
              </p>
              <p className="mt-2 text-sm text-text-secondary">
                <button
                  type="button"
                  onClick={() => setStep("verify")}
                  className="font-medium text-primary-700 underline underline-offset-2"
                >
                  {t("haveCode")}
                </button>
              </p>
            </>
          ) : null}

          {step === "verify" ? (
            <form onSubmit={handleVerify} noValidate>
              <h2 className="mb-1 text-base font-semibold text-text-base">{t("verifyTitle")}</h2>
              <p className="mb-3 text-sm text-text-secondary">
                {register.isIdle ? t("verifyIntroExisting") : t("verifyIntro", { email: email.trim() })}
              </p>
              {register.isIdle ? (
                <div className="mb-3">
                  <label htmlFor="verify-email" className={LABEL}>
                    {t("emailLabel")}
                  </label>
                  <input
                    id="verify-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={FIELD}
                  />
                </div>
              ) : null}
              <div className="mb-3">
                <label htmlFor="verify-code" className={LABEL}>
                  {t("codeLabel")}
                </label>
                <input
                  id="verify-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  aria-describedby={verify.isError ? "verify-code-error" : undefined}
                  className={FIELD}
                />
              </div>
              {verify.isError ? (
                <p id="verify-code-error" role="alert" className="mb-3 text-sm text-error">
                  {verify.error.kind === "demasiados_intentos"
                    ? t("errors.tooManyAttempts")
                    : (verify.error.detail ?? t("errors.invalidCode"))}
                </p>
              ) : null}
              <div className="flex flex-col gap-2">
                <Button type="submit" disabled={verify.isPending || code.trim() === "" || email.trim() === ""} className="w-full">
                  {verify.isPending ? t("verifying") : t("verify")}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={resend.isPending || email.trim() === ""}
                  onClick={handleResend}
                  className="w-full"
                >
                  {resend.isPending ? t("resending") : t("resend")}
                </Button>
              </div>
              {resent ? (
                <p role="status" className="mt-3 text-sm text-success">
                  {t("resent")}
                </p>
              ) : null}
              {resend.isError ? (
                <p role="alert" className="mt-3 text-sm text-error">
                  {t("errors.resend")}
                </p>
              ) : null}
            </form>
          ) : null}

          {step === "done" ? (
            <div role="status">
              <h2 className="mb-1 text-base font-semibold text-text-base">{t("doneTitle")}</h2>
              <p className="mb-3 text-sm text-text-secondary">{t("doneBody")}</p>
              <LinkButton href={loginHref} className="w-full">
                {t("doneCta")}
              </LinkButton>
            </div>
          ) : null}
        </div>
      </main>
      <Footer />
    </div>
  );
}
