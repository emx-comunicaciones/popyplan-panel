"use client";

/**
 * Alta/edición de una actividad desde el panel (encargo del propietario:
 * «una asociación tiene que poder crear sus actividades desde el panel,
 * no solo desde el móvil»). Mismo patrón `editing: X | "new"` que
 * `ProgramaForm.tsx`, con dos diferencias por cómo es el contrato de
 * `events/`:
 *
 * - `editing` es un **id de actividad** (`string`), no el objeto
 *   completo: `EntityEventRow` (la fila del listado,
 *   `hooks/useEntityEvents.ts`) no trae `description`/`ends_at`/
 *   `latitude`/`longitude`, así que hace falta `useEvent(eventId)`
 *   (`GET /api/events/{id}/`) para tener con qué rellenar el
 *   formulario. `ActividadForm` (este componente) resuelve esa carga y
 *   delega el formulario real en `ActividadFormFields`, que solo se
 *   monta —con `key={editing}`, mismo remedio que el hallazgo A3 de
 *   `ResourceForm.tsx`— cuando el detalle ya está disponible.
 * - Al editar, `audience`/`community` se pintan de solo lectura: el
 *   backend los rechaza en un `PATCH` (`EventUpdateSerializer` los
 *   excluye a propósito, `lib/api/types.ts::EventUpdateFields`) porque
 *   cambiar el espacio a mitad de camino dejaría dentro a gente que ya
 *   no puede estar.
 */
import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useEntityCommunities } from "@/hooks/useEntityCommunities";
import { useEvent, type EventErrorKind } from "@/hooks/useEvent";
import {
  useCreateEvent,
  useUpdateEvent,
  type EventMutationErrorKind,
  type EventScope,
} from "@/hooks/useEventMutations";
import { useSearchPlaces } from "@/hooks/usePlaces";
import type { EventAudience, EventDetail, EventLevel, RegistrationMode } from "@/lib/api/types";
import { isoToLocalInput, localInputToIso } from "@/lib/events/datetimeLocal";
import { EVENT_LEVELS, levelLabelKey, toEventLevel } from "@/lib/events/level";
import {
  sameMinute,
  validateEventCapacity,
  validateEventCommunity,
  validateEventEndsAt,
  validateEventStartsAt,
} from "@/lib/events/validation";
import { errorKindText } from "@/lib/i18n/errorKindText";
import { HTTPS_URL_MAX_LENGTH, isHttpsUrl } from "@/lib/net/httpsUrl";

export interface ActividadFormProps {
  orgId: number | string;
  /** `"new"` para crear, o el id de la actividad a editar. */
  editing: "new" | string;
  /**
   * Se llama al cerrar el formulario. Al guardar con éxito recibe el
   * `starts_at` de la actividad, para que quien lo monta pueda asegurarse
   * de que la fila queda a la vista: una actividad nueva es siempre
   * futura y el periodo de la tabla llega hasta hoy, así que sin esto se
   * creaba y desaparecía (auditoría del panel, 2026-09-24).
   */
  onDone: (startsAt?: string) => void;
  onPendingChange?: (pending: boolean) => void;
  /**
   * `agenda`: agenda municipal de una administración (siempre abierta a
   * cualquiera, sin comunidad ni «solo la entidad»). Por defecto `entidad`.
   */
  scope?: EventScope;
  /**
   * Espacios que se ofrecen al crear (por defecto los tres). Un negocio sin
   * el plan «con comunidades» no ofrece `community`, y nunca `organization`.
   */
  audiences?: readonly EventAudience[];
}

const ALL_AUDIENCES: readonly EventAudience[] = ["anyone", "community", "organization"];

const EVENT_ERROR_KEYS: Record<EventErrorKind, string> = {
  sin_acceso: "errors.event.sinAcceso",
  desconocido: "errors.event.desconocido",
};

/** Carga el detalle a editar (si hace falta) antes de montar el formulario real. */
export function ActividadForm({
  orgId,
  editing,
  onDone,
  onPendingChange,
  scope = "entidad",
  audiences = ALL_AUDIENCES,
}: ActividadFormProps) {
  const t = useTranslations();
  const eventQuery = useEvent(editing !== "new" ? editing : "", editing !== "new");

  if (editing === "new") {
    return (
      <ActividadFormFields
        key="new"
        orgId={orgId}
        editing="new"
        onDone={onDone}
        onPendingChange={onPendingChange}
        scope={scope}
        audiences={audiences}
      />
    );
  }

  if (eventQuery.isError) {
    return (
      <ErrorState
        title={t("entidad.actividadForm.loadError")}
        description={errorKindText(eventQuery.error, EVENT_ERROR_KEYS, t, "errors.event.desconocido")}
      />
    );
  }
  if (!eventQuery.data) {
    return <p className="text-sm text-text-secondary">{t("entidad.actividadForm.loading")}</p>;
  }

  return (
    <ActividadFormFields
      key={editing}
      orgId={orgId}
      editing={eventQuery.data}
      onDone={onDone}
      onPendingChange={onPendingChange}
      scope={scope}
      audiences={audiences}
    />
  );
}

interface ActividadFormFieldsProps {
  orgId: number | string;
  editing: "new" | EventDetail;
  onDone: (startsAt?: string) => void;
  onPendingChange?: (pending: boolean) => void;
  scope: EventScope;
  audiences: readonly EventAudience[];
}

const CREATE_EVENT_ERROR_KEYS: Record<EventMutationErrorKind, string> = {
  invalido: "errors.eventMutation.invalido",
  sin_permiso: "errors.eventMutation.sinPermiso",
  no_encontrado: "errors.eventMutation.noEncontrado",
  desconocido: "errors.eventMutation.desconocidoCrear",
};

const UPDATE_EVENT_ERROR_KEYS: Record<EventMutationErrorKind, string> = {
  ...CREATE_EVENT_ERROR_KEYS,
  desconocido: "errors.eventMutation.desconocidoGuardar",
};

const AUDIENCE_KEYS: Record<EventAudience, string> = {
  anyone: "entidad.actividadForm.audienceAnyone",
  community: "entidad.actividadForm.audienceCommunity",
  organization: "entidad.actividadForm.audienceOrganization",
};

interface SelectedPlace {
  ine_code: string;
  name: string;
  prov_name: string;
  latitude: number | null;
  longitude: number | null;
}

function initialSelectedPlace(editing: "new" | EventDetail): SelectedPlace | null {
  if (editing === "new" || !editing.place) return null;
  return {
    ine_code: editing.place.ine_code,
    name: editing.place.name,
    prov_name: editing.place.prov_name,
    latitude: editing.latitude !== null ? Number(editing.latitude) : null,
    longitude: editing.longitude !== null ? Number(editing.longitude) : null,
  };
}

function ActividadFormFields({
  orgId,
  editing,
  onDone,
  onPendingChange,
  scope,
  audiences,
}: ActividadFormFieldsProps) {
  const t = useTranslations();
  const createEvent = useCreateEvent(orgId, scope);
  const updateEvent = useUpdateEvent(orgId, scope);
  // Solo si se puede elegir una comunidad: en la agenda municipal o en un
  // negocio sin ese plan no hay nada que pedir.
  const communities = useEntityCommunities(orgId, scope === "entidad" && audiences.includes("community"));
  const showAudience = scope === "entidad" && audiences.length > 1;

  const isEditing = editing !== "new";
  const originalStartsAtIso = isEditing ? editing.starts_at : undefined;

  const [title, setTitle] = useState(isEditing ? editing.title : "");
  const [description, setDescription] = useState(isEditing ? editing.description : "");
  const [startsAtLocal, setStartsAtLocal] = useState(
    isEditing ? isoToLocalInput(editing.starts_at) : "",
  );
  const [endsAtLocal, setEndsAtLocal] = useState(
    isEditing && editing.ends_at ? isoToLocalInput(editing.ends_at) : "",
  );
  const [audience, setAudience] = useState<EventAudience>(isEditing ? editing.audience : (audiences[0] ?? "anyone"));
  const [community, setCommunity] = useState(
    isEditing && editing.community ? editing.community.id : "",
  );
  const [capacity, setCapacity] = useState(
    isEditing && editing.capacity !== null ? String(editing.capacity) : "",
  );
  const originalLevel = isEditing ? toEventLevel(editing.level) : "";
  const [level, setLevel] = useState<EventLevel>(originalLevel);
  const originalMode: RegistrationMode = isEditing ? (editing.registration_mode ?? "signup") : "signup";
  const [mode, setMode] = useState<RegistrationMode>(originalMode);
  const originalExternalUrl = isEditing ? (editing.external_url ?? "") : "";
  const [externalUrl, setExternalUrl] = useState(originalExternalUrl);
  const [placeSearch, setPlaceSearch] = useState("");
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(
    initialSelectedPlace(editing),
  );

  const debouncedPlaceSearch = useDebouncedValue(placeSearch);
  const places = useSearchPlaces(debouncedPlaceSearch);

  const mutation = isEditing ? updateEvent : createEvent;
  const isPending = mutation.isPending;

  useEffect(() => {
    onPendingChange?.(isPending);
    return () => onPendingChange?.(false);
  }, [isPending, onPendingChange]);

  const startsAtIso = localInputToIso(startsAtLocal);
  const endsAtIso = localInputToIso(endsAtLocal);

  const startsAtError = validateEventStartsAt(startsAtIso, originalStartsAtIso);
  const endsAtError = validateEventEndsAt(startsAtIso, endsAtIso);
  const isInfo = mode === "info";
  // Informativa: sin aforo ni acompañantes (el backend los rechaza), así
  // que el aforo ni se valida ni se manda.
  const capacityError = isInfo ? null : validateEventCapacity(capacity);
  const externalUrlInvalid = !isHttpsUrl(externalUrl);
  const communityError = isEditing ? null : validateEventCommunity(audience, community);

  const canSubmit =
    title.trim().length > 0 &&
    startsAtLocal.length > 0 &&
    !startsAtError &&
    !endsAtError &&
    !capacityError &&
    !externalUrlInvalid &&
    !communityError;

  function placeOptions(): SelectedPlace[] {
    const fromSearch: SelectedPlace[] = (places.data ?? []).map((place) => ({
      ine_code: place.ine_code,
      name: place.name,
      prov_name: place.prov_name,
      latitude: place.latitude,
      longitude: place.longitude,
    }));
    const hasSelected = selectedPlace && fromSearch.some((p) => p.ine_code === selectedPlace.ine_code);
    if (selectedPlace && !hasSelected) return [selectedPlace, ...fromSearch];
    return fromSearch;
  }

  function handlePlaceChange(ineCode: string) {
    if (!ineCode) {
      setSelectedPlace(null);
      return;
    }
    const found = (places.data ?? []).find((place) => place.ine_code === ineCode);
    if (found) {
      setSelectedPlace({
        ine_code: found.ine_code,
        name: found.name,
        prov_name: found.prov_name,
        latitude: found.latitude,
        longitude: found.longitude,
      });
    }
    // Si no está en la búsqueda actual, es la opción de reserva (el
    // municipio ya guardado): no hay nada que cambiar.
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    if (!isEditing) {
      createEvent.mutate(
        {
          title,
          description,
          starts_at: startsAtIso,
          ends_at: endsAtIso || null,
          audience,
          community: audience === "community" ? community || null : null,
          capacity: !isInfo && capacity.trim() ? Number(capacity) : null,
          latitude: selectedPlace?.latitude ?? null,
          longitude: selectedPlace?.longitude ?? null,
          level,
          registration_mode: mode,
          external_url: externalUrl.trim(),
        },
        { onSuccess: () => onDone(startsAtIso) },
      );
      return;
    }

    const fields: Record<string, unknown> = {
      title,
      description,
      ends_at: endsAtIso || null,
      // En informativa el aforo va vacío (también en el mismo `PATCH` que
      // cambia el modo: el backend exige `"capacity": null`).
      capacity: !isInfo && capacity.trim() ? Number(capacity) : null,
      latitude: selectedPlace?.latitude ?? null,
      longitude: selectedPlace?.longitude ?? null,
    };
    // Nunca reenviar `starts_at` si no cambió: el backend lo valida como
    // futuro también al editar (`lib/api/types.ts::EventUpdateFields`).
    // La comparación va **por minuto**: el input no rehidrata los
    // segundos que sí guarda el backend, así que comparando cadenas
    // «siempre había cambiado» y se reenviaba una fecha pasada que el
    // backend rechaza con 400 (auditoría del panel, 2026-09-24).
    if (!originalStartsAtIso || !sameMinute(startsAtIso, originalStartsAtIso)) {
      fields.starts_at = startsAtIso;
    }
    // El nivel solo viaja si cambió (`""` para volver a «todos los niveles»).
    if (level !== originalLevel) fields.level = level;
    // Modo y enlace solo viajan si cambiaron (como el nivel).
    if (mode !== originalMode) fields.registration_mode = mode;
    if (externalUrl.trim() !== originalExternalUrl) fields.external_url = externalUrl.trim();
    updateEvent.mutate(
      { eventId: editing.id, ...fields },
      { onSuccess: () => onDone(startsAtIso) },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div>
        <label htmlFor="actividad-title" className="mb-1 block text-sm font-medium text-text-form">
          {t("entidad.actividadForm.titleLabel")}
        </label>
        <input
          id="actividad-title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
        />
      </div>

      <div>
        <label htmlFor="actividad-description" className="mb-1 block text-sm font-medium text-text-form">
          {t("entidad.actividadForm.descriptionLabel")}
        </label>
        <textarea
          id="actividad-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <div>
          <label htmlFor="actividad-starts-at" className="mb-1 block text-sm font-medium text-text-form">
            {t("entidad.actividadForm.startsAtLabel")}
          </label>
          <input
            id="actividad-starts-at"
            type="datetime-local"
            value={startsAtLocal}
            onChange={(event) => setStartsAtLocal(event.target.value)}
            className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          />
        </div>
        <div>
          <label htmlFor="actividad-ends-at" className="mb-1 block text-sm font-medium text-text-form">
            {t("entidad.actividadForm.endsAtLabel")}
          </label>
          <input
            id="actividad-ends-at"
            type="datetime-local"
            value={endsAtLocal}
            onChange={(event) => setEndsAtLocal(event.target.value)}
            className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          />
        </div>
        {isInfo ? null : (
          <div>
            <label htmlFor="actividad-capacity" className="mb-1 block text-sm font-medium text-text-form">
              {t("entidad.actividadForm.capacityLabel")}
            </label>
            <input
              id="actividad-capacity"
              type="number"
              min="1"
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              className="w-28 rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
            />
          </div>
        )}
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-text-form">
          {t("entidad.actividadForm.modeLabel")}
        </legend>
        <div className="flex flex-wrap gap-3 text-sm text-text-base">
          <label className="flex items-center gap-1.5">
            <input
              type="radio"
              name="actividad-mode"
              value="signup"
              checked={mode === "signup"}
              onChange={() => setMode("signup")}
            />
            {t("entidad.actividadForm.modeSignup")}
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="radio"
              name="actividad-mode"
              value="info"
              checked={mode === "info"}
              onChange={() => setMode("info")}
            />
            {t("entidad.actividadForm.modeInfo")}
          </label>
        </div>
        {isInfo ? (
          <p className="mt-1 text-xs text-text-secondary">{t("entidad.actividadForm.modeInfoHint")}</p>
        ) : null}
      </fieldset>

      <div>
        <label htmlFor="actividad-external-url" className="mb-1 block text-sm font-medium text-text-form">
          {t("entidad.actividadForm.externalUrlLabel")}
        </label>
        <input
          id="actividad-external-url"
          type="url"
          inputMode="url"
          maxLength={HTTPS_URL_MAX_LENGTH}
          value={externalUrl}
          onChange={(event) => setExternalUrl(event.target.value)}
          aria-invalid={externalUrlInvalid || undefined}
          aria-describedby="actividad-external-url-hint"
          className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
        />
        <p
          id="actividad-external-url-hint"
          role={externalUrlInvalid ? "alert" : undefined}
          className={`mt-1 text-xs ${externalUrlInvalid ? "text-error" : "text-text-secondary"}`}
        >
          {externalUrlInvalid
            ? t("entidad.actividadForm.errors.externalUrlHttps")
            : t("entidad.actividadForm.externalUrlHint")}
        </p>
      </div>

      <div>
        <label htmlFor="actividad-level" className="mb-1 block text-sm font-medium text-text-form">
          {t("entidad.actividadForm.levelLabel")}
        </label>
        <select
          id="actividad-level"
          value={level}
          onChange={(event) => setLevel(event.target.value as EventLevel)}
          className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
        >
          {EVENT_LEVELS.map((value) => (
            <option key={value || "all"} value={value}>
              {t(levelLabelKey(value) as string)}
            </option>
          ))}
        </select>
      </div>

      {startsAtError ? (
        <p role="alert" className="text-sm text-error">
          {t(startsAtError)}
        </p>
      ) : null}
      {endsAtError ? (
        <p role="alert" className="text-sm text-error">
          {t(endsAtError)}
        </p>
      ) : null}
      {capacityError ? (
        <p role="alert" className="text-sm text-error">
          {t(capacityError)}
        </p>
      ) : null}

      {isEditing && scope === "agenda" ? null : isEditing ? (
        <div className="text-sm text-text-secondary">
          <p>
            {t("entidad.actividadForm.audienceLabel")}: {t(AUDIENCE_KEYS[editing.audience])}
          </p>
          {editing.community ? (
            <p>
              {t("entidad.actividadForm.communityLabel")}: {editing.community.name}
            </p>
          ) : null}
          <p className="text-xs">{t("entidad.actividadForm.audienceLockedHint")}</p>
        </div>
      ) : !showAudience ? null : (
        <>
          <div>
            <label htmlFor="actividad-audience" className="mb-1 block text-sm font-medium text-text-form">
              {t("entidad.actividadForm.audienceLabel")}
            </label>
            <select
              id="actividad-audience"
              value={audience}
              onChange={(event) => setAudience(event.target.value as EventAudience)}
              className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
            >
              {audiences.map((value) => (
                <option key={value} value={value}>
                  {t(AUDIENCE_KEYS[value])}
                </option>
              ))}
            </select>
          </div>

          {audience === "community" ? (
            <div>
              <label htmlFor="actividad-community" className="mb-1 block text-sm font-medium text-text-form">
                {t("entidad.actividadForm.communityLabel")}
              </label>
              <select
                id="actividad-community"
                value={community}
                onChange={(event) => setCommunity(event.target.value)}
                aria-describedby={communities.isError ? "actividad-community-error" : undefined}
                className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
              >
                <option value="">{t("entidad.actividadForm.communityNone")}</option>
                {(communities.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {communities.isError ? (
                <p id="actividad-community-error" role="alert" className="mt-1 text-xs text-error">
                  {t("entidad.actividadForm.communitiesError")}
                </p>
              ) : null}
              {communityError ? (
                <p role="alert" className="mt-1 text-xs text-error">
                  {t(communityError)}
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <div>
        <label htmlFor="actividad-place" className="mb-1 block text-sm font-medium text-text-form">
          {t("entidad.actividadForm.placeLabel")}
        </label>
        <input
          type="search"
          value={placeSearch}
          onChange={(event) => setPlaceSearch(event.target.value)}
          aria-label={t("entidad.actividadForm.placeSearchLabel")}
          className="mb-2 w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
        />
        <select
          id="actividad-place"
          value={selectedPlace?.ine_code ?? ""}
          onChange={(event) => handlePlaceChange(event.target.value)}
          aria-describedby={places.isError ? "actividad-place-error" : undefined}
          className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
        >
          <option value="">{t("entidad.actividadForm.placeNone")}</option>
          {placeOptions().map((place) => (
            <option key={place.ine_code} value={place.ine_code}>
              {t("entidad.actividadForm.placeOption", { name: place.name, province: place.prov_name })}
            </option>
          ))}
        </select>
        {places.isError ? (
          <p id="actividad-place-error" role="alert" className="mt-1 text-xs text-error">
            {t("entidad.actividadForm.placeSearchError")}
          </p>
        ) : null}
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={!canSubmit || isPending}>
          {t("common.save")}
        </Button>
        <Button type="button" variant="secondary" onClick={() => onDone()} disabled={isPending}>
          {t("common.cancel")}
        </Button>
      </div>
      {mutation.isError ? (
        <p role="alert" className="text-sm text-error">
          {isEditing
            ? errorKindText(
                updateEvent.error,
                UPDATE_EVENT_ERROR_KEYS,
                t,
                "errors.eventMutation.desconocidoGuardar",
              )
            : errorKindText(
                createEvent.error,
                CREATE_EVENT_ERROR_KEYS,
                t,
                "errors.eventMutation.desconocidoCrear",
              )}
        </p>
      ) : null}
    </form>
  );
}
