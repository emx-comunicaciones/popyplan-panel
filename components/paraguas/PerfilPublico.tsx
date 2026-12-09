"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { useParaguasProfile, useUpdateParaguasProfile } from "@/hooks/useParaguasProfile";
import type { ParaguasProfile, ParaguasProfileWrite } from "@/lib/api/types";
import { HTTPS_URL_MAX_LENGTH, isHttpsUrl } from "@/lib/net/httpsUrl";
import { isValidPhone } from "@/lib/organizations/phone";
import {
  LOGO_ALLOWED_EXTENSIONS,
  LOGO_MAX_MB,
  validateLogoFile,
  type LogoFileErrorKind,
} from "@/lib/organizations/validateLogo";

const DEFAULT_PRIMARY = "#1FB3AE";
const DEFAULT_SECONDARY = "#72C9EE";
const PUBLIC_DESCRIPTION_MAX = 1000;
const FIELD = "w-full rounded-md border border-border px-3 py-1.5 text-[15px] focus-visible:outline-primary-700";
const LABEL = "mb-1 block text-sm font-medium text-text-form";

const LOGO_ERROR_KEYS: Record<LogoFileErrorKind, string> = {
  tipo_no_permitido: "entidad.configuracion.logoBadType",
  demasiado_grande: "entidad.configuracion.logoTooLarge",
};

interface Draft {
  description: string;
  primary_color: string;
  secondary_color: string;
  website: string;
  contact_email: string;
  listed_in_directory: boolean;
  public_description: string;
  public_website: string;
  public_email: string;
  public_phone: string;
}

function draftOf(profile: ParaguasProfile): Draft {
  return {
    description: profile.description ?? "",
    primary_color: profile.primary_color || DEFAULT_PRIMARY,
    secondary_color: profile.secondary_color || DEFAULT_SECONDARY,
    website: profile.website ?? "",
    contact_email: profile.contact_email ?? "",
    listed_in_directory: profile.listed_in_directory ?? false,
    public_description: profile.public_description ?? "",
    public_website: profile.public_website ?? "",
    public_email: profile.public_email ?? "",
    public_phone: profile.public_phone ?? "",
  };
}

function PerfilForm({ orgId, profile }: { orgId: number | string; profile: ParaguasProfile }) {
  const t = useTranslations("paraguas.perfil");
  const tAll = useTranslations();
  const update = useUpdateParaguasProfile(orgId);
  const original = draftOf(profile);
  const [draft, setDraft] = useState<Draft>(original);
  const [logo, setLogo] = useState<File | null>(null);
  const [logoError, setLogoError] = useState<LogoFileErrorKind | null>(null);
  const websiteErrorId = useId();
  const publicWebsiteErrorId = useId();
  const phoneHintId = useId();

  const websiteInvalid = !isHttpsUrl(draft.website);
  const publicWebsiteInvalid = !isHttpsUrl(draft.public_website);
  const phoneInvalid = !isValidPhone(draft.public_phone);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function handleLogoChange(files: FileList | null) {
    const file = files?.[0] ?? null;
    const problem = file ? validateLogoFile(file) : null;
    setLogoError(problem);
    setLogo(problem ? null : file);
  }

  /** Solo viajan los campos que cambiaron (y el logo si se eligió uno). */
  function changedFields(): ParaguasProfileWrite {
    const diff: Record<string, unknown> = {};
    for (const key of Object.keys(draft) as (keyof Draft)[]) {
      const value = typeof draft[key] === "string" ? (draft[key] as string).trim() : draft[key];
      if (value !== original[key]) diff[key] = value;
    }
    return diff as ParaguasProfileWrite;
  }

  const hasChanges = logo !== null || Object.keys(changedFields()).length > 0;
  const canSubmit = hasChanges && !websiteInvalid && !publicWebsiteInvalid && !phoneInvalid && !update.isPending;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    const fields = changedFields();
    if (logo) fields.logo = logo;
    update.mutate(fields, { onSuccess: () => setLogo(null) });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Card title={t("brandTitle")}>
        <div className="flex flex-col gap-3">
          <div>
            <label htmlFor="perfil-description" className={LABEL}>
              {t("description")}
            </label>
            <textarea
              id="perfil-description"
              rows={3}
              value={draft.description}
              onChange={(e) => set("description", e.target.value)}
              className={FIELD}
            />
          </div>
          <div>
            <label htmlFor="perfil-logo" className={LABEL}>
              {t("logo")}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {profile.logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- logo remoto de origen variable
                <img src={profile.logo} alt={tAll("entidad.configuracion.logoAlt")} className="h-16 w-16 rounded-full border border-border object-contain" />
              ) : null}
              <input
                id="perfil-logo"
                type="file"
                accept={LOGO_ALLOWED_EXTENSIONS.map((extension) => `.${extension}`).join(",")}
                onChange={(e) => handleLogoChange(e.target.files)}
                className="block max-w-full text-sm"
              />
            </div>
            <p className="mt-1 text-xs text-text-secondary">
              {tAll("entidad.configuracion.logoHint", { extensions: LOGO_ALLOWED_EXTENSIONS.join(", "), max: LOGO_MAX_MB })}
            </p>
            {logoError ? (
              <p role="alert" className="mt-1 text-xs text-error">
                {tAll(LOGO_ERROR_KEYS[logoError], { extensions: LOGO_ALLOWED_EXTENSIONS.join(", "), max: LOGO_MAX_MB })}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-4">
            <div>
              <label htmlFor="perfil-primary" className={LABEL}>
                {tAll("entidad.configuracion.primaryColorLabel")}
              </label>
              <input id="perfil-primary" type="color" value={draft.primary_color} onChange={(e) => set("primary_color", e.target.value)} className="h-8 w-14 rounded-md border border-border" />
            </div>
            <div>
              <label htmlFor="perfil-secondary" className={LABEL}>
                {tAll("entidad.configuracion.secondaryColorLabel")}
              </label>
              <input id="perfil-secondary" type="color" value={draft.secondary_color} onChange={(e) => set("secondary_color", e.target.value)} className="h-8 w-14 rounded-md border border-border" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="perfil-website" className={LABEL}>
                {t("website")}
              </label>
              <input
                id="perfil-website"
                type="url"
                inputMode="url"
                maxLength={HTTPS_URL_MAX_LENGTH}
                value={draft.website}
                onChange={(e) => set("website", e.target.value)}
                aria-invalid={websiteInvalid || undefined}
                aria-describedby={websiteInvalid ? websiteErrorId : undefined}
                className={FIELD}
              />
              {websiteInvalid ? (
                <p id={websiteErrorId} role="alert" className="mt-1 text-xs text-error">
                  {t("websiteHttps")}
                </p>
              ) : null}
            </div>
            <div>
              <label htmlFor="perfil-email" className={LABEL}>
                {t("email")}
              </label>
              <input id="perfil-email" type="email" value={draft.contact_email} onChange={(e) => set("contact_email", e.target.value)} className={FIELD} />
            </div>
          </div>
        </div>
      </Card>

      <Card title={t("directoryTitle")}>
        <div className="flex flex-col gap-3">
          <div>
            <label className="flex items-center gap-2 text-[15px] font-medium text-text-base">
              <input
                type="checkbox"
                role="switch"
                checked={draft.listed_in_directory}
                onChange={(e) => set("listed_in_directory", e.target.checked)}
              />
              {t("listed")}
            </label>
            <p className="mt-1 text-xs text-text-secondary">
              {draft.listed_in_directory ? t("listedOn") : t("listedOff")}
            </p>
          </div>
          <p className="text-sm text-text-secondary">{t("directoryNever")}</p>
          <div>
            <label htmlFor="perfil-public-description" className={LABEL}>
              {t("publicDescription")}
            </label>
            <textarea
              id="perfil-public-description"
              rows={3}
              maxLength={PUBLIC_DESCRIPTION_MAX}
              value={draft.public_description}
              onChange={(e) => set("public_description", e.target.value)}
              className={FIELD}
            />
            <p className="mt-1 text-xs text-text-secondary">
              {tAll("entidad.configuracion.directorio.descriptionCount", {
                count: draft.public_description.length,
                max: PUBLIC_DESCRIPTION_MAX,
              })}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="perfil-public-website" className={LABEL}>
                {t("publicWebsite")}
              </label>
              <input
                id="perfil-public-website"
                type="url"
                inputMode="url"
                maxLength={HTTPS_URL_MAX_LENGTH}
                value={draft.public_website}
                onChange={(e) => set("public_website", e.target.value)}
                aria-invalid={publicWebsiteInvalid || undefined}
                aria-describedby={publicWebsiteInvalid ? publicWebsiteErrorId : undefined}
                className={FIELD}
              />
              {publicWebsiteInvalid ? (
                <p id={publicWebsiteErrorId} role="alert" className="mt-1 text-xs text-error">
                  {t("websiteHttps")}
                </p>
              ) : null}
            </div>
            <div>
              <label htmlFor="perfil-public-email" className={LABEL}>
                {t("publicEmail")}
              </label>
              <input id="perfil-public-email" type="email" value={draft.public_email} onChange={(e) => set("public_email", e.target.value)} className={FIELD} />
            </div>
            <div>
              <label htmlFor="perfil-public-phone" className={LABEL}>
                {t("publicPhone")}
              </label>
              <input
                id="perfil-public-phone"
                type="tel"
                maxLength={20}
                value={draft.public_phone}
                onChange={(e) => set("public_phone", e.target.value)}
                aria-invalid={phoneInvalid || undefined}
                aria-describedby={phoneHintId}
                className={FIELD}
              />
              <p id={phoneHintId} role={phoneInvalid ? "alert" : undefined} className={`mt-1 text-xs ${phoneInvalid ? "text-error" : "text-text-secondary"}`}>
                {phoneInvalid ? tAll("common.phoneInvalid") : t("publicPhoneHint")}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <div>
        <Button type="submit" disabled={!canSubmit} className="w-full sm:w-auto">
          {update.isPending ? t("saving") : t("save")}
        </Button>
      </div>
      {update.isError ? (
        <p role="alert" className="text-sm text-error">
          {update.error.detail ?? t(update.error.kind === "sin_acceso" ? "errorForbidden" : "errorGeneric")}
        </p>
      ) : null}
      {update.isSuccess ? (
        <p role="status" className="text-sm text-success">
          {t("saved")}
        </p>
      ) : null}
    </form>
  );
}

/**
 * «Perfil público» del ayuntamiento (`GET`/`PATCH
 * /api/panel/paraguas/{org}/perfil/`, solo la persona titular): descripción,
 * logo, colores, web y correo, salir o no en el directorio del municipio y lo
 * que ese directorio enseña (`public_*`). Nunca se editan aquí el territorio,
 * el nivel, la verificación, el CIF ni el municipio. Un error del backend
 * (color, https, teléfono…) sale literal junto al botón.
 */
export function PerfilPublico({ orgId }: { orgId: number | string }) {
  const t = useTranslations("paraguas.perfil");
  const profile = useParaguasProfile(orgId);

  if (profile.isPending) return <p className="text-[15px] text-text-secondary">{t("loading")}</p>;
  if (profile.isError) {
    return (
      <ErrorState
        title={t("loadError")}
        description={profile.error.detail ?? t(profile.error.kind === "sin_acceso" ? "errorForbidden" : "loadErrorGeneric")}
        action={
          <Button variant="secondary" onClick={() => profile.refetch()} className="mt-2">
            {t("retry")}
          </Button>
        }
      />
    );
  }
  return <PerfilForm key={profile.data.id} orgId={orgId} profile={profile.data} />;
}
