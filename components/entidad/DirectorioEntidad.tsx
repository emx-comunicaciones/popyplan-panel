"use client";

/**
 * «Directorio del municipio» (`docs/DIRECTORIO_Y_FAVORITOS.md` §2 del
 * backend): ajustes voluntarios de la ficha pública de la entidad. Va por
 * el mismo `PATCH /api/organizations/{id}/` que el resto de Configuración
 * (permiso `equipo`: solo titular), así que `ConfiguracionPanel` solo lo
 * monta para el titular, igual que Equipo.
 *
 * - El interruptor guarda al momento. Encenderlo hace visible a la
 *   entidad para cualquiera, así que pasa por `ConfirmDialog` (el error
 *   del backend se pinta dentro y se cierra solo en `onSuccess`);
 *   apagarlo es privado por defecto y se guarda directo.
 * - Solo se pinta para `org_type === 'administracion'`: asociaciones y ONG
 *   no salen nunca en el directorio (el backend rechaza el `true` con 400).
 * - Los cuatro campos públicos (`public_*`) se guardan juntos con su
 *   botón. El teléfono es el de la entidad, nunca el de una persona.
 */
import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState } from "@/components/ui/ErrorState";
import { useOrganization } from "@/hooks/useOrganization";
import { useUpdateOrganization } from "@/hooks/useUpdateOrganization";
import { errorKindText } from "@/lib/i18n/errorKindText";
import { HTTPS_URL_MAX_LENGTH, isHttpsUrl } from "@/lib/net/httpsUrl";
import { isValidPhone } from "@/lib/organizations/phone";

/** Tope del cliente: el backend no limita `public_description`. */
export const PUBLIC_DESCRIPTION_MAX = 1000;
const PUBLIC_PHONE_MAX = 20;

const UPDATE_ERROR_KEYS = {
  invalido: "errors.updateOrganization.invalido",
  sin_permiso: "errors.updateOrganization.sinPermiso",
  desconocido: "errors.updateOrganization.desconocido",
} as const;

interface PublicForm {
  public_description: string;
  public_website: string;
  public_email: string;
  public_phone: string;
}

export function DirectorioEntidad({ orgId }: { orgId: number | string }) {
  const t = useTranslations();
  const organization = useOrganization(orgId);
  const toggleListed = useUpdateOrganization(orgId);
  const saveFields = useUpdateOrganization(orgId);
  const [confirming, setConfirming] = useState(false);
  const [form, setForm] = useState<PublicForm | null>(null);
  const descriptionCountId = useId();
  const websiteErrorId = useId();
  const phoneHintId = useId();
  const switchHintId = useId();

  if (organization.isError) {
    return (
      <ErrorState
        title={t("entidad.configuracion.directorio.loadError")}
        description={t("entidad.configuracion.dataLoadErrorDescription")}
      />
    );
  }
  if (!organization.data) {
    return <p className="text-sm text-text-secondary">{t("entidad.configuracion.loading")}</p>;
  }

  // El directorio es solo de administraciones (backend 2026-12-07): para el
  // resto, `listed_in_directory=true` da 400 y la ficha pública es 404, así
  // que la tarjeta no existe.
  if (organization.data.org_type !== "administracion") return null;

  const listed = organization.data.listed_in_directory ?? false;
  const data: PublicForm = form ?? {
    public_description: organization.data.public_description ?? "",
    public_website: organization.data.public_website ?? "",
    public_email: organization.data.public_email ?? "",
    public_phone: organization.data.public_phone ?? "",
  };
  const websiteInvalid = !isHttpsUrl(data.public_website);
  const phoneInvalid = !isValidPhone(data.public_phone);

  function handleSwitch(next: boolean) {
    if (next) {
      toggleListed.reset();
      setConfirming(true);
      return;
    }
    toggleListed.mutate({ listed_in_directory: false });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (websiteInvalid || phoneInvalid) return;
    saveFields.mutate({
      public_description: data.public_description,
      public_website: data.public_website.trim(),
      public_email: data.public_email.trim(),
      public_phone: data.public_phone.trim(),
    });
  }

  return (
    <Card title={t("entidad.configuracion.directorio.title")}>
      <div className="flex flex-col gap-3">
        <div>
          <label className="flex items-center gap-2 text-sm font-medium text-text-base">
            <input
              type="checkbox"
              role="switch"
              checked={listed}
              disabled={toggleListed.isPending}
              aria-describedby={switchHintId}
              onChange={(event) => handleSwitch(event.target.checked)}
            />
            {t("entidad.configuracion.directorio.switchLabel")}
          </label>
          <p id={switchHintId} className="mt-1 text-xs text-text-secondary">
            {listed
              ? t("entidad.configuracion.directorio.statusOn")
              : t("entidad.configuracion.directorio.statusOff")}
          </p>
          {toggleListed.isError && !confirming ? (
            <p role="alert" className="mt-1 text-xs text-error">
              {errorKindText(toggleListed.error, UPDATE_ERROR_KEYS, t, "errors.updateOrganization.desconocido")}
            </p>
          ) : null}
        </div>

        <div className="text-sm text-text-base">
          <p className="font-medium">{t("entidad.configuracion.directorio.shownHeading")}</p>
          <ul className="list-disc pl-5 text-text-secondary">
            <li>{t("entidad.configuracion.directorio.shownName")}</li>
            <li>{t("entidad.configuracion.directorio.shownLogo")}</li>
            <li>{t("entidad.configuracion.directorio.shownDescription")}</li>
            <li>{t("entidad.configuracion.directorio.shownContact")}</li>
            <li>{t("entidad.configuracion.directorio.shownPlace")}</li>
            <li>{t("entidad.configuracion.directorio.shownActivities")}</li>
          </ul>
          <p className="mt-1 font-medium">{t("entidad.configuracion.directorio.neverHeading")}</p>
          <p className="text-text-secondary">{t("entidad.configuracion.directorio.neverText")}</p>
          <p className="mt-1 text-xs text-text-secondary">{t("entidad.configuracion.directorio.administrationHint")}</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label htmlFor="dir-description" className="mb-1 block text-sm font-medium text-text-form">
              {t("entidad.configuracion.directorio.descriptionLabel")}
            </label>
            <textarea
              id="dir-description"
              rows={3}
              maxLength={PUBLIC_DESCRIPTION_MAX}
              value={data.public_description}
              aria-describedby={descriptionCountId}
              onChange={(event) => setForm({ ...data, public_description: event.target.value })}
              className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
            />
            <p id={descriptionCountId} className="mt-1 text-xs text-text-secondary">
              {t("entidad.configuracion.directorio.descriptionCount", {
                count: data.public_description.length,
                max: PUBLIC_DESCRIPTION_MAX,
              })}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div>
              <label htmlFor="dir-website" className="mb-1 block text-sm font-medium text-text-form">
                {t("entidad.configuracion.directorio.websiteLabel")}
              </label>
              <input
                id="dir-website"
                type="url"
                inputMode="url"
                maxLength={HTTPS_URL_MAX_LENGTH}
                value={data.public_website}
                aria-invalid={websiteInvalid || undefined}
                aria-describedby={websiteInvalid ? websiteErrorId : undefined}
                onChange={(event) => setForm({ ...data, public_website: event.target.value })}
                className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
              />
              {websiteInvalid ? (
                <p id={websiteErrorId} role="alert" className="mt-1 text-xs text-error">
                  {t("entidad.configuracion.directorio.websiteHttps")}
                </p>
              ) : null}
            </div>
            <div>
              <label htmlFor="dir-email" className="mb-1 block text-sm font-medium text-text-form">
                {t("entidad.configuracion.directorio.emailLabel")}
              </label>
              <input
                id="dir-email"
                type="email"
                value={data.public_email}
                onChange={(event) => setForm({ ...data, public_email: event.target.value })}
                className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
              />
            </div>
            <div>
              <label htmlFor="dir-phone" className="mb-1 block text-sm font-medium text-text-form">
                {t("entidad.configuracion.directorio.phoneLabel")}
              </label>
              <input
                id="dir-phone"
                type="tel"
                maxLength={PUBLIC_PHONE_MAX}
                value={data.public_phone}
                aria-invalid={phoneInvalid || undefined}
                aria-describedby={phoneHintId}
                onChange={(event) => setForm({ ...data, public_phone: event.target.value })}
                className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
              />
              <p
                id={phoneHintId}
                role={phoneInvalid ? "alert" : undefined}
                className={`mt-1 text-xs ${phoneInvalid ? "text-error" : "text-text-secondary"}`}
              >
                {phoneInvalid ? t("common.phoneInvalid") : t("entidad.configuracion.directorio.phoneHint")}
              </p>
            </div>
          </div>
          <div>
            <Button type="submit" disabled={saveFields.isPending || websiteInvalid || phoneInvalid}>
              {t("entidad.configuracion.directorio.saveLabel")}
            </Button>
          </div>
          {saveFields.isError ? (
            <p role="alert" className="text-sm text-error">
              {errorKindText(saveFields.error, UPDATE_ERROR_KEYS, t, "errors.updateOrganization.desconocido")}
            </p>
          ) : null}
          {saveFields.isSuccess ? (
            <p className="text-sm text-success">{t("entidad.configuracion.saved")}</p>
          ) : null}
        </form>
      </div>

      <ConfirmDialog
        open={confirming}
        title={t("entidad.configuracion.directorio.confirmTitle")}
        description={
          <div className="flex flex-col gap-2">
            <p>{t("entidad.configuracion.directorio.confirmDescription")}</p>
            {toggleListed.isError ? (
              <p role="alert" className="text-error">
                {errorKindText(toggleListed.error, UPDATE_ERROR_KEYS, t, "errors.updateOrganization.desconocido")}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={t("entidad.configuracion.directorio.confirmLabel")}
        pending={toggleListed.isPending}
        onConfirm={() => {
          if (toggleListed.isPending) return;
          toggleListed.mutate({ listed_in_directory: true }, { onSuccess: () => setConfirming(false) });
        }}
        onCancel={() => {
          if (toggleListed.isPending) return;
          toggleListed.reset();
          setConfirming(false);
        }}
      />
    </Card>
  );
}
