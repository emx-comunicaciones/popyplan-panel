"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { SedeSelector } from "@/components/plataforma/SedeSelector";
import { Button } from "@/components/ui/Button";
import type { BusinessError } from "@/hooks/useBusiness";
import type { Business, BusinessCategory, BusinessWriteFields } from "@/lib/api/types";
import { isValidPhone } from "@/lib/organizations/phone";
import {
  LOGO_ALLOWED_EXTENSIONS,
  LOGO_MAX_MB,
  validateLogoFile,
  type LogoFileErrorKind,
} from "@/lib/organizations/validateLogo";
import { HTTPS_URL_MAX_LENGTH, isHttpsUrl } from "@/lib/net/httpsUrl";

export const BUSINESS_CATEGORIES: readonly BusinessCategory[] = [
  "sports",
  "leisure",
  "culture",
  "health_wellness",
  "food",
  "tourism",
  "training",
  "other",
];

export const CATEGORY_KEYS: Record<BusinessCategory, string> = {
  sports: "negocio.categories.sports",
  leisure: "negocio.categories.leisure",
  culture: "negocio.categories.culture",
  health_wellness: "negocio.categories.health_wellness",
  food: "negocio.categories.food",
  tourism: "negocio.categories.tourism",
  training: "negocio.categories.training",
  other: "negocio.categories.other",
};

const LOGO_ERROR_KEYS: Record<LogoFileErrorKind, string> = {
  tipo_no_permitido: "entidad.configuracion.logoBadType",
  demasiado_grande: "entidad.configuracion.logoTooLarge",
};

const DEFAULT_PRIMARY = "#1FB3AE";
const DEFAULT_SECONDARY = "#72C9EE";
const FIELD = "w-full rounded-md border border-border px-3 py-1.5 text-[15px] focus-visible:outline-primary-700";
const LABEL = "mb-1 block text-sm font-medium text-text-form";

export interface BusinessFormProps {
  /** `create`: con CIF y nombre obligatorios. `edit`: sin CIF (no se cambia). */
  mode: "create" | "edit";
  /** Ficha actual (solo en `edit`). */
  business?: Business;
  pending: boolean;
  error: BusinessError | null;
  saved?: boolean;
  submitLabel: string;
  onSubmit: (fields: BusinessWriteFields) => void;
}

/**
 * Datos y marca de un negocio: alta (`/negocio/alta`) y «Marca y datos». El
 * logo viaja solo si se elige uno nuevo (la petición pasa a multipart). Un
 * error del backend (CIF inválido o repetido, marca bloqueada sin
 * suscripción…) se pinta literal junto al botón.
 */
export function BusinessForm({ mode, business, pending, error, saved, submitLabel, onSubmit }: BusinessFormProps) {
  const t = useTranslations();
  const sedeHintId = useId();
  const logoHintId = useId();
  const [name, setName] = useState(business?.name ?? "");
  const [cif, setCif] = useState("");
  const [place, setPlace] = useState<string | null>(business?.place?.ine_code ?? null);
  const [category, setCategory] = useState<BusinessCategory>(business?.business_category ?? "other");
  const [description, setDescription] = useState(business?.description ?? "");
  const [address, setAddress] = useState(business?.address ?? "");
  const [website, setWebsite] = useState(business?.website ?? "");
  const [phone, setPhone] = useState(business?.phone_public ?? "");
  const [email, setEmail] = useState(business?.contact_email ?? "");
  const [primary, setPrimary] = useState(business?.primary_color || DEFAULT_PRIMARY);
  const [secondary, setSecondary] = useState(business?.secondary_color || DEFAULT_SECONDARY);
  const [logo, setLogo] = useState<File | null>(null);
  const [logoError, setLogoError] = useState<LogoFileErrorKind | null>(null);

  const phoneInvalid = !isValidPhone(phone);
  const websiteInvalid = !isHttpsUrl(website);
  const canSubmit =
    name.trim().length > 0 &&
    (mode === "edit" || cif.trim().length > 0) &&
    place !== null &&
    !phoneInvalid &&
    !websiteInvalid;

  function handleLogoChange(files: FileList | null) {
    const file = files?.[0] ?? null;
    const problem = file ? validateLogoFile(file) : null;
    setLogoError(problem);
    setLogo(problem ? null : file);
  }

  const current: BusinessWriteFields = {
    name: name.trim(),
    place: place ?? undefined,
    business_category: category,
    description: description.trim(),
    address: address.trim(),
    website: website.trim(),
    phone_public: phone.trim(),
    contact_email: email.trim(),
    primary_color: primary,
    secondary_color: secondary,
  };

  /**
   * Al editar solo viajan los campos que cambiaron: sin suscripción activa y
   * con planes publicados el backend rechaza tocar nombre, logo y colores, y
   * mandarlos siempre bloquearía un simple cambio de teléfono.
   */
  function changedFields(): BusinessWriteFields {
    if (mode === "create" || !business) {
      // En el alta los opcionales vacíos no viajan (`website` vacío no es una URL válida).
      const filled = Object.fromEntries(Object.entries(current).filter(([, value]) => value !== ""));
      return { ...filled, cif: cif.trim() } as BusinessWriteFields;
    }
    const original: BusinessWriteFields = {
      name: business.name,
      place: business.place?.ine_code,
      business_category: business.business_category,
      description: business.description,
      address: business.address,
      website: business.website,
      phone_public: business.phone_public,
      contact_email: business.contact_email,
      primary_color: business.primary_color || DEFAULT_PRIMARY,
      secondary_color: business.secondary_color || DEFAULT_SECONDARY,
    };
    const diff: Record<string, unknown> = {};
    for (const key of Object.keys(current) as (keyof BusinessWriteFields)[]) {
      if (current[key] !== original[key]) diff[key] = current[key];
    }
    return diff as BusinessWriteFields;
  }

  const hasChanges = mode === "create" || logo !== null || Object.keys(changedFields()).length > 0;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || !hasChanges || pending) return;
    const fields = changedFields();
    if (logo) fields.logo = logo;
    onSubmit(fields);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="negocio-name" className={LABEL}>
            {t("negocio.form.name")}
          </label>
          <input id="negocio-name" type="text" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
        </div>
        {mode === "create" ? (
          <div>
            <label htmlFor="negocio-cif" className={LABEL}>
              {t("negocio.form.cif")}
            </label>
            <input id="negocio-cif" type="text" required maxLength={30} value={cif} onChange={(e) => setCif(e.target.value)} className={FIELD} />
            <p className="mt-1 text-xs text-text-secondary">{t("negocio.form.cifHint")}</p>
          </div>
        ) : (
          <div>
            <p className={LABEL}>{t("negocio.form.cif")}</p>
            <p className="py-1.5 text-[15px] text-text-base">{business?.cif}</p>
          </div>
        )}
      </div>

      <div>
        <SedeSelector id="negocio-place" value={place} onChange={setPlace} hintId={place === null ? sedeHintId : undefined} />
        {place === null ? (
          <p id={sedeHintId} className="mt-1 text-xs text-text-secondary">
            {t("negocio.form.placeRequired")}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor="negocio-category" className={LABEL}>
          {t("negocio.form.category")}
        </label>
        <select
          id="negocio-category"
          value={category}
          onChange={(e) => setCategory(e.target.value as BusinessCategory)}
          className={FIELD}
        >
          {BUSINESS_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {t(CATEGORY_KEYS[value])}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="negocio-description" className={LABEL}>
          {t("negocio.form.description")}
        </label>
        <textarea id="negocio-description" rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className={FIELD} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="negocio-address" className={LABEL}>
            {t("negocio.form.address")}
          </label>
          <input id="negocio-address" type="text" maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} className={FIELD} />
        </div>
        <div>
          <label htmlFor="negocio-website" className={LABEL}>
            {t("negocio.form.website")}
          </label>
          <input
            id="negocio-website"
            type="url"
            inputMode="url"
            maxLength={HTTPS_URL_MAX_LENGTH}
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            aria-invalid={websiteInvalid || undefined}
            aria-describedby={websiteInvalid ? "negocio-website-error" : undefined}
            className={FIELD}
          />
          {websiteInvalid ? (
            <p id="negocio-website-error" role="alert" className="mt-1 text-xs text-error">
              {t("negocio.form.websiteHttps")}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor="negocio-phone" className={LABEL}>
            {t("negocio.form.phone")}
          </label>
          <input
            id="negocio-phone"
            type="tel"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={phoneInvalid || undefined}
            aria-describedby={phoneInvalid ? "negocio-phone-error" : undefined}
            className={FIELD}
          />
          {phoneInvalid ? (
            <p id="negocio-phone-error" role="alert" className="mt-1 text-xs text-error">
              {t("common.phoneInvalid")}
            </p>
          ) : null}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="negocio-email" className={LABEL}>
            {t("negocio.form.email")}
          </label>
          <input id="negocio-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
          <p className="mt-1 text-xs text-text-secondary">{t("negocio.form.publicHint")}</p>
        </div>
      </div>

      <div>
        <label htmlFor="negocio-logo" className={LABEL}>
          {t("negocio.form.logo")}
        </label>
        <div className="flex flex-wrap items-center gap-3">
          {business?.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- logo remoto de origen variable
            <img src={business.logo_thumb ?? business.logo} alt={t("entidad.configuracion.logoAlt")} className="h-16 w-16 rounded-full border border-border object-contain" />
          ) : null}
          <input
            id="negocio-logo"
            type="file"
            accept={LOGO_ALLOWED_EXTENSIONS.map((extension) => `.${extension}`).join(",")}
            onChange={(e) => handleLogoChange(e.target.files)}
            aria-describedby={logoHintId}
            className="block max-w-full text-sm"
          />
        </div>
        <p id={logoHintId} className="mt-1 text-xs text-text-secondary">
          {t("entidad.configuracion.logoHint", { extensions: LOGO_ALLOWED_EXTENSIONS.join(", "), max: LOGO_MAX_MB })}
        </p>
        {logoError ? (
          <p role="alert" className="mt-1 text-xs text-error">
            {t(LOGO_ERROR_KEYS[logoError], { extensions: LOGO_ALLOWED_EXTENSIONS.join(", "), max: LOGO_MAX_MB })}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-4">
        <div>
          <label htmlFor="negocio-primary" className={LABEL}>
            {t("entidad.configuracion.primaryColorLabel")}
          </label>
          <input id="negocio-primary" type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} className="h-8 w-14 rounded-md border border-border" />
        </div>
        <div>
          <label htmlFor="negocio-secondary" className={LABEL}>
            {t("entidad.configuracion.secondaryColorLabel")}
          </label>
          <input id="negocio-secondary" type="color" value={secondary} onChange={(e) => setSecondary(e.target.value)} className="h-8 w-14 rounded-md border border-border" />
        </div>
      </div>

      <div>
        <Button type="submit" disabled={!canSubmit || !hasChanges || pending} className="w-full sm:w-auto">
          {pending ? t("negocio.form.saving") : submitLabel}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error.detail ?? t(error.kind === "sin_permiso" ? "negocio.form.errorForbidden" : "negocio.form.errorGeneric")}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-success">
          {t("negocio.form.saved")}
        </p>
      ) : null}
    </form>
  );
}
