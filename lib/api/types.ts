/**
 * Tipos de dominio usados por el panel, elegidos a mano desde
 * `types.generated.ts` (generado con `npm run gen:types` desde
 * `../popyplan/docs/schema.yaml`). No reexportamos el fichero generado
 * entero para que cada import documente qué endpoint lo origina.
 */
import type { components } from "./types.generated";

/**
 * `GET /api/users/users/me/`. Ensancha el esquema generado con
 * `preferred_language` (spec de diseño `2026-09-19-i18n-es-eu-ca`,
 * decisión 2): el backend ya lo devuelve
 * (`users/models.py::User.preferred_language`, `blank=True,
 * default=''`, `''` cuando la cuenta no ha elegido idioma —
 * `users/profile_serializers.py::MeSerializer`), pero
 * `docs/schema.yaml` todavía no se ha regenerado para esta tarea (es
 * trabajo de la tarea 6 del propio backend, verificado leyendo
 * `users/profile_serializers.py`/`users/tests/test_profile_api.py`, no
 * solo el esquema) — `Me` del esquema generado no lo lleva. Mismo
 * patrón de ensanche manual que `FamiliesSummary`/`PeopleMetrics` en
 * otras rondas de este fichero; se puede quitar en cuanto
 * `npm run gen:types` lo traiga solo.
 *
 * **Opcional, no obligatorio** (M6 de la revisión final de la rama de
 * i18n): un backend desplegado antes de esta tarea (o un `/me/` real
 * contra ese backend, plan decisión 2) no trae el campo en absoluto —
 * `hooks/useAuth.ts::applyAccountLanguage` ya lo trata como ausente con
 * `isSupportedLanguage(undefined) === false`, así que declararlo
 * obligatorio hacía mentir al tipo en runtime sin que ningún consumidor
 * lo necesitara así.
 */
export type Me = components["schemas"]["Me"] & {
  preferred_language?: string;
};

/**
 * `PATCH /api/users/users/update_profile/`
 * (`users/unified_viewset.py::UsersViewSet.update_profile`). **No hay
 * mismatch de contrato aquí** (corregido en M5 de la revisión final de
 * la rama de i18n — la nota anterior sí lo afirmaba, y era falsa): el
 * `@extend_schema` de la vista declara `responses={200: MeSerializer}`
 * y el código real lo cumple —
 * `users/profile_serializers.py::MeUpdateSerializer.to_representation`
 * delega en `MeSerializer(user, context=self.context).data`—, así que
 * la vista devuelve un `Me` completo de verdad (`id`/`org_memberships`
 * incluidos). Este tipo se limita a `preferred_language` porque es el
 * único campo que el panel necesita confirmar
 * (`hooks/useUpdatePreferredLanguage.ts`), no porque la respuesta real
 * traiga menos.
 */
export interface UpdatePreferredLanguageResponse {
  preferred_language: string;
}

/** Una entidad dentro de `Me.org_memberships`. */
export type OrgMembershipRef = components["schemas"]["OrgMembershipRef"];

/**
 * El tipo de organización de cada membresía **sí** llega, y se llama
 * `organization_type` (`users/profile_serializers.py::OrgMembershipRefSerializer`,
 * `source='organization.org_type'`): está en `OrgMembershipRef` del esquema
 * generado como `string` obligatorio, así que `resolveArea`
 * (`lib/auth/area.ts::isParaguas`) lo lee de ahí sin ampliar nada.
 *
 * Lo único que este tipo añade es `org_type?`, el nombre que la nota
 * original de la tarea W1 daba por bueno y que el backend nunca ha usado:
 * `isParaguas` lo sigue aceptando como respaldo (y varios fixtures de test
 * lo usan), de modo que un payload con cualquiera de los dos nombres
 * resuelve igual. Si algún día se retiran esos fixtures, se puede borrar
 * el campo y la rama de `isParaguas` a la vez.
 */
/**
 * El esquema regenerado (bloque 1 de territorio) ya trae
 * `OrgMembershipRef.is_administration: boolean` y `admin_level: string`
 * como campos **obligatorios** (spec §3.5, el backend siempre los deriva
 * de `org_type`; `admin_level` sale como `string` genérico, no como el
 * enum, porque `users/profile_serializers.py::OrgMembershipRefSerializer
 * .admin_level` es un `CharField` de solo lectura sin `choices`
 * declaradas ahí — sigue siendo uno de los valores de `AdminLevel` en
 * runtime).
 *
 * **`is_administration` se re-ensancha aquí a opcional, a propósito**: no
 * es un desajuste de contrato, es el respaldo que el propio
 * `lib/auth/area.ts::isParaguas` documenta y comprueba en tiempo de
 * ejecución (`typeof membership.is_administration === "boolean"`, si no
 * cae a `organization_type`/`org_type`) para un backend desplegado
 * *antes* de este bloque, que nunca mandó el campo — exactamente el caso
 * que fijan `lib/auth/area.test.ts` («sin `is_administration`… sigue el
 * respaldo») y varios fixtures de `test-utils/`. Declararlo obligatorio
 * porque el esquema ya lo obliga habría hecho mentir al tipo justo en el
 * escenario que existe para cubrir. `org_type?` es el otro respaldo, ya
 * documentado en su día para la tarea W1: el nombre que esa nota daba
 * por bueno y que el backend nunca ha usado.
 */
export type OrgMembershipForArea = Omit<OrgMembershipRef, "is_administration" | "business_active" | "business_plan" | "business_review"> & {
  /**
   * Solo en un negocio (`null` en el resto): estado y plan de su suscripción,
   * visibles para todo el equipo. Opcionales: un backend anterior no los manda.
   */
  business_active?: boolean | null;
  business_plan?: string | null;
  /**
   * `pending | approved | suspended` en un negocio (`null` en el resto):
   * lo ve todo el equipo, así que el aviso de suspensión llega a todos
   * (`NEGOCIOS.md` §6.5).
   */
  business_review?: string | null;
  org_type?: components["schemas"]["OrgTypeEnum"];
  is_administration?: boolean;
};

export type MeForArea = Omit<Me, "org_memberships"> & {
  org_memberships: OrgMembershipForArea[];
};

/** `GET /api/safety/platform-roles/me/`. */
export type PlatformRoleMe = components["schemas"]["PlatformRoleMe"];

/**
 * Nivel administrativo de una organización de tipo `administracion`
 * (spec de diseño `2026-09-19-territorio-administraciones-design.md`
 * §2.1). Cadena vacía en todo lo que no es una administración: el
 * backend lo declara `CharField(choices, blank=True)`, no nullable.
 *
 * Alias directo del esquema regenerado: `Organization.admin_level` sale
 * como `AdminLevelEnum | BlankEnum` (`BlankEnum` es `""`), exactamente
 * esta unión — drf-spectacular sí detecta el `blank=True` aquí (a
 * diferencia de `TerritoryKind`, ver más abajo) porque el campo del
 * modelo declara `choices` con blank explícito, mientras que
 * `territory_kind` es de solo lectura y su blank lo decide un servicio
 * aparte, no el propio `CharField`.
 */
export type AdminLevel = components["schemas"]["AdminLevelEnum"] | components["schemas"]["BlankEnum"];

/**
 * Forma del territorio declarado (spec §2.1): un atajo (`ccaa`,
 * `provincia`, `comarca`) o una lista literal de municipios
 * (`municipios`); cadena vacía si la administración no tiene territorio.
 * `territory_code` guarda el código del atajo o, con `municipios`, los
 * códigos INE separados por comas.
 *
 * **Tipo manual pese al esquema regenerado**: `Organization.territory_kind`
 * genera solo `TerritoryKindEnum` (los cuatro atajos, sin `""`), pero en
 * runtime el campo **sí** llega vacío para cualquier organización sin
 * territorio — confirmado leyendo el backend, no solo el esquema:
 * `entities/models.py::Organization.territory_kind` es
 * `CharField(choices=…, blank=True, default='')` y
 * `entities/services/territory.py::set_territory` escribe
 * `territory_kind = ''` explícitamente para «sin territorio». El motivo
 * de la discrepancia: es un campo de **solo lectura** en el serializer
 * (`entities/serializers.py::OrganizationSerializer.read_only_fields`),
 * y drf-spectacular no añade la variante en blanco a un `read_only`
 * derivado de un `CharField` con `choices` del mismo modo que lo hace
 * para uno editable como `admin_level` — mismo tipo de quirk que
 * `ProgramWriteFields`/`PricingTierUpdateRequest` documentan en este
 * fichero, aplicado a lectura en vez de a escritura.
 */
export type TerritoryKind = components["schemas"]["TerritoryKindEnum"] | "";

/**
 * `GET`/`PATCH /api/organizations/{id}/`. El esquema regenerado ya trae
 * los cuatro campos de territorio de la spec §2.1 más
 * `territory_places_count` (solo lectura), así que este tipo solo
 * ensancha dos:
 *
 * - `place`: el generado lo marca `string` (sin `null`), pero el modelo
 *   admite `place=NULL` para entidades sembradas antes de este bloque
 *   (`entities/serializers.py`: «el modelo admite place=NULL, entidades
 *   legado sin tocar»; `extra_kwargs = {'place': {'allow_null': False}}`
 *   solo bloquea **escribir** `null`, no impide que un `GET` lo
 *   devuelva). `EntidadDetail`/`SedeSelector` ya tratan su ausencia como
 *   «Sin municipio».
 * - `territory_kind`: se sustituye por el alias de arriba (`TerritoryKind`,
 *   con `""`), por el motivo que documenta su propio docstring.
 */
export type Organization = Omit<components["schemas"]["Organization"], "place" | "territory_kind"> & {
  /** Código INE de la sede (`Place.ine_code`), `null` si no la tiene. */
  place?: string | null;
  territory_kind: TerritoryKind;
  /**
   * Directorio público del municipio (`docs/DIRECTORIO_Y_FAVORITOS.md` §2
   * del backend). Manual porque `types.generated.ts` aún no se ha
   * regenerado con el esquema que los trae (`OrganizationSerializer`
   * ya los devuelve y acepta en `PATCH`). Opcionales a propósito: un
   * backend anterior no los manda.
   */
  listed_in_directory?: boolean;
  public_description?: string;
  /** `https://…` o vacío. */
  public_website?: string;
  public_email?: string;
  /** Teléfono de la entidad, nunca de una persona (máx. 20). */
  public_phone?: string;
};

export type OrgMembershipRole = components["schemas"]["OrgMembershipRoleEnum"];

export type OrgTypeEnum = components["schemas"]["OrgTypeEnum"];

/** Respuesta de `POST /api/auth/login/` (`docs/PANEL.md` §0: incluye `refresh`). */
export type LoginResponse = components["schemas"]["LoginResponse"];

/**
 * `GET /api/panel/{entidad,paraguas,plataforma}/*\/metrics/`
 * (`docs/PANEL.md` §1.4, esquema fijo). `people`/`attendance`/
 * `communities` llevan su propio `suppressed` de sección; cada fila de
 * `by_place`/`by_weekday_hour`/`series` lleva el suyo en `people`.
 */
export type MetricsResponse = components["schemas"]["MetricsResponse"];
export type PeopleMetrics = components["schemas"]["PeopleMetrics"];
export type EventsMetrics = components["schemas"]["EventsMetrics"];
export type EventsByAudience = components["schemas"]["EventsByAudience"];
export type AttendanceMetrics = components["schemas"]["AttendanceMetrics"];
export type CommunitiesMetrics = components["schemas"]["CommunitiesMetrics"];
export type ByPlaceRow = components["schemas"]["ByPlaceRow"];
export type ByWeekdayHourRow = components["schemas"]["ByWeekdayHourRow"];
export type SeriesRow = components["schemas"]["SeriesRow"];

/**
 * `GET /api/panel/{paraguas,plataforma}/compare/` (`docs/PANEL.md` §11,
 * tarea B2): compara el periodo pedido con el inmediatamente anterior de
 * igual longitud, desglosado por `group_by` (obligatorio en esta ruta,
 * a diferencia de métricas). `current`/`previous` de cada fila comparten
 * la forma de una celda suprimible (`people`/`attendance_rate` sujetos al
 * umbral, `events` nunca); `delta` es la resta indicador a indicador,
 * `null` + `suppressed: true` si cualquiera de los dos lados está
 * suprimido (`delta.events` sí se calcula siempre).
 */
export type CompareResponse = components["schemas"]["CompareResponse"];
export type CompareRow = components["schemas"]["CompareRow"];
export type CompareCelda = components["schemas"]["CompareCelda"];
export type CompareDelta = components["schemas"]["CompareDelta"];
export type ComparePeriodo = components["schemas"]["ComparePeriodo"];

/**
 * `docs/PANEL.md` §3 («Personas y actividades»). `PersonRow` es la fila
 * de `GET .../people/` y también la base de `PersonDetail`
 * (`GET .../people/{user_id}/`, que añade `communities`/`events`/
 * `verification_level`). Ninguno de los dos lleva `email`/`phone`/
 * `birth_date`/`document*`/`notes` (invariante 9): no están en el
 * esquema generado porque el serializer del backend nunca los expone.
 */
export type PersonRow = components["schemas"]["PersonRow"];
export type PersonDetail = components["schemas"]["PersonDetail"];
/**
 * Las cuatro visibilidades de una comunidad. `private_listed` («privada
 * pero visible», decisión del 2026-09-25) se lista como una abierta, pero
 * para entrar hace falta el código de invitación: una `private` no se ve
 * en ningún sitio, lo que mata a las comunidades de la gente —nadie puede
 * querer entrar en algo que no sabe que existe— aunque sea lo correcto
 * para el grupo de apoyo de una asociación.
 */
export type CommunityVisibility = components["schemas"]["VisibilityEnum"];

export type PersonCommunityRow = components["schemas"]["PersonCommunityRow"];
export type PersonEventRow = components["schemas"]["PersonEventRow"];
export type ReferentRef = components["schemas"]["ReferentRef"];
export type NextEventRef = components["schemas"]["NextEventRef"];

/**
 * Fila «Invitada (pendiente)» que `GET .../people/?include_invited=true`
 * añade al final de cada página (`docs/PANEL.md` §3b.7, tarea W3b): nunca
 * lleva `user_id` ni el resto de campos de `PersonRow` — solo lo
 * necesario para pintar la fila y actuar sobre la invitación
 * (reenviar/revocar por `invitation_id`). `email` no viaja aquí (invariante
 * 9/minimización): solo `display_name`, que también se borra si la
 * invitación deja de estar `pending` (§3b.2), aunque en la práctica esta
 * fila nunca aparece salvo para invitaciones `pending`.
 */
export interface InvitedPersonRow {
  invitation_id: number;
  display_name: string;
  status: "invited";
  invited_at: string | null;
}

/** Fila de `GET .../people/`: una persona ya miembro, o una invitación pendiente (§3b.7). */
export type PersonListRow = PersonRow | InvitedPersonRow;

/**
 * `GET /api/panel/entidad/{org_id}/people/` (`docs/PANEL.md` §3.2):
 * paginada (20 por página, `PageNumberPagination` estándar de DRF).
 *
 * **Al día (auditoría 2026-09):** el mismatch original ya no existe. El
 * esquema documentaba esta ruta como un array plano, pero hoy trae
 * `PersonRowPage` (`{count, next, previous, results: PersonRow[]}`), que
 * sí refleja lo que devuelve `panel/viewsets.py::EntidadPeopleView.get`.
 * Este tipo sigue siendo manual por otra razón: `results` es
 * `PersonListRow[]`, porque con `?include_invited=true` las últimas filas
 * de la página son `InvitedPersonRow` (§3b.7) y eso el esquema no lo
 * declara. Si algún día `PersonRowPage.results` admite las dos formas,
 * este tipo puede pasar a ser un alias del generado.
 */
export interface PaginatedPersonRowList {
  count: number;
  next: string | null;
  previous: string | null;
  results: PersonListRow[];
}

/** `GET /api/panel/entidad/{org_id}/events/` (`docs/PANEL.md` §3.4). Sin paginar. */
export type EntityEventRow = components["schemas"]["EntityEventRow"];
export type EntityEventCommunityRef = components["schemas"]["EntityEventCommunityRef"];
export type EntityEventOrganizerRef = components["schemas"]["EntityEventOrganizerRef"];

/**
 * Alta/edición de actividades desde el panel (`events/serializers.py
 * ::EventCreateSerializer`/`EventUpdateSerializer`, `events/viewsets.py
 * ::EventViewSet.create`/`update`). `GET/PATCH /api/events/{id}/`
 * devuelve `EventDetail` (alias directo del esquema generado, sin
 * discrepancias); `POST /api/events/` también.
 */
export type EventDetail = components["schemas"]["EventDetail"] & {
  /**
   * `signup` (por defecto) o `info` (solo informativa: sin inscripción,
   * aforo ni asistencia). Manual: el esquema generado aún no lo trae
   * aunque `EventDetailSerializer` ya lo devuelve; opcional por si el
   * backend es anterior (ausente = `signup`).
   */
  registration_mode?: RegistrationMode;
  /** Enlace externo `https://…` o vacío; vale para los dos modos. */
  external_url?: string;
};
/** `Event.registration_mode`: «Para apuntarse» o «Solo informativa». */
export type RegistrationMode = "signup" | "info";
export type EventAudience = components["schemas"]["Audience749Enum"];
/**
 * Nivel de una actividad (`events.Event.level`, `docs/PANEL.md` §17.6 del
 * backend): `""` es «todos los niveles». El esquema lo parte en
 * `LevelCaaEnum | BlankEnum`; aquí se une en un solo tipo.
 */
export type EventLevel = components["schemas"]["LevelCaaEnum"] | "";

/**
 * Campos que el panel escribe al crear/editar una actividad —
 * `EventCreateRequest`/`PatchedEventUpdateRequest` (generados) usan
 * `latitude`/`longitude` como `string` (formato `DecimalField` de DRF) y
 * marcan casi todo opcional de forma poco útil para un formulario; este
 * tipo manual es lo que de verdad rellena `ActividadForm.tsx`
 * (`latitude`/`longitude` como `number`, convertidos a la cadena que
 * espera el backend dentro de `hooks/useEventMutations.ts` con
 * `lib/events/coords.ts::formatCoordinateForApi`, mismo formato que ya
 * usa `popyplan-mobile/app/_utils/coords.ts`).
 *
 * **`audience`/`community` solo viajan al crear** (`EventUpdateSerializer.
 * Meta.fields` los excluye a propósito, junto a `owner_org` y
 * `recurrence_rule`: cambiar el espacio de una actividad a mitad de
 * camino dejaría dentro a gente que ya no puede estar) —
 * `EventUpdateFields` los omite con `Omit`, así que intentar mandarlos en
 * un `PATCH` es un error de compilación, no un 400 en tiempo de
 * ejecución. `owner_org` tampoco está aquí: lo añade
 * `useCreateEvent`/`toCreateEventBody` a partir del `orgId` del hook,
 * nunca lo decide el formulario (toda actividad creada desde el panel
 * nace sellada por la entidad, invariante 2).
 */
export interface EventWriteFields {
  title: string;
  description: string;
  starts_at: string;
  ends_at: string | null;
  audience: EventAudience;
  community: string | null;
  capacity: number | null;
  latitude: number | null;
  longitude: number | null;
  /**
   * Opcional: `""` (todos los niveles) no se manda al crear; al editar
   * viaja si está presente, también `""` (para quitar el nivel).
   */
  level?: EventLevel;
  /**
   * `registration_mode`/`external_url` (`docs/DIRECTORIO_Y_FAVORITOS.md`
   * §1). Al crear viajan si no son los valores por defecto; al editar,
   * solo si cambiaron (`ActividadForm`). Con `info`, `capacity` debe ir
   * vacío (400 si no) y el formulario no manda aforo ni acompañantes.
   */
  registration_mode?: RegistrationMode;
  external_url?: string;
}

/**
 * Cuerpo de `PATCH /api/events/{id}/` (`docs/PANEL.md`/`events/
 * serializers.py::EventUpdateSerializer`): todo opcional (solo se manda
 * lo que cambió) y sin `audience`/`community` (ver `EventWriteFields`).
 * **`starts_at` es responsabilidad de quien llama**: el backend lo
 * valida como futuro también al editar
 * (`EventCreateSerializer.validate_starts_at`, heredado por
 * `EventUpdateSerializer`), así que `ActividadForm.tsx` solo lo incluye
 * cuando de verdad cambió — reenviar el valor sin tocar de una actividad
 * ya empezada devolvería un 400 que no tiene nada que ver con lo que la
 * persona quería corregir (mismo criterio que
 * `popyplan-mobile/app/_containers/events/NewEvent/createEventPayload.ts
 * ::buildUpdateEventPayload`, que solo reenvía `starts_at` si cambió de
 * minuto).
 */
export type EventUpdateFields = Partial<Omit<EventWriteFields, "audience" | "community">>;

/**
 * `GET /api/events/{id}/attendees/`: array plano de `Attendee`, pese a
 * que `docs/schema.yaml` la marca como `PaginatedAttendeeList` —
 * `events/viewsets.py::EventViewSet.attendees` construye la respuesta a
 * mano (`Response(AttendeeSerializer(filas, many=True, ...).data)`, sin
 * paginador) y drf-spectacular envuelve igual porque el `ViewSet` tiene
 * `pagination_class` por defecto para sus acciones estándar. Ver
 * «Desviaciones» en el informe de esta tarea.
 */
export type Attendee = components["schemas"]["Attendee"];

/** Cuerpo de `POST /api/events/{id}/attendance/`. */
export type AttendanceMarkRequest = components["schemas"]["AttendanceMarkRequest"];
/** Respuesta real de `POST /api/events/{id}/attendance/`: `{user_id, status}` (`events/viewsets.py`). */
export interface AttendanceMarkResponse {
  user_id: number;
  status: components["schemas"]["AttendeeStatusEnum"];
}

/** Cuerpo de `POST /api/events/{id}/checkin/`. */
export type CheckinRequest = components["schemas"]["CheckinRequest"];
/**
 * Respuesta real de `POST /api/events/{id}/checkin/`: `{status, already}`
 * (`docs/PANEL.md` §4.3), aunque `docs/schema.yaml` la marca (mal) como
 * `EventDetail` — el `@extend_schema` de `checkin` en `events/viewsets.py`
 * no declara `responses=`, así que drf-spectacular usa por defecto el
 * serializer del `ViewSet` (`EventDetailSerializer`).
 */
export interface CheckinResponse {
  status: "attended";
  already: boolean;
}

/**
 * `GET`/`POST`/`DELETE /api/organizations/{id}/references/`
 * (`docs/SEGURIDAD_Y_MODERACION.md` §8).
 */
export type Reference = components["schemas"]["Reference"];
export interface PaginatedReferenceList {
  count: number;
  next: string | null;
  previous: string | null;
  results: Reference[];
}

/**
 * `GET /api/safety/reports/queue/` y `GET /api/safety/help-requests/pending/`
 * (`docs/SEGURIDAD_Y_MODERACION.md` §4-§5): ninguna de las dos pagina de
 * verdad (`ReportViewSet.queue`/`HelpRequestViewSet.pending` responden
 * `Response(Serializer(qs, many=True).data)`, un array plano — nunca
 * `{count, next, previous, results}`, pese a que `docs/schema.yaml` las
 * marque mal como paginadas, mismo patrón que `Attendee`/`HelpRequestRow`
 * más abajo). Corregido en la tarea W6 tras un fallo real en
 * `e2e/plataforma.spec.ts` (`ReportesQueuePlataforma.tsx` leía
 * `reports.data.results` de un array, `TypeError: Cannot read
 * properties of undefined (reading 'length')`) y una revisión de
 * `useEntityHome.ts::fetchOptionalCount`, que hacía lo mismo con
 * `.count` para las dos tarjetas de guardia del Inicio de entidad — el
 * Inicio nunca había mostrado un recuento real, solo `undefined`,
 * porque ningún test lo ejercitaba contra el backend de verdad. El
 * Inicio de entidad cuenta ahora `.length` del array.
 */

/**
 * `GET /api/safety/reports/queue/?organization=<id>` (§4): array plano
 * de `Report` (sin `target`, a diferencia del detalle) — nunca
 * paginado, ver arriba.
 */
export type ReportRow = components["schemas"]["Report"];

/** `GET /api/safety/reports/{id}/` (§4): añade `target` sobre `Report`. */
/**
 * El esquema incluye `where` en el `target` de publicaciones y comentarios.
 * Si una respuesta lo omite, el detalle usa `community_display` como
 * alternativa (ver `ReporteDetail`).
 */
export type ReportTarget = components["schemas"]["ReportTarget"] & { where?: PostWhere };
export type ReportDetail = Omit<components["schemas"]["ReportDetail"], "target"> & { target: ReportTarget };
export type ReportResolution = components["schemas"]["ReportResolveResolutionEnum"];
/** Cuerpo de `POST /api/safety/reports/{id}/resolve/`. */
export type ReportResolveRequest = components["schemas"]["ReportResolveRequest"];
/** Cuerpo de `POST /api/safety/reports/{id}/escalate/`. */
export type ReportEscalateRequest = components["schemas"]["ReportEscalateRequest"];

/**
 * `HelpRequest.user_display` gana `is_member`/`referent` (tarea «ficha,
 * pertenencia y referente en los avisos de ayuda»): si la persona tiene
 * membresía en la entidad del aviso, y su referente ahí (`{id,
 * public_name}`), si tiene uno asignado. Al escribir esta tarea el
 * backend lo expone en `docs/schema.yaml` como `HelpRequestUserDisplay`
 * (commit 57f8e1d): alias directo del tipo generado.
 */
export type HelpRequestUserDisplay = components["schemas"]["HelpRequestUserDisplay"];

/**
 * `GET /api/safety/help-requests/pending/?organization=<id>` (§5): sin
 * paginar de verdad (`Response(HelpRequestSerializer(qs, many=True).data)`
 * en `safety/viewsets.py`), pese a que `docs/schema.yaml` la marca (mal)
 * como `PaginatedHelpRequestList` — mismo patrón que `Attendee` en W3.
 */
export type HelpRequestRow = Omit<components["schemas"]["HelpRequest"], "user_display"> & {
  user_display: HelpRequestUserDisplay;
};

/**
 * `HelpRequestRow.support_responses` (`docs/PANEL.md` §14.4, tarea 1 del
 * plan de red de apoyo): un apoyo de la red de la persona que ya
 * respondió «me encargo» (`POST /api/support/help-requests/{id}/respond/`,
 * `support.SupportHelpNotice`). **Solo los que respondieron** — a quién
 * más se avisó es cosa de la persona, no de la entidad (invariante 9: solo
 * `{id, public_name}`, nunca contacto). Sin consumidor todavía: exportado
 * para que `GuardiaPanel.tsx`/`AyudaPendienteList.tsx` puedan pintar «X,
 * de su red, se encarga» sin tener que repetir el índice del array.
 */
export type SupportResponse = HelpRequestRow["support_responses"][number];

/**
 * `GET /api/communities/{id}/members/`, `.../pending-requests/` y las
 * respuestas de `approve`/`reject`/`role` (`CommunityMemberSerializer`,
 * `communities/serializers.py`). `docs/schema.yaml` documenta mal estas
 * rutas: las marca como si devolvieran `Community` completa (o un array
 * de ella); en realidad son esto, uno o en lista. Tipo manual: no existe
 * en `types.generated.ts`.
 */
export interface CommunityMember {
  id: string;
  user_id: string;
  username: string;
  full_name: string;
  profile_picture: string | null;
  /** `owner` nunca sale de `members`/`pending-requests` con este rol salvo el propietario. */
  role: "owner" | "moderator" | "member";
  status: "active" | "pending" | "rejected" | "left";
  accepted_conduct_at: string | null;
  is_online: boolean;
  joined_at: string;
}

/** Cuerpo de `PATCH /api/communities/{id}/members/{member_id}/role/`. */
export interface CommunityMemberRoleRequest {
  role: "moderator" | "member";
}

/**
 * `owner` de `CommunityList`/`Community` (`Community.owner_display()`,
 * `communities/models.py`): `types.generated.ts` lo deja como
 * `{[key: string]: unknown}` porque el esquema no tipa el diccionario.
 */
export interface CommunityOwnerRef {
  type: "organization" | "profile";
  id: number | string;
  name: string;
  verified: boolean;
  logo?: string | null;
}

/**
 * `GET /api/communities/?...` (`CommunityListSerializer`): fila de la
 * lista general, paginada (`PageNumberPagination` estándar). El panel la
 * usa para «Comunidades» de la entidad con `?owner_org=<id>`
 * (`hooks/useEntityCommunities.ts`), que el backend filtra y además
 * atiende en modo privilegiado para titular/moderador de esa entidad:
 * con él llegan también sus comunidades `private` y las de los dos
 * espacios de POP Familias. `docs/schema.yaml` no declara ese parámetro
 * (el `list` no tiene `@extend_schema(parameters=…)`), así que no sale
 * en `types.generated.ts`; el lote 2 del backend lo documenta.
 */
export type EntityCommunityRow = Omit<components["schemas"]["CommunityList"], "owner"> & {
  owner: CommunityOwnerRef;
};
export interface PaginatedCommunityList {
  count: number;
  next: string | null;
  previous: string | null;
  results: EntityCommunityRow[];
}

/**
 * `GET`/`POST`/`DELETE /api/organizations/{id}/members/` (§8): equipo
 * completo de la entidad, sin paginar de verdad
 * (`Response(OrgMembershipSerializer(qs, many=True).data)` en
 * `entities/viewsets.py`) pese a que el esquema generado lleve
 * `PaginatedOrgMembershipList` — mismo patrón que `references` y
 * `Attendee`.
 */
export type OrgMembershipFull = components["schemas"]["OrgMembership"];
/**
 * Fila de `GET .../members/?role=referente`: lo justo para elegir un
 * referente (`id` de la membresía, `user` de la cuenta), sin contacto.
 */
export type OrgReferent = Pick<OrgMembershipFull, "id" | "user" | "public_name" | "role">;
/** Cuerpo de `POST /api/organizations/{id}/members/`. */
export type OrgMembershipCreateRequest = components["schemas"]["OrgMembershipRequest"];

/**
 * `GET /api/organizations/{id}/references/`: mismo patrón — array plano
 * de verdad (`entities/viewsets.py::OrganizationViewSet.references`),
 * aunque exista un `PaginatedReferenceList` (arriba) pensado para una
 * paginación que esta ruta no aplica hoy.
 */
export type ReferenceList = Reference[];

/** Cuerpo de `POST /api/organizations/{id}/scope/`. */
export type OrgScopeRequest =
  | { places: string[] }
  | { province: string }
  | { comarca: string };
/** Respuesta de `POST /api/organizations/{id}/scope/`: `{added, total}`. */
export interface OrgScopeResponse {
  added: number;
  total: number;
}

/**
 * `docs/PANEL.md` §5 («Comunicaciones oficiales»):
 * `GET`/`POST /api/panel/entidad/{org_id}/announcements/`. Array plano
 * (`@extend_schema` de la vista no envuelve en paginador — verificado
 * contra `panel/viewsets.py`, no solo el esquema).
 */
export type Announcement = components["schemas"]["Announcement"];
/** Cuerpo de `POST /api/panel/entidad/{org_id}/announcements/`. */
export type AnnouncementCreateRequest = components["schemas"]["AnnouncementCreateRequest"];
/**
 * `audience` real (`docs/PANEL.md` §5.2) es una de estas tres formas; el
 * esquema generado la deja como `string` a secas (el backend reconstruye
 * la forma de entrada/salida a mano, sin enum) — este tipo documenta las
 * formas válidas para el formulario de composición, sin sustituir al tipo
 * generado en las respuestas.
 */
export type AnnouncementAudienceInput = "members" | "families" | `community:${string}`;

/**
 * `docs/PANEL.md` §6 («Encuestas»): `GET`/`POST
 * /api/panel/entidad/{org_id}/surveys/` y `.../surveys/{sid}/results/`.
 * Listado sin paginar (mismo patrón que `Announcement`).
 */
export type Survey = components["schemas"]["Survey"];
export type SurveyCreateRequest = components["schemas"]["SurveyCreateRequest"];

/**
 * `GET /api/panel/entidad/{org_id}/surveys/` **pagina**, aunque el esquema
 * la declare como `Survey[]` a secas.
 *
 * Mismatch encontrado recorriendo el panel de verdad (auditoría de
 * producto, 2026-09-23): el hook la trataba como array plano y la página
 * de Encuestas reventaba con `surveys.data.map is not a function` en
 * cuanto la entidad tenía alguna. Misma clase que el de `reports/queue`
 * (que resultó ser al revés: paginada en el panel, array plano de
 * verdad), y por el mismo motivo — los tests mockeaban la forma, así que
 * nunca se ejercitaba la real.
 */
export interface PaginatedSurveyList {
  count: number;
  next: string | null;
  previous: string | null;
  results: Survey[];
}
export type SurveyQuestion = components["schemas"]["SurveyQuestion"];
export type SurveyQuestionInput = components["schemas"]["SurveyQuestionInputRequest"];
/** `kind` de una encuesta: `post_event` (automática) o `periodic` (creada desde el panel). */
export type SurveyKind = components["schemas"]["Kind049Enum"];
/** `kind` de una pregunta: `stars_1_5`, `scale_4` o `text_short`. */
export type SurveyQuestionKind = components["schemas"]["KindFe1Enum"];
/** Fila agregada de `GET .../surveys/{sid}/results/`. */
export type SurveyQuestionResult = components["schemas"]["SurveyQuestionResult"];
/** `GET /api/panel/entidad/{org_id}/surveys/{sid}/results/` (`docs/PANEL.md` §6.6). */
export type SurveyResults = components["schemas"]["SurveyResults"];

/**
 * `docs/PANEL.md` §7 («Biblioteca de recursos»): `GET`/`POST
 * /api/organizations/{org_id}/resources/` y `GET`/`PATCH`/`DELETE
 * .../resources/{rid}/`. Listado sin paginar. `EntityResourceWriteRequest`
 * admite `multipart/form-data` (fichero) además de JSON — ver
 * `hooks/useCreateResource.ts`/`useUpdateResource.ts`, que construyen un
 * `FormData` cuando hay fichero y JSON normal cuando no lo hay.
 */
export type EntityResource = components["schemas"]["EntityResource"];
export type EntityResourceWriteRequest = components["schemas"]["EntityResourceWriteRequest"];
export type PatchedEntityResourceWriteRequest =
  components["schemas"]["PatchedEntityResourceWriteRequest"];
/** `category` de un recurso (`docs/PANEL.md` §7.1). */
export type ResourceCategory = components["schemas"]["CategoryEnum"];
/** `kind` de un recurso (`docs/PANEL.md` §7.1). */
export type ResourceKind = components["schemas"]["Kind839Enum"];
/** `audience` de un recurso (`docs/PANEL.md` §7.2): `members`, `families` o `public`. */
export type ResourceAudience = components["schemas"]["Audience743Enum"];

/**
 * `docs/PANEL.md` §8 («POP Familias», tarea P6): `GET /api/panel/entidad
 * /{org_id}/families/` — resumen del espacio separado de la entidad.
 * `Community.space`/`allow_cross_space` ya llegan en `EntityCommunityRow`
 * (`CommunityList` los expone, §8.1) y no necesitan tipo propio.
 *
 * **La ampliación a mano que este tipo llevaba ya no hace falta**: el fix
 * de backend que suprime `members_count` (`null` + `suppressed: true`)
 * para quien no tiene `ver_lista_nominal` llegó documentado en
 * `docs/schema.yaml` con la tarea de la red de apoyo (§14.5) —
 * `FamiliesSummary.members_count`/`FamilyCommunityRow.members_count` ya
 * son `number | null` con `suppressed: boolean` obligatorio en el
 * esquema generado, así que se usan tal cual.
 */
export type FamiliesSummaryCommunityRow = components["schemas"]["FamilyCommunityRow"];
/**
 * §14.5 (red de apoyo): además del resumen de comunidades de familias de
 * siempre, trae los cuatro contadores agregados de
 * `support.services.metrics.families_counters` — `people_with_support_network`/
 * `active_supporters`/`supporters_notified_on_help` como
 * `SuppressibleCount` (`{value: number | null; suppressed: boolean}`,
 * misma regla de supresión que el resto del panel, `PANEL_MIN_GROUP_SIZE`)
 * y `missing_families_space_supporters` como entero sin umbral (no
 * describe personas, describe una tarea pendiente de la propia entidad).
 * Ya llegan tipados así en el esquema generado, sin ampliación a mano.
 */
export type FamiliesSummary = components["schemas"]["FamiliesSummary"];
/** `{value: number | null; suppressed: boolean}` — ver `FamiliesSummary` arriba. */
export type SuppressibleCount = components["schemas"]["SuppressibleCount"];
export type FamilyUpcomingEvent = components["schemas"]["FamilyUpcomingEvent"];
export type FamilyAnnouncementRow = components["schemas"]["FamilyAnnouncementRow"];
export type FamilyResourceRow = components["schemas"]["FamilyResourceRow"];

/**
 * Cuerpo de `POST /api/communities/` para crear una comunidad de la
 * entidad desde el panel, de miembros (`space: 'members'`,
 * `ComunidadesPanel.tsx`) o de familias (`space: 'families'`,
 * `FamiliasPanel.tsx`, §8.1): `owner_org` es obligatorio en la práctica
 * siempre que el panel crea una comunidad (sin él, una `families` da
 * 400 — «solo una comunidad con `owner_org` puede ser `families`» —, y
 * una `members` sin `owner_org` no se vería como comunidad de la
 * entidad), aunque `CommunityRequest` los deje opcionales en el esquema
 * general (una comunidad normal de perfil libre no los lleva).
 * `space` usa `SpaceEnum` del esquema (`"members" | "families"`, ya
 * generalizado — el tipo anterior, `CreateFamiliesCommunityRequest`,
 * lo fijaba a `"families"` a mano) en vez de dejarlo opcional como en
 * `CommunityRequest`: los dos únicos llamantes del panel siempre lo
 * declaran de forma explícita.
 */
export interface CreateCommunityRequest {
  name: string;
  description?: string;
  visibility?: components["schemas"]["VisibilityEnum"];
  code_of_conduct?: string;
  space: components["schemas"]["SpaceEnum"];
  owner_org: number;
}

/** Cuerpo de `PATCH /api/communities/{id}/` para el cruce de espacios (§8.1). */
export interface ToggleCrossSpaceRequest {
  allow_cross_space: boolean;
}

/**
 * `GET /api/communities/{id}/` (`CommunitySerializer`, ficha completa):
 * a diferencia de `EntityCommunityRow` (`CommunityList`), trae
 * `code_of_conduct` — el único campo que le falta a la fila del listado
 * para poder rellenar el formulario de «Editar comunidad»
 * (`hooks/useCommunity.ts`, `components/entidad/EditarComunidadDialog.tsx`).
 * `name`/`description`/`visibility` ya llegan en `EntityCommunityRow`, así
 * que el diálogo de edición solo pide esta ficha para completar el
 * código de conducta — nunca sustituye al listado como fuente del resto
 * de campos.
 */
export type CommunityDetail = components["schemas"]["Community"];

/**
 * Cuerpo de `PATCH /api/communities/{id}/` para «Editar comunidad»
 * (`hooks/useUpdateCommunity.ts`, solo titular/moderador): `space` no
 * está aquí a propósito — el backend rechaza cambiarlo tras crear la
 * comunidad (`validate_space`, ver `CreateCommunityRequest` arriba), así
 * que el formulario de edición no lo ofrece.
 */
export interface UpdateCommunityRequest {
  name?: string;
  description?: string;
  visibility?: components["schemas"]["VisibilityEnum"];
  code_of_conduct?: string;
}

/**
 * `docs/PANEL.md` §3b («Alta de personas: invitaciones e importación»,
 * tarea W3b): `GET`/`POST /api/organizations/{org_id}/invitations/`,
 * `.../invitations/{iid}/resend/` y `.../invitations/{iid}/` (`DELETE`).
 * `email`/`display_name` solo llevan dato mientras `status='pending'`
 * (minimización de datos, §3b.2/§3b.4): al aceptarse, caducar o
 * revocarse se borran y el listado los muestra vacíos sin dejar de
 * listar la fila.
 */
export type EntityInvitation = components["schemas"]["EntityInvitation"];
export type EntityInvitationStatus = components["schemas"]["EntityInvitationStatusEnum"];
/** Cuerpo de `POST /api/organizations/{org_id}/invitations/` (§3b.2). */
export type EntityInvitationCreateRequest = components["schemas"]["EntityInvitationCreateRequest"];

/**
 * `POST /api/organizations/{org_id}/invitations/import/?dry_run=`
 * (`docs/PANEL.md` §3b.3): tipo manual — el esquema generado no declara
 * el cuerpo de la respuesta 200 (`@extend_schema` de la vista no lleva
 * `responses=`, mismo patrón que `AttendanceMarkResponse`/`CheckinResponse`
 * en W3), así que se toma tal cual del contrato documentado.
 */
export interface ImportPeopleRowError {
  row: number;
  email: string;
  error: string;
}
export interface ImportPeopleResult {
  created: number;
  resent: number;
  already_members: number;
  errors: ImportPeopleRowError[];
}

/**
 * `docs/SEGURIDAD_Y_MODERACION.md` §8 (tarea W5, panel de plataforma):
 * `GET /api/organizations/?verified=&parent=&search=&page=`, truly
 * paginada (`PageNumberPagination` estándar, a diferencia de la mayoría
 * de rutas de `panel/`, que no paginan de verdad — aquí sí, verificado
 * contra `entities/viewsets.py::OrganizationViewSet` sin `pagination_class`
 * propio, así que hereda el de DRF). `POST` (mismo path) da de alta una
 * entidad.
 */
export type PaginatedOrganizationList = components["schemas"]["PaginatedOrganizationList"];
/** Cuerpo de `POST /api/organizations/` (§8). */
export type OrganizationCreateRequest = components["schemas"]["OrganizationCreateRequest"];

/**
 * `docs/SEGURIDAD_Y_MODERACION.md` §1: roles de plataforma
 * (`safety.PlatformRole`), solo `superadmin`. `GET
 * /api/safety/platform-roles/` no pagina de verdad (`Response(...,
 * many=True)` sobre un queryset sin paginador, según el propio contrato:
 * "lista sin paginar de roles vigentes").
 */
export type PlatformRole = components["schemas"]["PlatformRole"];
export type PlatformRoleName = components["schemas"]["Role636Enum"];
/** Cuerpo de `POST /api/safety/platform-roles/`. */
export type PlatformRoleGrantRequest = components["schemas"]["PlatformRoleGrantRequest"];

/**
 * `docs/SEGURIDAD_Y_MODERACION.md` §7: cola de revisión de verificación
 * (`verifier`/`superadmin`), `GET /api/users/verification/reviews/queue/`
 * — paginada de verdad (`PaginatedVerificationReviewList`, coincide con
 * el esquema).
 */
export type VerificationReview = components["schemas"]["VerificationReview"];
export type PaginatedVerificationReviewList =
  components["schemas"]["PaginatedVerificationReviewList"];
/** Cuerpo de `POST /api/users/verification/reviews/{id}/decide/`. */
export type VerificationReviewDecideRequest =
  components["schemas"]["VerificationReviewDecideRequest"];

/**
 * `GET /api/users/users/?search=` (`users/unified_viewset.py::list_users`):
 * el `@extend_schema` de la vista declara `UserListResponse` (envuelve
 * `UserProfile`), pero el código real serializa con `MeSerializer` sobre
 * la paginación estándar de DRF — mismo patrón de mismatch que el resto
 * de esta fase. Tipo manual acotado a lo que usa el buscador de
 * `roles/page.tsx`: id, usuario y correo, nada de perfil completo.
 */
export interface PlatformUserSearchRow {
  id: number;
  username: string;
  email: string;
}
export interface PaginatedPlatformUserSearchList {
  count: number;
  next: string | null;
  previous: string | null;
  results: PlatformUserSearchRow[];
}

/**
 * `GET /api/admin/dashboard-stats/` (`pop/dashboard_api.py::DashboardStatsView`):
 * sin serializer declarado (`drf-spectacular` no puede inferirlo, según
 * el propio informe de la tarea P5), así que no hay tipo generado. Tipo
 * manual tomado directamente del código de la vista.
 */
export interface DashboardStats {
  totals: { users: number; events: number; chats: number; communities: number };
  users: {
    active: number;
    blocked: number;
    verified: number;
    new_today: number;
    new_week: number;
    growth_pct: number;
  };
  events: {
    scheduled: number;
    growth_pct: number;
    by_audience: { audience: string; count: number }[];
  };
  reports: { pending: number };
  help_requests: { pending: number };
  registrations_weekly: { date: string; count: number }[];
}

/**
 * `docs/PANEL.md` §12 («Programas», tarea B3 backend / W3 panel): módulo
 * programa de la entidad — campaña con fechas cerradas, presupuesto
 * declarado (`budget_cents`, céntimos) e informe final agregado.
 * Invariante 1 extendida: la salida nunca lista personas.
 */
export type Program = components["schemas"]["Program"];
export type ProgramStatus = components["schemas"]["ProgramStatusEnum"];
/** Cuerpo de `POST .../programs/{id}/close/`. */
export type ProgramCloseRequest = components["schemas"]["ProgramCloseRequest"];

/**
 * Campos editables de un programa (`ProgramInputSerializer`,
 * `programs/serializers.py` en el backend): `name`/`starts_on`/`ends_on`/
 * `budget_cents` obligatorios, `description`/`funder` opcionales
 * (`required=False, default=''`). El esquema generado
 * (`PatchedProgramInputRequest`) marca `description`/`funder` como
 * obligatorios pese al `partial=True` real de `PATCH` — quirk de
 * drf-spectacular con un campo `default=''` no de solo lectura, mismo
 * patrón de mismatches ya documentado en este fichero (`Attendee`,
 * `HelpRequestRow`…). Tipo manual con todos los campos opcionales, que es
 * el comportamiento real de `ProgramDetailView.patch`.
 */
export interface ProgramWriteFields {
  name: string;
  description: string;
  funder: string;
  starts_on: string;
  ends_on: string;
  budget_cents: number;
}

/**
 * `GET /api/safety/audit/` y `GET /api/panel/entidad/{id}/audit/`.
 *
 * **Al día (auditoría 2026-09):** el esquema ya trae `AuditLog` y
 * `PaginatedAuditLogList` (el backend regeneró `docs/schema.yaml` tras la
 * tarea P6), así que la nota anterior — «no existe en
 * `types.generated.ts`» — ya no vale. `AuditActor` pasa a ser un alias
 * del generado, idéntico campo a campo. `AuditLogEntry` sigue siendo
 * manual por dos diferencias reales con `AuditLog`:
 *
 * 1. `ip?: string | null` no está en el generado. El serializer solo la
 *    añade cuando el contexto trae `show_ip=True` (`audit-list`,
 *    exclusivo de `superadmin`; la vista acotada a una entidad nunca la
 *    manda), y drf-spectacular no sabe declarar un campo condicional.
 * 2. `metadata` es `Record<string, unknown>` aquí y `unknown` en el
 *    generado: `AuditoriaPanel` la recorre como pares `clave=valor`, y
 *    con `unknown` habría que comprobar la forma en cada uso.
 *
 * `PaginatedAuditLogList` también es manual: el generado marca todos sus
 * campos como opcionales (drf-spectacular lo hace en cada respuesta
 * paginada) y `results` lleva `AuditLog`, no `AuditLogEntry`.
 */
export type AuditActor = components["schemas"]["AuditActor"];
export interface AuditLogEntry {
  id: string;
  actor: AuditActor;
  action: string;
  target_type: string;
  target_id: string;
  metadata: Record<string, unknown>;
  ip?: string | null;
  created_at: string;
}
export interface PaginatedAuditLogList {
  count: number;
  next: string | null;
  previous: string | null;
  results: AuditLogEntry[];
}

/**
 * `docs/PANEL.md` §13 («Contratos y facturación», tarea B4 backend / W4
 * panel): tramos de precio, contratos y facturas de una entidad — área
 * exclusiva de plataforma (ninguna entidad, ni siquiera su titular, la
 * ve). Lectura `superadmin`/`support`; escritura (crear/editar/activar/
 * finalizar/pagar) solo `superadmin`, comprobada a mano en cada vista
 * (`hooks/useBilling.ts`). Invariante 7: un contrato `ended` no limita
 * ninguna función de la entidad — este módulo solo lee/escribe
 * `billing`, nunca condiciona otro permiso.
 */
export type PricingTier = components["schemas"]["PricingTier"];
/** Entrada de `POST .../tiers/`. */
export type PricingTierCreateRequest = components["schemas"]["PricingTierInputRequest"];
/**
 * Entrada de `PATCH .../tiers/{id}/` (`partial=True`). El esquema
 * generado (`PatchedPricingTierInputRequest`) marca `min_population`/
 * `is_active` como obligatorios pese al `partial=True` real del backend
 * (`PricingTierInputSerializer(required=False, default=…)`) — mismo
 * quirk de drf-spectacular con un campo `default` no de solo lectura ya
 * documentado en `ProgramWriteFields` (más arriba en este fichero). Tipo manual con todo
 * opcional, que es el comportamiento real de `PricingTierDetailView.patch`.
 */
export interface PricingTierUpdateRequest {
  name?: string;
  min_population?: number;
  max_population?: number | null;
  annual_price_cents?: number;
  is_active?: boolean;
}

/**
 * Salida de un contrato (`ContractSerializer`): entidad y tramo
 * resumidos (`_OrganizationBrief`/`_TierBrief`) más `invoices_count`/
 * `pending_amount_cents` calculados. El esquema generado marca
 * `starts_on`/`ends_on`/`status`/`notes` como `readonly` porque son de
 * solo lectura en *este* serializer de salida — la escritura real va por
 * `ContractCreateRequest`/`ContractUpdateRequest`, no por `Contract`.
 */
export type Contract = components["schemas"]["Contract"];
export type ContractStatus = components["schemas"]["ContractStatusEnum"];
/** Entrada de `POST .../contracts/`: `organization`/`tier` por id. */
export type ContractCreateRequest = components["schemas"]["ContractInputRequest"];
/**
 * Entrada de `PATCH .../contracts/{id}/` (`partial=True`): solo fechas y
 * notas — `organization`/`tier`/`status` no se tocan por aquí (`status`
 * cambia con `activate`/`end`, `docs/PANEL.md` §13.1).
 */
export type ContractUpdateRequest = components["schemas"]["PatchedContractUpdateRequest"];

export type Invoice = components["schemas"]["Invoice"];
/**
 * `Invoice.status` (`docs/PANEL.md` §13.1: propiedad calculada, nunca
 * persistida — `paid` si `paid_on`, si no `overdue`/`pending` según
 * `due_on`) llega como `string` a secas en `types.generated.ts`
 * (drf-spectacular no anota el `SerializerMethodField` con un literal).
 * Tipo manual con los tres valores reales, para pintar el chip de estado
 * sin un `string` suelto.
 */
export type InvoiceStatus = "paid" | "pending" | "overdue";
/** Entrada de `POST .../contracts/{id}/invoices/`: `number` único (400 si se repite). */
export type InvoiceCreateRequest = components["schemas"]["InvoiceInputRequest"];
/** Entrada de `POST .../invoices/{id}/pay/`. */
export type InvoicePayRequest = components["schemas"]["InvoicePayRequest"];

/** `GET .../summary/` (portada de plataforma, `docs/PANEL.md` §13.2). */
export type BillingSummary = components["schemas"]["BillingSummary"];

/**
 * `GET /api/panel/entidad/{org_id}/people/{user_id}/support/`
 * (`docs/PANEL.md` §14.5): lo único que ve el referente asignado de la
 * red de apoyo de una persona — solo vínculos efectivos (activos y sin
 * pausa), nunca fechas, contacto, pendientes ni quién invitó a quién. El
 * esquema generado llama a esta fila `ReferentNetworkRow`
 * (`support/serializers.py`, spec §5.2), no `PersonSupportRow`: se
 * realiasa aquí con el nombre que usa el resto de este módulo para lo
 * que ve el panel de una persona (`PersonDetail`, `PersonRow`…).
 */
export type PersonSupportRow = components["schemas"]["ReferentNetworkRow"];
/** `relationship` de un vínculo de la red de apoyo (`docs/PANEL.md` §14.2). */
export type SupportRelationship = components["schemas"]["RelationshipEnum"];

/**
 * `POST /api/organizations/` con la sede obligatoria (spec §4.3, «Alta
 * de entidad: sede obligatoria»). Alias directo: el esquema regenerado
 * ya marca `OrganizationCreateRequest.place` como obligatorio (sin `?`),
 * así que no hace falta ensancharlo a mano.
 */
export type OrganizationCreateInput = OrganizationCreateRequest;

/**
 * Fila de `GET /api/places/?ine_code=a,b&search=&ccaa_code=&prov_code=
 * &comarca_code=&page=` (spec §3.3, ampliada con los tres filtros de
 * código por decisión del coordinador del bloque): listado de municipios
 * de solo lectura, autenticado y paginado (solo `is_active`), sin ningún
 * dato personal. Los tres filtros de código son de coincidencia exacta y
 * combinables entre sí y con `search`/`ine_code`; el `count` de
 * `PaginatedPlaceList` es el total que casa con el filtro, no el tamaño
 * de la página.
 *
 * El esquema regenerado ya trae `components["schemas"]["Place"]` con
 * exactamente estos doce campos, así que casi todo podría ser un alias
 * directo — **salvo `latitude`/`longitude`**, que el generado tipa como
 * `number` a secas. Confirmado contra el backend (`places/models.py`,
 * sin `null=True`; `places/serializers.py::PlaceSerializer` las expone
 * con `FloatField(read_only=True)` a propósito para no heredar el
 * `DecimalField`-como-cadena de DRF): en este backend nunca llegan
 * `null`. El tipo se queda `number | null` de todos modos, a propósito
 * más defensivo que el contrato — `lib/metrics/mapScale.ts::toFiniteNumber`
 * ya sabe descartar en silencio un municipio sin coordenada válida (fila
 * de la tabla intacta, sin burbuja en el mapa), y
 * `lib/metrics/mapScale.test.ts` fija ese camino con `latitude: null`;
 * quitar el `| null` rompería esa cobertura sin ganar nada, porque
 * `toFiniteNumber` acepta `unknown` y compila igual con cualquiera de
 * los dos tipos.
 */
export interface PlaceRow {
  ine_code: string;
  name: string;
  name_local: string;
  comarca_code: string;
  comarca_name_es: string;
  comarca_name_eu: string;
  prov_code: string;
  prov_name: string;
  ccaa_code: string;
  ccaa_name: string;
  latitude: number | null;
  longitude: number | null;
}

/**
 * Envoltorio DRF estándar de `GET /api/places/`. Tipo manual pese al
 * esquema regenerado: `components["schemas"]["PaginatedPlaceList"]`
 * marca `count`/`next`/`previous`/`results` como opcionales — el mismo
 * quirk genérico de drf-spectacular con los envoltorios paginados que ya
 * fuerza a mantener `PaginatedPersonRowList`/`PaginatedAuditLogList` a
 * mano en este fichero — mientras que `PageNumberPagination` de DRF los
 * manda siempre los cuatro.
 */
export interface PaginatedPlaceList {
  count: number;
  next: string | null;
  previous: string | null;
  results: PlaceRow[];
}

/**
 * El municipio dentro de la ficha de `GET …/territorio/{org}/places/{ine}/`.
 *
 * Alias del esquema generado desde que el backend renombró
 * `panel.serializers.PlaceRefSerializer` a `PlaceSheetPlaceSerializer`
 * (colisionaba con `users.profile_serializers.PlaceRefSerializer` y
 * drf-spectacular fusionaba los dos en un `PlaceRef` de tres campos):
 * `PlaceSheetPlace` trae ya los ocho campos reales, `comarca_name_eu`
 * incluido (vacío fuera de Euskadi) y coordenadas siempre numéricas.
 */
export type PlaceSheetPlace = components["schemas"]["PlaceSheetPlace"];

/**
 * `GET /api/panel/territorio/{org_id}/places/{ine_code}/?since&until`
 * (spec §3.2): ficha agregada de un municipio del territorio.
 * `organizations_based_here` es un **recuento** de organizaciones con
 * sede ahí, nunca sus nombres (invariante 1). `people`/`attendance`
 * respetan el umbral `PANEL_MIN_GROUP_SIZE` igual que el resto del
 * panel. Tipo manual hasta `npm run gen:types`.
 */
export interface PlaceSheet {
  place: PlaceSheetPlace;
  events: { held: number; upcoming: number };
  people: { value: number | null; suppressed: boolean };
  attendance: { rate: number | null; suppressed: boolean };
  communities: { count: number };
  organizations_based_here: number;
}

// ---------------------------------------------------------------------------
// Admin de plataforma, bloque 1: usuarios y bloqueos (2026-09-26).
// ---------------------------------------------------------------------------

/**
 * Una cuenta tal como la sirve `GET /api/users/users/` (`users/
 * unified_viewset.py::list_users`) y `POST /api/auth/admin-register/`.
 *
 * **Tipo manual, con cuatro mismatches frente a `docs/schema.yaml`**
 * (verificados contra el código y contra el backend sembrado):
 * 1. El listado declara `UserListResponse` y el alta
 *    `RegistrationResponse`; las dos vistas serializan en realidad con
 *    `MeSerializer` (el listado, sobre la paginación estándar de DRF).
 * 2. `verification_level` llega como **entero** 0-3 (el esquema dice
 *    `string`), igual que en `PersonDetail`; `verification_pending_review`
 *    llega como booleano.
 * 3. `profile.photo` y `profile.place` pueden llegar `null` (el esquema
 *    los marca obligatorios).
 * 4. **Ni `is_active` ni `is_staff` salen en ninguna respuesta** —
 *    `MeSerializer` no los lleva—, así que el estado de una cuenta solo
 *    se sabe filtrando (`?is_active=false`), nunca leyéndolo de la fila.
 *    Ver `hooks/usePlatformUsers.ts`.
 * Se limita a lo que pintan el listado y la ficha: nada de teléfono,
 * fecha de nacimiento ni biografía (el admin gestiona cuentas, no
 * personas; spec del admin de plataforma, bloque 1).
 */
export interface PlatformAccount {
  id: number;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  is_verified: boolean;
  verification_level: number;
  created_at: string;
  profile: {
    public_name: string;
    photo: string | null;
    place: components["schemas"]["PlaceRef"] | null;
  };
  org_memberships: OrgMembershipRef[];
}

export interface PaginatedPlatformAccountList {
  count: number;
  next: string | null;
  previous: string | null;
  results: PlatformAccount[];
}

/**
 * `GET /api/users/{id}/` (`UserViewSet.retrieve`): el **perfil público**
 * (`PublicProfileSerializer`), no la cuenta — sin correo ni estado. 404
 * para una cuenta suspendida (`is_blocked`) o borrada. Tipo manual
 * acotado: `verification_level` es entero y `photo`/`place` pueden ser
 * `null` (el esquema `PublicProfile` dice `string` y obligatorios).
 */
export interface PlatformPublicProfile {
  id: number;
  public_name: string;
  photo: string | null;
  place: components["schemas"]["PlaceRef"] | null;
  verification_level: number;
}

/**
 * Cuerpo de `POST /api/auth/admin-register/` (`AdminUserCreateSerializer`).
 * `is_staff`/`is_superuser` existen en el serializer pero el panel no los
 * ofrece a propósito: el acceso a la plataforma se da con un rol de
 * plataforma (`/plataforma/roles`), que queda auditado, no con un flag de
 * Django que no audita nadie.
 */
export interface AdminRegisterRequest {
  email: string;
  username: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  password?: string;
}

/** Cuerpo de `PATCH /api/users/{id}/` que usa el panel (`AdminUserUpdateSerializer`). */
export interface AdminUserUpdateRequest {
  is_active: boolean;
}

/**
 * Un bloqueo visto por la moderación (`safety/serializers.py
 * ::BlockAdminSerializer`): quién a quién por **nombre de usuario** (el
 * serializer no trae alias público) y si es un bloqueo preventivo por
 * teléfono (`phone_blocked`, sin el número). `GET .../blocks/admin/`
 * devuelve un **array plano** de estos, no la `PaginatedBlockAdminList`
 * que declara el esquema.
 */
export type BlockAdmin = components["schemas"]["BlockAdmin"];

/** Cuerpo de `DELETE /api/safety/blocks/{id}/admin/` (`BlockRevokeSerializer`). */
export interface BlockRevokeRequest {
  reason: string;
}

// ---------------------------------------------------------------------------
// Admin de plataforma, bloque 3: el resto del admin antiguo (2026-09-26).
// Tipos manuales acotados a lo que pinta el panel, verificados contra el
// código del backend y el backend sembrado (no solo `docs/schema.yaml`).
// ---------------------------------------------------------------------------

/** Paginación estándar de DRF (`PageNumberPagination`, 20 por página). */
export interface Paginated<Row> {
  count: number;
  next: string | null;
  previous: string | null;
  results: Row[];
}

/** `UserProfileSerializer`: identidad pública mínima (nunca contacto). */
export type PublicUserRef = components["schemas"]["UserProfile"];

/**
 * Ficha de una comunidad para la plataforma (`CommunitySerializer`,
 * `GET /api/communities/{id}/`). Tipo manual acotado: `owner` es el
 * diccionario de `Community.owner_display()` (el generado lo deja como
 * `{[key: string]: unknown}`) e `is_active` —que el listado no trae— es
 * lo que decide «Desactivar»/«Reactivar».
 */
export interface PlatformCommunityDetail {
  id: string;
  name: string;
  description: string;
  visibility: string;
  space: "members" | "families";
  owner: CommunityOwnerRef;
  members_count: number;
  is_active: boolean;
  creator_name?: string | null;
  place: components["schemas"]["PlaceRef"] | null;
  category: { id: string; name: string } | null;
  created_at: string;
}

/** Sitio de una publicación (CONTRATO «Publicar donde quieras»). */
export type PostAudience = "open" | "community" | "activity";

/**
 * De dónde viene una publicación: `null` en abierto (nunca nombra una
 * comunidad ni una entidad), la comunidad o la actividad en los otros dos.
 */
export type PostWhere =
  | { type: "community"; id: string; name: string }
  | { type: "activity"; id: number | string; title: string; starts_at: string | null }
  | null;

/**
 * Publicación de comunidad, abierta o de actividad (`CommunityPostSerializer`, vía
 * `AdminCommunityPostViewSet`). El esquema no declara los filtros
 * `community`/`is_active` del listado.
 */
export interface PlatformCommunityPost {
  id: string;
  /** `null` si la publicación es abierta o de una actividad. */
  community: string | null;
  /** Sitio elegido al publicar; no cambia nunca. Sin él (backend antiguo), `community`. */
  audience?: PostAudience;
  /** De dónde viene (`null` en abierto). Mismo contrato que `PostSerializer.where`. */
  where?: PostWhere;
  /** Id de la actividad (`audience: "activity"`). */
  event?: number | string | null;
  author: { id: string; public_name: string } | null;
  author_name: string;
  content: string;
  image: string | null;
  images: { id: string; image_url?: string | null }[];
  video_url: string | null;
  surface: "forum" | "wall";
  likes_count: number;
  comments_count: number;
  is_active: boolean;
  created_at: string;
}

/**
 * Fila de actividad de `GET /api/events/agenda/` y `GET /api/events/
 * ?community=` (`EventListSerializer`). Acotado a lo que pinta la tabla.
 */
export interface PlatformEventRow {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  audience: "anyone" | "community" | "organization";
  status: "scheduled" | "cancelled" | "completed";
  place: components["schemas"]["PlaceRef"] | null;
  capacity: number | null;
  seats_taken: number;
  organizer: PublicUserRef | null;
  owner: CommunityOwnerRef | null;
  community: { id: string; name: string } | null;
}

/**
 * Reseña (`ReviewSerializer`). El esquema la envuelve dos veces
 * (`ReviewListResponse` dentro de la paginación); el cuerpo real es la
 * paginación estándar de estas filas. Solo trae el id de la actividad,
 * nunca su título.
 */
export interface PlatformReview {
  id: string;
  reviewer: PublicUserRef;
  review_type: "event" | "team";
  event: string | null;
  team: string | null;
  rating: number;
  comment: string;
  created_at: string;
}

/**
 * Sala de chat (`ChatRoomSerializer`, `AdminChatViewSet`). En el listado
 * `last_message` llega siempre `null` (bug del backend: el serializer
 * espera una anotación que esta vista no añade), así que el panel no lo
 * pinta. Los participantes que la cuenta de staff tenga bloqueados (en
 * cualquier sentido) no salen.
 */
export interface PlatformChatRoom {
  id: string;
  chat_type: "individual" | "group";
  name: string | null;
  participants: PublicUserRef[];
  group_source: string | null;
}

/**
 * Mensaje de chat (`MessageSerializer`). `GET .../messages/` es un array
 * plano de estos y `POST` responde 201 con uno — el esquema dice
 * `ChatRoom` en los dos sentidos.
 */
export interface PlatformChatMessage {
  id: string;
  sender: PublicUserRef | null;
  message_type: string;
  content: string;
  image: string | null;
  is_deleted: boolean;
  created_at: string;
}

/** Todos los tipos de notificación (plantillas, listados). */
export type NotificationTypeName = components["schemas"]["NotificationTypeEnum"];
/**
 * Los que plataforma puede mandar a mano (`ADMIN_SENDABLE_TYPES` del
 * backend): anuncio, sistema y advertencia. El resto los emite el sistema.
 */
export type SendableNotificationTypeName = components["schemas"]["AdminSendNotificationTypeEnum"];
export type NotificationPriorityName = NonNullable<components["schemas"]["AdminSendNotificationRequest"]["priority"]>;

/** Cuerpo de `POST /api/notifications/send/` (`AdminSendNotificationSerializer`). */
export interface AdminSendNotificationRequest {
  title: string;
  message: string;
  notification_type: SendableNotificationTypeName;
  priority?: NotificationPriorityName;
  target: "user" | "all";
  user_id?: number;
}

/**
 * Respuesta real de `send`: 201 `{detail, recipients}` a una persona o
 * 202 `{detail}` a todas (el esquema declara `SuccessResponse` sin
 * `recipients`).
 */
export interface AdminSendNotificationResponse {
  detail: string;
  recipients?: number;
}

/** Plantilla de notificación (`NotificationTemplateSerializer`). */
export interface NotificationTemplateRow {
  id: number;
  name: string;
  notification_type: NotificationTypeName;
  title_template: string;
  message_template: string;
  email_subject_template: string;
  email_body_template: string;
  is_active: boolean;
  priority: NotificationPriorityName;
  created_at: string;
  updated_at: string;
}

export type NotificationTemplateInput = Omit<NotificationTemplateRow, "id" | "created_at" | "updated_at">;

/*
 * Búsqueda del tesoro (admin de plataforma, bloque 2, 2026-09-26;
 * `docs/PANEL.md` §16 del backend). Lecturas: alias directos del esquema
 * regenerado. Escrituras: tipos a mano, por los desajustes que se anotan
 * junto a cada uno (verificados contra `treasure_hunt/serializers.py`).
 */
export type TreasureGame = components["schemas"]["Game"];
export type TreasureGameDetail = components["schemas"]["GameDetail"];
export type TreasureGameStatus = components["schemas"]["GameStatusEnum"];
export type TreasureStep = components["schemas"]["GameStep"];
export type TreasureChallengeType = components["schemas"]["ChallengeTypeEnum"];
export type TreasurePrizeTier = components["schemas"]["PrizeTier"];
export type TreasurePrizeTierInput = components["schemas"]["PrizeTierRequest"];
export type TreasureParticipant = components["schemas"]["GameParticipant"];
export type TreasureParticipantStatus = components["schemas"]["GameParticipantStatusEnum"];
/** El esquema lo llama `Ranking` (el serializer es `RankingSerializer`); es una fila por equipo. */
export type TreasureRankingRow = components["schemas"]["Ranking"];
/** `challenge_type` llega como `string` en el esquema; en la práctica solo `photo`/`social` (el backend filtra). */
export type TreasureCompletion = components["schemas"]["StepCompletionAdmin"];
export type TreasureCompletionValidateInput = components["schemas"]["StepValidationRequest"];

/**
 * Alta/edición de un juego (`GameCreateSerializer`). A mano porque:
 * - `image` es un `ImageField` que viaja en multipart: el generado lo tipa
 *   `string`, aquí es un `File` (`hooks/useTreasureHuntMutations.ts
 *   ::buildGamePayload` monta un `FormData` solo cuando lo hay).
 * - `is_paid` solo admite `false` (400 «Los juegos de pago llegarán más
 *   adelante.»): el panel no lo manda nunca, así que no está en el tipo.
 * - `game_mode`: esta versión de la app es solo individual; el formulario
 *   manda siempre `"individual"` (el modelo nace `teams` por defecto).
 */
export interface TreasureGameWriteInput {
  name: string;
  description: string;
  city: string;
  prize_description: string;
  start_time?: string;
  duration_minutes: number;
  game_mode: components["schemas"]["GameModeEnum"];
  max_participants: number | null;
  is_featured: boolean;
  image?: File;
}

/**
 * Alta/edición de una pista (`GameStepCreateSerializer`). Coincide con el
 * generado `GameStepCreateRequest` salvo en que `correct_answer` es
 * **solo de escritura** (no está en `GameStep`, así que el formulario de
 * edición no puede prellenarlo: vacío = «no la cambies»), y en que
 * `latitude`/`longitude` son `DecimalField` (cadena de 6 decimales,
 * `lib/events/coords.ts::formatCoordinateForApi`) al escribir pero números
 * al leer (`GameStep` los sirve como `FloatField`).
 */
export type TreasureStepWriteInput = Partial<components["schemas"]["GameStepCreateRequest"]>;

/**
 * Respuesta de `POST .../completions/{id}/validate/`: el esquema la declara
 * `{type: object}` a secas. Al aprobar trae `{is_valid, points_earned,
 * message, next_step}`; al rechazar, solo `{detail}`. El panel no la usa
 * (refresca la lista), pero se tipa para no mentir con un `unknown`.
 */
export interface TreasureCompletionValidateResponse {
  is_valid?: boolean;
  points_earned?: number;
  message?: string;
  detail?: string;
}

/**
 * Entrenamiento: catálogo y plantillas de Popyplan (Nomencladores de
 * plataforma, `docs/PANEL.md` §17.1-§17.2 del backend). Lectura, alias
 * directos del esquema generado. `name` sale **traducido** al idioma de la
 * petición; el panel edita siempre desde `name_es`/`name_eu`/`name_ca` y
 * escribe `name` (castellano), `name_eu` y `name_ca` — si leyera `name`
 * con la interfaz en euskera y lo guardara, pisaría el castellano.
 *
 * El panel **nunca** tipa ni pide entrenos, rutinas propias ni perfiles
 * deportivos (el entrenamiento es privado): por eso aquí no hay alias de
 * `Workout*` ni de `SportProfile*`.
 */
export type TrainingDiscipline = components["schemas"]["Discipline"];
export type TrainingDisciplineKind = components["schemas"]["KindA97Enum"];
export type TrainingExercise = components["schemas"]["Exercise"];
export type TrainingMetric = components["schemas"]["MetricEnum"];
export type TrainingMuscleGroup = components["schemas"]["MuscleGroupEnum"];
export type TrainingTemplate = components["schemas"]["WorkoutTemplate"];
/**
 * `TemplateItem.metric` sale opcional en el esquema (el serializer lo
 * declara `required=False` para la escritura), pero al leer siempre viene
 * (`training/serializers.py::TemplateItemSerializer`, el modelo tiene
 * `default='weight_reps'`). Se estrecha a obligatorio.
 */
export type TrainingTemplateItem = components["schemas"]["TemplateItem"] & { metric: TrainingMetric };

/**
 * Cuerpo de `POST/PATCH /api/training/disciplines/`. Manual porque el
 * panel manda siempre el formulario completo (en alta y en edición) y así
 * queda un solo tipo, sin los opcionales de `DisciplineRequest`.
 */
export interface TrainingDisciplineWrite {
  code: string;
  name: string;
  name_eu: string;
  name_ca: string;
  kind: TrainingDisciplineKind;
  icon: string;
  order: number;
  is_active: boolean;
}

/** Cuerpo de `POST/PATCH /api/training/exercises/` (se escribe con `discipline_id`). */
export interface TrainingExerciseWrite {
  code: string;
  name: string;
  name_eu: string;
  name_ca: string;
  discipline_id: number;
  muscle_group: TrainingMuscleGroup | "";
  metric: TrainingMetric;
  order: number;
  is_active: boolean;
}

/**
 * Un ejercicio de plantilla al escribir. Manual: con `exercise_id` no se
 * manda `name` (el backend copia el del catálogo,
 * `training/services.py::_escribir_items`); sin él, `name` + `metric`.
 * Decimales como cadena (`"60.5"`), igual que los sirve el backend.
 */
export interface TrainingTemplateItemWrite {
  exercise_id: number | null;
  name?: string;
  metric?: TrainingMetric;
  sets: number;
  reps: number | null;
  weight_kg: string | null;
  seconds: number | null;
  distance_km: string | null;
}

/**
 * Cuerpo de `POST/PATCH /api/training/templates/`. Manual:
 * `PatchedWorkoutTemplateWriteRequest` (generado) marca `system`
 * obligatorio también al editar (quirk de spectacular con un campo con
 * `default`), y en un `PATCH` el backend lo descarta (no se cambia de
 * dueña). `system: true` solo al crear; `discipline_id` al editar solo si
 * cambió (el backend solo acepta disciplinas activas, y reenviar la de una
 * plantilla cuya disciplina ya se desactivó daría 400 sin motivo).
 * `items` **reemplaza** la lista entera.
 */
export interface TrainingTemplateWrite {
  name: string;
  name_eu: string;
  name_ca: string;
  description: string;
  discipline_id?: number;
  duration_minutes: number | null;
  distance_km: string | null;
  order: number;
  is_active: boolean;
  items: TrainingTemplateItemWrite[];
  system?: true;
}

/**
 * Programa de seguimiento (`docs/PANEL.md` §18, datos de salud). Alias
 * directos del esquema generado salvo donde se indica.
 *
 * `EnrollmentRow.referent.id` es el id de la **`OrgMembership`** del
 * referente, no el de su cuenta (igual que `Reference.referent`): los
 * selects de referente usan `OrgMembershipFull.id`.
 */
export type TrackingType = components["schemas"]["TrackingTypeEnum"];
export type EnrollmentRow = components["schemas"]["EnrollmentPanel"];
export type EnrollmentStatus = EnrollmentRow["status"];
/** Opción de referente para el alta (`GET .../program/referents/`, `docs/PANEL.md` §18.3): `id` es el de la `OrgMembership`. */
export type ReferentChoice = components["schemas"]["ReferentChoice"];
export type EnrollmentCreateInput = components["schemas"]["EnrollmentCreateRequest"];
export type EnrollmentUpdateInput = components["schemas"]["PatchedEnrollmentUpdateRequest"];
/**
 * `GET .../program/people/{user_id}/shared/`. Cada sección es `null` si la
 * persona no la consintió. `tracking_type`/`mood`/`urge`/`last_mood` los
 * tipa el esquema como `string` a secas (son `CharField` del serializer de
 * lectura, `program/serializers.py::SharedDataSerializer`), así que se
 * etiquetan con reserva al valor crudo en vez de ensanchar a mano.
 */
export type SharedTracking = components["schemas"]["SharedData"];
export type SharedCheckin = components["schemas"]["SharedCheckin"];
export type ProposeGoalInput = components["schemas"]["ProposeGoalRequest"];
export type ProposedGoal = components["schemas"]["ProposedGoal"];

/**
 * Suscripciones de pago (`/api/memberships/`, `popyplan/docs/SUSCRIPCIONES.md`).
 * Desde 2026-12-08 lo personal es gratis y solo pagan los negocios: dos
 * planes, `business` (20 €/mes) y `business_plus` (50 €/mes, con comunidades).
 * Tipo escrito a mano porque `status` sale como `string` en el esquema.
 */
export type MembershipPlanCode = "business" | "business_plus";
export type MembershipStatus =
  | "none"
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "incomplete"
  | "unpaid";

export interface MembershipPlan {
  code: MembershipPlanCode;
  price_cents: number;
  currency: string;
  interval: string;
  tax_included: boolean;
  includes: string[];
  /** Días de prueba sin tarjeta al crear el negocio (`MEMBERSHIP_TRIAL_DAYS`); 0 = sin prueba. */
  trial_days?: number;
}

/** El negocio del que la persona es titular (`MembershipMe.business`). */
export interface MembershipBusiness {
  id: number;
  slug: string;
  name: string;
  active: boolean;
  plan: "none" | MembershipPlanCode;
}

export interface MembershipMe {
  plan: "none" | MembershipPlanCode;
  status: MembershipStatus;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  exempt: boolean;
  enforced: boolean;
  can_create_events: boolean;
  can_own_community: boolean;
  /** Plan al que se pasará en la próxima renovación (bajada de plan), o `null`. */
  pending_plan?: MembershipPlanCode | null;
  /** `true` si el último cobro de renovación falló. */
  last_charge_failed?: boolean;
  /** `null` si la persona no es titular de ningún negocio. */
  business?: MembershipBusiness | null;
  /**
   * Fin del mes de prueba (`status: 'trialing'`, `MEMBERSHIP_TRIAL_DAYS`
   * del backend), o `null` si no hay prueba en curso. Un backend anterior
   * no manda el campo.
   */
  trial_ends_at?: string | null;
  /** Precio del plan destacado en céntimos, IVA incluido (`EVENT_PROMOTION_PRICE_CENTS`). Un backend anterior no lo manda. */
  promotion_price_cents?: number;
  /** Días que dura un plan destacado (`EVENT_PROMOTION_DAYS`). */
  promotion_days?: number;
}

/** Cuerpo de `POST /checkout/`: formulario que hay que enviar por POST al TPV de Redsys. */
export interface MembershipCheckoutResponse {
  redsys: {
    url: string;
    params: {
      Ds_SignatureVersion: string;
      Ds_MerchantParameters: string;
      Ds_Signature: string;
    };
  };
  order: string;
}

/**
 * Negocios (`popyplan/docs/NEGOCIOS.md`). La ficha de titular sale del
 * esquema; el cuerpo de escritura se escribe a mano porque el esquema marca
 * como obligatorios los campos de un `PATCH` parcial (quirk de spectacular).
 */
export type Business = components["schemas"]["Business"];
export type BusinessCategory = components["schemas"]["BusinessCategoryEnum"];

export interface BusinessWriteFields {
  name?: string;
  /** Solo en el alta: el CIF no se cambia después. */
  cif?: string;
  /** Código INE del municipio. */
  place?: string;
  business_category?: BusinessCategory;
  description?: string;
  address?: string;
  website?: string;
  phone_public?: string;
  contact_email?: string;
  logo?: File | null;
  primary_color?: string;
  secondary_color?: string;
  /** Datos fiscales (`NEGOCIOS.md` §6.7): para la factura que emite la plataforma. */
  legal_name?: string;
  billing_address?: string;
  billing_postal_code?: string;
  billing_city?: string;
  billing_email?: string;
}

export type BusinessReview = components["schemas"]["BusinessReviewEnum"];

/** Un cobro pagado de la suscripción (`GET /api/memberships/charges/`, lista plana). */
export type MembershipCharge = components["schemas"]["MembershipCharge"];

/** Datos fiscales del negocio cobrado (`PlatformCharge.business`). */
export type PlatformChargeBusiness = components["schemas"]["PlatformChargeBusiness"];

/** `GET /api/panel/plataforma/cobros/` (lista plana, solo `superadmin`). */
export type PlatformCharge = components["schemas"]["PlatformCharge"];

/**
 * Fila de `GET /api/panel/plataforma/negocios/`. `titular` sale como objeto
 * libre en el esquema; el backend manda `{id, public_name}` o `null`.
 */
export type PlatformBusiness = Omit<components["schemas"]["PlatformBusiness"], "titular"> & {
  titular: { id: number; public_name: string } | null;
};

/**
 * La lista de negocios es paginada de verdad (`PageNumberPagination`, 50 por
 * página) y el esquema ya la declara así; solo se reajusta `results` para que
 * lleve el `titular` tipado.
 */
export interface PlatformBusinessPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: PlatformBusiness[];
}

/** Traspaso de titularidad pendiente: una invitación con `team_role: 'titular'`. */
export type BusinessTransfer = EntityInvitation;

/**
 * Registro de una cuenta (`POST /api/auth/registration/`, público). La
 * respuesta lleva `key` (token heredado) y `user`; el panel no la usa para
 * entrar: tras verificar el correo la persona inicia sesión como siempre.
 */
export type RegisterRequest = components["schemas"]["CustomRegisterRequest"];

/** `GET /api/panel/negocio/{org_id}/stats/` (`panel/services/negocio.py`). */
export type NegocioStats = components["schemas"]["NegocioStats"];
export type NegocioStatsGroupBy = "day" | "week" | "month";

/** Agenda municipal: fila de la importación (`panel/services/agenda.py`). */
export type AgendaImportPreview = components["schemas"]["ImportPreview"];
export type AgendaImportRow = components["schemas"]["ImportRow"];
export type AgendaImportCommit = components["schemas"]["ImportCommit"];
export type AgendaEventRow = components["schemas"]["EventList"];

/**
 * Calendario iCal de la agenda (`feed/`, `NEGOCIOS.md` §6.9). `last_summary`
 * sale como `unknown` en el esquema: el backend manda un objeto de recuentos
 * (`created`, `updated`, `unchanged`, `invalid`, `skipped_cancelled`, `error`…).
 */
export type AgendaFeed = Omit<components["schemas"]["AgendaFeed"], "last_summary" | "last_status"> & {
  last_status: "" | "ok" | "error";
  last_summary: Record<string, unknown> | null;
};
export type AgendaFeedSync = Omit<components["schemas"]["AgendaFeedSync"], "feed" | "summary"> & {
  summary: Record<string, unknown>;
  feed: AgendaFeed;
};

/** Perfil público del ayuntamiento (`GET`/`PATCH panel/paraguas/{org}/perfil/`, `NEGOCIOS.md` §6.10). */
export type ParaguasProfile = components["schemas"]["PerfilAdministracion"];

/**
 * Cuerpo de escritura del perfil: todo opcional (quirk de spectacular con los
 * `Patched*Request`); `logo` viaja como fichero (multipart).
 */
export interface ParaguasProfileWrite {
  description?: string;
  logo?: File | null;
  primary_color?: string;
  secondary_color?: string;
  website?: string;
  contact_email?: string;
  listed_in_directory?: boolean;
  public_description?: string;
  public_website?: string;
  public_email?: string;
  public_phone?: string;
}

/** Plan destacado de un negocio (`GET panel/negocio/{org}/promotions/`, `NEGOCIOS.md` §6.11). */
export type Promotion = components["schemas"]["Promotion"];
export type PromotionStatus = components["schemas"]["PromotionStatusEnum"];
