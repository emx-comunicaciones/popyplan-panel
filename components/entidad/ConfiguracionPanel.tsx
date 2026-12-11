"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  useAddOrgMember,
  useOrgMembers,
  useOrgReferents,
  useRemoveOrgMember,
  type OrgMembersErrorKind,
} from "@/hooks/useOrgMembers";
import {
  useCreateOrgReference,
  useOrgReferences,
  useRemoveOrgReference,
  type OrgReferencesErrorKind,
} from "@/hooks/useOrgReferences";
import { useOrganization } from "@/hooks/useOrganization";
import { useOrgScope, type OrgScopeErrorKind } from "@/hooks/useOrgScope";
import { useUpdateOrganization } from "@/hooks/useUpdateOrganization";
import type { OrgMembershipFull, OrgMembershipRole, Reference } from "@/lib/api/types";
import { errorKindText } from "@/lib/i18n/errorKindText";
import { BUSINESS_ROLE_LABEL_KEYS, ORG_ROLE_LABEL_KEYS, enumLabel } from "@/lib/i18n/enumLabels";
import { RolesHelp } from "./RolesHelp";
import { isValidPhone } from "@/lib/organizations/phone";
import {
  LOGO_ALLOWED_EXTENSIONS,
  LOGO_MAX_MB,
  validateLogoFile,
  type LogoFileErrorKind,
} from "@/lib/organizations/validateLogo";

import { DirectorioEntidad } from "@/components/entidad/DirectorioEntidad";
import { PersonPicker } from "@/components/entidad/PersonPicker";
import type { PickerOption } from "@/components/ui/SearchPicker";
import { SedeSelector } from "@/components/plataforma/SedeSelector";

const ADD_ORG_MEMBER_ERROR_KEYS: Record<OrgMembersErrorKind, string> = {
  invalido: "errors.addOrgMember.invalido",
  sin_acceso: "errors.addOrgMember.sinAcceso",
  desconocido: "errors.addOrgMember.desconocido",
};

const REMOVE_ORG_MEMBER_ERROR_KEYS: Record<OrgMembersErrorKind, string> = {
  invalido: "errors.removeOrgMember.invalido",
  sin_acceso: "errors.removeOrgMember.sinAcceso",
  desconocido: "errors.removeOrgMember.desconocido",
};

const ORG_MEMBERS_QUERY_ERROR_KEYS: Record<OrgMembersErrorKind, string> = {
  invalido: "errors.orgMembers.desconocido",
  sin_acceso: "errors.orgMembers.sinAcceso",
  desconocido: "errors.orgMembers.desconocido",
};

const CREATE_ORG_REFERENCE_ERROR_KEYS: Record<OrgReferencesErrorKind, string> = {
  invalido: "errors.createOrgReference.invalido",
  desconocido: "errors.createOrgReference.desconocido",
};

const REMOVE_ORG_REFERENCE_ERROR_KEYS: Record<OrgReferencesErrorKind, string> = {
  invalido: "errors.removeOrgReference.invalido",
  desconocido: "errors.removeOrgReference.desconocido",
};

const ORG_SCOPE_ERROR_KEYS: Record<OrgScopeErrorKind, string> = {
  invalido: "errors.orgScope.invalido",
  sin_permiso: "errors.orgScope.sinPermiso",
  desconocido: "errors.orgScope.desconocido",
};

export interface ConfiguracionPanelProps {
  orgId: number | string;
  /**
   * Rol de la membresía con la que se mira la página: decide si se pinta
   * la sección Equipo (ver el docstring del componente).
   */
  role: OrgMembershipRole;
  /**
   * Id de la cuenta con la que se mira la página (`session.me.id`): el
   * equipo no lo puede saber por sí solo (`OrgMembership.user` es un id
   * suelto) y hace falta para avisar a quien va a quitarse a sí mismo.
   */
  currentUserId: number;
}

const ROLE_OPTIONS: OrgMembershipRole[] = [
  "titular",
  "moderador",
  "dinamizador",
  "analista",
  "referente",
  "voluntario",
];

const LOGO_ERROR_KEYS: Record<LogoFileErrorKind, string> = {
  tipo_no_permitido: "entidad.configuracion.logoBadType",
  demasiado_grande: "entidad.configuracion.logoTooLarge",
};

function DatosEntidad({ orgId }: { orgId: number | string }) {
  const t = useTranslations();
  const organization = useOrganization(orgId);
  const updateOrganization = useUpdateOrganization(orgId);
  const sedeHintId = useId();
  const logoHintId = useId();
  // El logo va aparte del resto del formulario: es un `File`, no una
  // cadena, y solo se manda cuando la persona ha elegido uno (con él, la
  // petición pasa a `multipart`). `logoInputKey` remonta el `<input
  // type="file">` tras guardar, porque su valor no se puede fijar desde
  // React.
  const [logo, setLogo] = useState<File | null>(null);
  const [logoError, setLogoError] = useState<LogoFileErrorKind | null>(null);
  const [logoInputKey, setLogoInputKey] = useState(0);
  const [form, setForm] = useState<{
    description: string;
    contact_email: string;
    contact_phone: string;
    website: string;
    primary_color: string;
    secondary_color: string;
    place: string | null;
  } | null>(null);

  if (organization.isError) {
    return (
      <ErrorState
        title={t("entidad.configuracion.dataLoadError")}
        description={t("entidad.configuracion.dataLoadErrorDescription")}
      />
    );
  }
  if (!organization.data) {
    return <p className="text-sm text-text-secondary">{t("entidad.configuracion.loading")}</p>;
  }

  const data = form ?? {
    description: organization.data.description ?? "",
    contact_email: organization.data.contact_email ?? "",
    contact_phone: organization.data.contact_phone ?? "",
    website: organization.data.website ?? "",
    primary_color: organization.data.primary_color ?? "#1FB3AE",
    secondary_color: organization.data.secondary_color ?? "#72C9EE",
    place: organization.data.place ?? null,
  };

  // Error 40: el backend rechaza lo que no parece un teléfono; se avisa antes.
  const contactPhoneInvalid = !isValidPhone(data.contact_phone);

  function handleLogoChange(fileList: FileList | null) {
    const file = fileList?.[0] ?? null;
    const error = file ? validateLogoFile(file) : null;
    setLogoError(error);
    setLogo(error ? null : file);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (contactPhoneInvalid) return;
    updateOrganization.mutate(logo ? { ...data, logo } : data, {
      onSuccess: () => {
        setLogo(null);
        setLogoInputKey((key) => key + 1);
      },
    });
  }

  return (
    <Card title={t("entidad.configuracion.dataTitle")}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div>
          <label htmlFor="config-description" className="mb-1 block text-sm font-medium text-text-form">
            {t("entidad.configuracion.descriptionLabel")}
          </label>
          <textarea
            id="config-description"
            value={data.description}
            onChange={(event) => setForm({ ...data, description: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
            rows={3}
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <div>
            <label htmlFor="config-email" className="mb-1 block text-sm font-medium text-text-form">
              {t("entidad.configuracion.contactEmailLabel")}
            </label>
            <input
              id="config-email"
              type="email"
              value={data.contact_email}
              onChange={(event) => setForm({ ...data, contact_email: event.target.value })}
              className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
            />
          </div>
          <div>
            <label htmlFor="config-phone" className="mb-1 block text-sm font-medium text-text-form">
              {t("entidad.configuracion.contactPhoneLabel")}
            </label>
            <input
              id="config-phone"
              type="tel"
              value={data.contact_phone}
              onChange={(event) => setForm({ ...data, contact_phone: event.target.value })}
              aria-invalid={contactPhoneInvalid || undefined}
              aria-describedby={contactPhoneInvalid ? "config-phone-error" : undefined}
              className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
            />
            {contactPhoneInvalid ? (
              <p id="config-phone-error" role="alert" className="mt-1 text-xs text-error">
                {t("common.phoneInvalid")}
              </p>
            ) : null}
          </div>
          <div>
            <label htmlFor="config-website" className="mb-1 block text-sm font-medium text-text-form">
              {t("entidad.configuracion.websiteLabel")}
            </label>
            <input
              id="config-website"
              type="url"
              value={data.website}
              onChange={(event) => setForm({ ...data, website: event.target.value })}
              className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
            />
          </div>
        </div>
        <SedeSelector
          id="config-sede"
          value={data.place}
          onChange={(place) => setForm({ ...data, place })}
          hintId={data.place === null ? sedeHintId : undefined}
        />
        {/* I5 de la revisión final de rama: la sede es obligatoria
            también en edición (spec §2.1) — sin ella, «Guardar» queda
            deshabilitado con el motivo explicado junto al selector. */}
        {data.place === null ? (
          <p id={sedeHintId} className="text-xs text-text-secondary">
            {t("plataforma.sede.requiredHintEdit")}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <div>
            <label htmlFor="config-primary-color" className="mb-1 block text-sm font-medium text-text-form">
              {t("entidad.configuracion.primaryColorLabel")}
            </label>
            <input
              id="config-primary-color"
              type="color"
              value={data.primary_color}
              onChange={(event) => setForm({ ...data, primary_color: event.target.value })}
              className="h-8 w-14 rounded-md border border-border"
            />
          </div>
          <div>
            <label htmlFor="config-secondary-color" className="mb-1 block text-sm font-medium text-text-form">
              {t("entidad.configuracion.secondaryColorLabel")}
            </label>
            <input
              id="config-secondary-color"
              type="color"
              value={data.secondary_color}
              onChange={(event) => setForm({ ...data, secondary_color: event.target.value })}
              className="h-8 w-14 rounded-md border border-border"
            />
          </div>
        </div>
        <div>
          <label htmlFor="config-logo" className="mb-1 block text-sm font-medium text-text-form">
            {t("entidad.configuracion.logoLabel")}
          </label>
          <div className="flex items-center gap-3">
            {organization.data.logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- logo remoto de origen variable, ver Image en el layout
              <img
                src={organization.data.logo}
                alt={t("entidad.configuracion.logoAlt")}
                className="h-16 w-16 rounded-full border border-border object-contain"
              />
            ) : null}
            <input
              key={logoInputKey}
              id="config-logo"
              type="file"
              accept={LOGO_ALLOWED_EXTENSIONS.map((extension) => `.${extension}`).join(",")}
              onChange={(event) => handleLogoChange(event.target.files)}
              aria-describedby={logoHintId}
              className="block text-sm"
            />
          </div>
          <p id={logoHintId} className="mt-1 text-xs text-text-secondary">
            {t("entidad.configuracion.logoHint", {
              extensions: LOGO_ALLOWED_EXTENSIONS.join(", "),
              max: LOGO_MAX_MB,
            })}
          </p>
          {logo ? (
            <p className="mt-1 text-xs text-text-secondary">
              {t("entidad.configuracion.logoSelected", { name: logo.name })}
            </p>
          ) : null}
          {logoError ? (
            <p role="alert" className="mt-1 text-xs text-error">
              {t(LOGO_ERROR_KEYS[logoError], {
                extensions: LOGO_ALLOWED_EXTENSIONS.join(", "),
                max: LOGO_MAX_MB,
              })}
            </p>
          ) : null}
        </div>
        <div>
          <Button type="submit" disabled={updateOrganization.isPending || data.place === null || contactPhoneInvalid}>
            {t("common.save")}
          </Button>
        </div>
        {updateOrganization.isError ? (
          <p role="alert" className="text-sm text-error">
            {errorKindText(updateOrganization.error, {
            invalido: "errors.updateOrganization.invalido",
            sin_permiso: "errors.updateOrganization.sinPermiso",
            desconocido: "errors.updateOrganization.desconocido",
          }, t, "errors.updateOrganization.desconocido")}
          </p>
        ) : null}
        {updateOrganization.isSuccess ? (
          <p className="text-sm text-success">{t("entidad.configuracion.saved")}</p>
        ) : null}
      </form>
    </Card>
  );
}

/**
 * Equipo de la entidad. Con `business` (un negocio) no se añade desde un
 * buscador de personas —el listado de personas está cerrado a los negocios
 * y a su equipo se entra por invitación (`InvitarEquipo`)—, los roles
 * llevan las etiquetas del negocio («Administrador», «Publicador», «Solo
 * estadísticas») y la persona titular no se puede quitar (solo cambia por
 * el traspaso). `inviteOnly` da lo mismo para el equipo de un ayuntamiento
 * (`/paraguas/[slug]/equipo`): se entra por invitación con rol.
 */
export function Equipo({
  orgId,
  currentUserId,
  business: isBusiness = false,
  inviteOnly = false,
}: {
  orgId: number | string;
  currentUserId: number;
  business?: boolean;
  inviteOnly?: boolean;
}) {
  const business = isBusiness || inviteOnly;
  const t = useTranslations();
  const members = useOrgMembers(orgId);
  const addMember = useAddOrgMember(orgId);
  const removeMember = useRemoveOrgMember(orgId);
  const [person, setPerson] = useState<PickerOption | null>(null);
  const [role, setRole] = useState<OrgMembershipRole>("dinamizador");
  const [removing, setRemoving] = useState<OrgMembershipFull | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person) return;
    // La persona elegida se limpia solo si el alta sale bien: con un 400
    // («esa persona ya tiene un rol») sigue ahí para corregirlo.
    addMember.mutate({ user: person.id, role }, { onSuccess: () => setPerson(null) });
  }

  return (
    <Card title={t("entidad.configuracion.teamTitle")}>
      {business ? null : (
        <form onSubmit={handleSubmit} className="mb-4 flex flex-wrap items-end gap-3">
          <PersonPicker
            orgId={orgId}
            id="equipo-user-id"
            label={t("entidad.configuracion.userIdLabel")}
            value={person}
            onChange={setPerson}
          />
          <div>
            <label htmlFor="equipo-role" className="mb-1 block text-sm font-medium text-text-form">
              {t("entidad.configuracion.roleLabel")}
            </label>
            <select
              id="equipo-role"
              value={role}
              onChange={(event) => setRole(event.target.value as OrgMembershipRole)}
              className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
            >
              {ROLE_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {enumLabel(ORG_ROLE_LABEL_KEYS, value, t)}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={addMember.isPending || !person}>
            {t("entidad.configuracion.addButton")}
          </Button>
        </form>
      )}
      {business ? null : <RolesHelp />}
      {addMember.isError ? (
        <p role="alert" className="mb-2 text-sm text-error">
          {errorKindText(addMember.error, ADD_ORG_MEMBER_ERROR_KEYS, t, "errors.addOrgMember.desconocido")}
        </p>
      ) : null}

      {members.isError ? (
        <ErrorState
          title={t("entidad.configuracion.teamLoadError")}
          description={errorKindText(members.error, ORG_MEMBERS_QUERY_ERROR_KEYS, t, "errors.orgMembers.desconocido")}
        />
      ) : !members.data ? (
        <p className="text-sm text-text-secondary">{t("entidad.configuracion.loading")}</p>
      ) : members.data.length === 0 ? (
        <EmptyState title={t("entidad.configuracion.teamEmpty")} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("entidad.configuracion.teamTableCaption")}</caption>
            <thead>
              <tr className="border-b border-border text-text-secondary">
                <th scope="col" className="px-3 py-1.5 font-semibold">
                  {t("entidad.configuracion.colUser")}
                </th>
                <th scope="col" className="px-3 py-1.5 font-semibold">
                  {t("entidad.configuracion.colRole")}
                </th>
                <th scope="col" className="px-3 py-1.5 font-semibold">
                  <span className="sr-only">{t("common.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {members.data.map((member) => (
                <tr key={member.id} className="border-b border-border-light">
                  <td className="px-3 py-1.5 text-text-base">{member.public_name}</td>
                  <td className="px-3 py-1.5 text-text-base">
                    {enumLabel(business ? BUSINESS_ROLE_LABEL_KEYS : ORG_ROLE_LABEL_KEYS, member.role, t)}
                  </td>
                  <td className="px-3 py-1.5 text-text-base">
                    {business && member.role === "titular" ? null : (
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => {
                          removeMember.reset();
                          setRemoving(member);
                        }}
                      >
                        {t("entidad.configuracion.remove")}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={removing !== null}
        title={t("entidad.configuracion.removeFromTeamTitle")}
        description={
          // Mismo patrón que «Revocar» en `PersonasTable`: el error de la
          // baja se lee dentro del diálogo, que solo se cierra si la
          // llamada sale bien.
          <div className="flex flex-col gap-2">
            <p>
              {removing
                ? t("entidad.configuracion.removeFromTeamDescription", { name: removing.public_name })
                : ""}
            </p>
            {removing && removing.user === currentUserId ? (
              <p className="font-medium text-text-base">{t("entidad.configuracion.selfRemovalWarning")}</p>
            ) : null}
            {removeMember.isError ? (
              <p role="alert" className="text-error">
                {errorKindText(removeMember.error, REMOVE_ORG_MEMBER_ERROR_KEYS, t, "errors.removeOrgMember.desconocido")}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={t("entidad.configuracion.remove")}
        pending={removeMember.isPending}
        onConfirm={() => {
          if (!removing) return;
          removeMember.mutate(removing.user, { onSuccess: () => setRemoving(null) });
        }}
        onCancel={() => {
          removeMember.reset();
          setRemoving(null);
        }}
      />
    </Card>
  );
}

/**
 * Nombre del referente de una referencia: `Reference` trae el
 * `public_name` de la persona, pero del referente solo el id
 * (`referent`), así que se resuelve contra el equipo —la misma consulta
 * que ya pide la sección Equipo, compartida por clave de caché—. Es un
 * componente aparte para montarlo solo con rol `titular`: el `GET` de
 * equipo es solo-titular (`entities/permissions.py`) y un `moderador`
 * solo se ganaría un 403 por referencia. Sin nombre se dice «sin
 * nombre», nunca el id (el panel no pinta ids de cuenta, invariante 1/9).
 *
 * **Hallazgo A-I4 de la auditoría de integración (2026-09-21)**:
 * `Reference.referent` es el id de la **`OrgMembership`**, no el de la
 * cuenta (`entities/models.py`: `ForeignKey(OrgMembership)`, y
 * `docs/schema.yaml::Reference.referent` lo declara de solo lectura con
 * el mismo sentido). Esto comparaba contra `OrgMembership.user`, así
 * que la columna decía siempre «Referente sin nombre» (en la entidad de
 * demo, `referent: 190` frente a `{id: 190, user: 11}`) y —peor— podía
 * enseñar el nombre **de otra persona** cuando el id de membresía de una
 * coincidía con el id de cuenta de otra: las dos secuencias son enteros
 * del mismo rango y las membresías de todas las entidades comparten
 * secuencia.
 */
function ReferentName({
  orgId,
  referentMembershipId,
}: {
  orgId: number | string;
  referentMembershipId: number;
}) {
  const t = useTranslations();
  const members = useOrgReferents(orgId);
  // Los tres estados se distinguen: mientras el equipo carga, «sin
  // nombre» sería mentira (todavía puede aparecer), y si la consulta
  // falla, la referencia sí tiene referente pero no se ha podido
  // resolver — que no es lo mismo que no encontrarlo en una lista ya
  // cargada.
  if (members.isError) return <>{t("entidad.configuracion.referentUnavailable")}</>;
  if (!members.data) return <>{t("entidad.configuracion.referentLoading")}</>;
  const member = members.data.find((m) => m.id === referentMembershipId);
  return (
    <>
      {member
        ? t("entidad.configuracion.referentWithName", { name: member.public_name })
        : t("entidad.configuracion.referentNoName")}
    </>
  );
}

/**
 * Referente de una referencia: alguien del equipo con rol `referente`.
 * Sale de `?role=referente`, que pueden leer titular y moderador.
 */
function ReferentSelect({
  orgId,
  value,
  onChange,
}: {
  orgId: number | string;
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations();
  const team = useOrgReferents(orgId);
  return (
    <div>
      <label htmlFor="referencia-referent-id" className="mb-1 block text-sm font-medium text-text-form">
        {t("entidad.configuracion.referentIdLabel")}
      </label>
      <select
        id="referencia-referent-id"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
      >
        <option value="">{t("entidad.configuracion.chooseReferent")}</option>
        {team.data?.map((member) => (
            <option key={member.user} value={String(member.user)}>
              {member.public_name}
            </option>
          ))}
      </select>
      {team.isError ? (
        <p role="alert" className="mt-1 text-xs text-error">
          {t("entidad.configuracion.referentsUnavailableHint")}
        </p>
      ) : null}
    </div>
  );
}

function Referencias({ orgId, canSeeTeam }: { orgId: number | string; canSeeTeam: boolean }) {
  const t = useTranslations();
  const references = useOrgReferences(orgId);
  const createReference = useCreateOrgReference(orgId);
  const removeReference = useRemoveOrgReference(orgId);
  const [person, setPerson] = useState<PickerOption | null>(null);
  const [referentUserId, setReferentUserId] = useState("");
  const [removing, setRemoving] = useState<Reference | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person || !referentUserId) return;
    // Igual que en Equipo: los campos solo se vacían con el alta hecha.
    createReference.mutate(
      { user: person.id, referent_user: Number(referentUserId) },
      {
        onSuccess: () => {
          setPerson(null);
          setReferentUserId("");
        },
      },
    );
  }

  return (
    <Card title={t("entidad.configuracion.referencesTitle")}>
      <form onSubmit={handleSubmit} className="mb-4 flex flex-wrap items-end gap-3">
        <PersonPicker
          orgId={orgId}
          id="referencia-user-id"
          label={t("entidad.configuracion.personIdLabel")}
          value={person}
          onChange={setPerson}
        />
        {canSeeTeam ? (
          <ReferentSelect orgId={orgId} value={referentUserId} onChange={setReferentUserId} />
        ) : (
          <p className="text-xs text-text-secondary">{t("entidad.configuracion.referentsUnavailableHint")}</p>
        )}
        <Button type="submit" disabled={createReference.isPending || !person || !referentUserId}>
          {t("entidad.configuracion.assignButton")}
        </Button>
      </form>
      {createReference.isError ? (
        <p role="alert" className="mb-2 text-sm text-error">
          {errorKindText(createReference.error, CREATE_ORG_REFERENCE_ERROR_KEYS, t, "errors.createOrgReference.desconocido")}
        </p>
      ) : null}

      {references.isError ? (
        <ErrorState
          title={t("entidad.configuracion.referencesLoadError")}
          description={t("entidad.configuracion.referencesLoadErrorDescription")}
        />
      ) : !references.data ? (
        <p className="text-sm text-text-secondary">{t("entidad.configuracion.loading")}</p>
      ) : references.data.length === 0 ? (
        <EmptyState title={t("entidad.configuracion.referencesEmpty")} />
      ) : (
        <ul className="flex flex-col gap-2 text-sm">
          {references.data.map((reference) => (
            <li key={reference.id} className="flex items-center justify-between gap-2">
              <span>
                {reference.public_name} —{" "}
                {canSeeTeam ? (
                  <ReferentName orgId={orgId} referentMembershipId={reference.referent} />
                ) : (
                  t("entidad.configuracion.referentNoName")
                )}
              </span>
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  removeReference.reset();
                  setRemoving(reference);
                }}
              >
                {t("entidad.configuracion.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={removing !== null}
        title={t("entidad.configuracion.removeReferenceTitle")}
        description={
          <div className="flex flex-col gap-2">
            <p>
              {removing
                ? t("entidad.configuracion.removeReferenceDescription", { name: removing.public_name })
                : ""}
            </p>
            {removeReference.isError ? (
              <p role="alert" className="text-error">
                {errorKindText(removeReference.error, REMOVE_ORG_REFERENCE_ERROR_KEYS, t, "errors.removeOrgReference.desconocido")}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={t("entidad.configuracion.remove")}
        pending={removeReference.isPending}
        onConfirm={() => {
          if (!removing) return;
          removeReference.mutate(removing.user, { onSuccess: () => setRemoving(null) });
        }}
        onCancel={() => {
          removeReference.reset();
          setRemoving(null);
        }}
      />
    </Card>
  );
}

function Ambito({ orgId }: { orgId: number | string }) {
  const t = useTranslations();
  const scope = useOrgScope(orgId);
  const [kind, setKind] = useState<"places" | "comarca" | "province">("places");
  const [value, setValue] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!value) return;
    if (kind === "places") {
      scope.mutate({ places: value.split(",").map((v) => v.trim()).filter(Boolean) });
    } else if (kind === "comarca") {
      scope.mutate({ comarca: value.trim() });
    } else {
      scope.mutate({ province: value.trim() });
    }
  }

  return (
    <Card title={t("entidad.configuracion.scopeTitle")}>
      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="ambito-kind" className="mb-1 block text-sm font-medium text-text-form">
            {t("entidad.configuracion.scopeTypeLabel")}
          </label>
          <select
            id="ambito-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as typeof kind)}
            className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          >
            <option value="places">{t("entidad.configuracion.scopeTypePlaces")}</option>
            <option value="comarca">{t("entidad.configuracion.scopeTypeComarca")}</option>
            <option value="province">{t("entidad.configuracion.scopeTypeProvince")}</option>
          </select>
        </div>
        <div>
          <label htmlFor="ambito-value" className="mb-1 block text-sm font-medium text-text-form">
            {kind === "places"
              ? t("entidad.configuracion.scopeValuePlacesLabel")
              : t("entidad.configuracion.scopeValueCodeLabel")}
          </label>
          <input
            id="ambito-value"
            type="text"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          />
        </div>
        <Button type="submit" disabled={scope.isPending}>
          {t("entidad.configuracion.expandScope")}
        </Button>
      </form>
      {scope.isError ? (
        <p role="alert" className="mt-2 text-sm text-error">
          {errorKindText(scope.error, ORG_SCOPE_ERROR_KEYS, t, "errors.orgScope.desconocido")}
        </p>
      ) : null}
      {scope.isSuccess ? (
        <p className="mt-2 text-sm text-success">
          {t("entidad.configuracion.scopeSuccess", { added: scope.data.added, total: scope.data.total })}
        </p>
      ) : null}
    </Card>
  );
}

/**
 * Configuración de la entidad (tarea W4a, `docs/SEGURIDAD_Y_MODERACION.md`
 * §8): datos/colores, equipo (alta/baja con rol), referencias
 * (persona ↔ referente) y ámbito INE. `post_event_survey_enabled` no está
 * en la lista blanca de `PATCH /api/organizations/{id}/`
 * (`OrganizationRequest` en `docs/schema.yaml`) aunque exista en el
 * modelo: se omite aquí (el brief lo permitía si el campo no existe en
 * el esquema).
 *
 * Matriz de secciones por rol (verificada contra
 * `entities/permissions.py:14`, `'equipo': {'titular'}`): GET de miembros
 * del equipo exige rol `titular`, así que un `moderador` vería la sección
 * siempre en error (403) — Equipo se pinta solo con rol `titular`.
 * `moderador` sigue viendo el resto (Datos, Referencias y Ámbito). Los
 * selects de referente (aquí, `AddPersonDialog` y la ficha) salen de
 * `useOrgReferents` (`?role=referente`), que titular y moderador sí leen.
 */
export function ConfiguracionPanel({ orgId, role, currentUserId }: ConfiguracionPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <DatosEntidad orgId={orgId} />
      {/* `equipo` es solo titular en el backend (también el `PATCH` de la
          ficha pública): el resto de roles no ve la tarjeta. */}
      {role === "titular" ? <DirectorioEntidad orgId={orgId} /> : null}
      {role === "titular" ? <Equipo orgId={orgId} currentUserId={currentUserId} /> : null}
      <Referencias orgId={orgId} canSeeTeam={role === "titular" || role === "moderador"} />
      <Ambito orgId={orgId} />
    </div>
  );
}
