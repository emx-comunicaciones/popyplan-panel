"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { ActividadForm } from "@/components/entidad/ActividadForm";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LinkButton } from "@/components/ui/LinkButton";
import { useAgendaEvents, type AgendaFilters, type AgendaStatus } from "@/hooks/useAgenda";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useCancelEvent, type EventMutationErrorKind } from "@/hooks/useEventMutations";
import type { AgendaEventRow } from "@/lib/api/types";
import { errorKindText } from "@/lib/i18n/errorKindText";
import { localeForUseLocale } from "@/lib/i18n/locale";
import { formatCount } from "@/lib/metrics/format";

export interface AgendaPanelProps {
  orgId: number | string;
  slug: string;
}

const STATUS_KEYS: Record<AgendaStatus, string> = {
  scheduled: "paraguas.agenda.statusScheduled",
  cancelled: "paraguas.agenda.statusCancelled",
  completed: "paraguas.agenda.statusCompleted",
};

const AGENDA_ERROR_KEYS = {
  invalido: "errors.agenda.invalido",
  sin_acceso: "errors.agenda.sinAcceso",
  caducado: "errors.agenda.desconocido",
  filas_invalidas: "errors.agenda.invalido",
  desconocido: "errors.agenda.desconocido",
} as const;

const CANCEL_ERROR_KEYS: Record<EventMutationErrorKind, string> = {
  invalido: "errors.eventMutation.invalido",
  sin_permiso: "errors.eventMutation.sinPermiso",
  no_encontrado: "errors.eventMutation.noEncontrado",
  desconocido: "errors.eventMutation.desconocidoCancelar",
};

function formatDateTime(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(localeForUseLocale(locale), { dateStyle: "short", timeStyle: "short" });
}

/**
 * Agenda municipal (solo administraciones con `publicar_actividades`):
 * lista paginada con filtros (estado, texto, fechas), crear, editar y
 * cancelar, y la entrada a «Importar agenda». Las actividades nacen selladas
 * por el ayuntamiento y abiertas a cualquiera; informativas o con
 * inscripción y aforo. Cancelar avisa a quien estuviera inscrito.
 */
export function AgendaPanel({ orgId, slug }: AgendaPanelProps) {
  const t = useTranslations("paraguas.agenda");
  const tAll = useTranslations();
  const locale = useLocale();
  const [status, setStatus] = useState<AgendaStatus | "">("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebouncedValue(q);
  const filters: AgendaFilters = { status, q: debouncedQ, from, to, page };
  const events = useAgendaEvents(orgId, filters);
  const cancelEvent = useCancelEvent(orgId, "agenda");

  const [creating, setCreating] = useState(false);
  const [createPending, setCreatePending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPending, setEditPending] = useState(false);
  const [cancelling, setCancelling] = useState<AgendaEventRow | null>(null);

  function resetPage<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setPage(1);
    };
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" onClick={() => setCreating(true)} className="w-full sm:w-auto">
          {t("newActivity")}
        </Button>
        <LinkButton href={`/paraguas/${slug}/actividades/importar`} variant="secondary" className="w-full sm:w-auto">
          {t("import")}
        </LinkButton>
        <LinkButton href={`/paraguas/${slug}/actividades/cifras`} variant="secondary" className="w-full sm:w-auto">
          {t("stats")}
        </LinkButton>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="agenda-q" className="mb-1 block text-sm font-medium text-text-form">
            {t("searchLabel")}
          </label>
          <input
            id="agenda-q"
            type="search"
            value={q}
            onChange={(event) => resetPage(setQ)(event.target.value)}
            className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          />
        </div>
        <div>
          <label htmlFor="agenda-status" className="mb-1 block text-sm font-medium text-text-form">
            {t("statusLabel")}
          </label>
          <select
            id="agenda-status"
            value={status}
            onChange={(event) => resetPage(setStatus)(event.target.value as AgendaStatus | "")}
            className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          >
            <option value="">{t("statusAll")}</option>
            <option value="scheduled">{tAll(STATUS_KEYS.scheduled)}</option>
            <option value="cancelled">{tAll(STATUS_KEYS.cancelled)}</option>
            <option value="completed">{tAll(STATUS_KEYS.completed)}</option>
          </select>
        </div>
        <div>
          <label htmlFor="agenda-from" className="mb-1 block text-sm font-medium text-text-form">
            {t("fromLabel")}
          </label>
          <input
            id="agenda-from"
            type="date"
            value={from}
            onChange={(event) => resetPage(setFrom)(event.target.value)}
            className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          />
        </div>
        <div>
          <label htmlFor="agenda-to" className="mb-1 block text-sm font-medium text-text-form">
            {t("toLabel")}
          </label>
          <input
            id="agenda-to"
            type="date"
            value={to}
            onChange={(event) => resetPage(setTo)(event.target.value)}
            className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          />
        </div>
      </div>

      {events.isError ? (
        <ErrorState
          title={t("loadError")}
          description={
            events.error.detail ?? errorKindText(events.error, AGENDA_ERROR_KEYS, tAll, "errors.agenda.desconocido")
          }
        />
      ) : !events.data ? (
        <p className="text-sm text-text-secondary">{t("loading")}</p>
      ) : events.data.results.length === 0 ? (
        <EmptyState title={t("empty")} description={t("emptyDescription")} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t("tableCaption")}</caption>
              <thead>
                <tr className="border-b border-border text-text-secondary">
                  <th scope="col" className="px-3 py-1.5 font-semibold">{t("colActivity")}</th>
                  <th scope="col" className="px-3 py-1.5 font-semibold">{t("colPlace")}</th>
                  <th scope="col" className="px-3 py-1.5 font-semibold">{t("colType")}</th>
                  <th scope="col" className="px-3 py-1.5 font-semibold">{t("colStatus")}</th>
                  <th scope="col" className="px-3 py-1.5 font-semibold">{t("colActions")}</th>
                </tr>
              </thead>
              <tbody>
                {events.data.results.map((event) => {
                  const info = event.registration_mode === "info";
                  const statusKey = STATUS_KEYS[event.status as AgendaStatus];
                  return (
                    <tr key={event.id} className="border-b border-border-light align-top">
                      <td className="px-3 py-1.5 text-text-base">
                        <span className="font-medium">{event.title}</span>
                        <div className="text-xs text-text-secondary">{formatDateTime(event.starts_at, locale)}</div>
                      </td>
                      <td className="px-3 py-1.5 text-text-base">{event.place?.name ?? "—"}</td>
                      <td className="px-3 py-1.5 text-text-base">
                        {info ? (
                          <Badge tone="info">{t("typeInfo")}</Badge>
                        ) : (
                          <span>
                            {t("typeSignup", {
                              taken: formatCount(event.seats_taken),
                              capacity: event.capacity === null ? "—" : formatCount(event.capacity),
                            })}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-text-base">
                        <Badge tone={event.status === "cancelled" ? "error" : "neutral"}>
                          {statusKey ? tAll(statusKey) : event.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-1.5 text-text-base">
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="secondary" onClick={() => setEditingId(event.id)}>
                            {t("edit")}
                          </Button>
                          {event.status === "scheduled" ? (
                            <Button
                              type="button"
                              variant="danger"
                              onClick={() => {
                                cancelEvent.reset();
                                setCancelling(event);
                              }}
                            >
                              {t("cancelActivity")}
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-2 text-sm text-text-secondary">
            <span>{t("total", { count: events.data.count })}</span>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t("previous")}
              </Button>
              <Button type="button" variant="secondary" disabled={!events.data.next} onClick={() => setPage(page + 1)}>
                {t("next")}
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog
        open={creating}
        titleId="agenda-nueva-title"
        title={t("newActivity")}
        pending={createPending}
        onClose={() => setCreating(false)}
      >
        <ActividadForm
          orgId={orgId}
          scope="agenda"
          editing="new"
          onDone={() => setCreating(false)}
          onPendingChange={setCreatePending}
        />
      </Dialog>

      <Dialog
        open={editingId !== null}
        titleId="agenda-editar-title"
        title={t("editActivity")}
        pending={editPending}
        onClose={() => setEditingId(null)}
      >
        {editingId !== null ? (
          <ActividadForm
            orgId={orgId}
            scope="agenda"
            editing={editingId}
            onDone={() => setEditingId(null)}
            onPendingChange={setEditPending}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={cancelling !== null}
        title={t("cancelConfirmTitle")}
        description={
          <div className="flex flex-col gap-2">
            <p>{cancelling ? t("cancelConfirmDescription", { title: cancelling.title }) : ""}</p>
            {cancelEvent.isError ? (
              <p role="alert" className="text-error">
                {errorKindText(cancelEvent.error, CANCEL_ERROR_KEYS, tAll, "errors.eventMutation.desconocidoCancelar")}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={t("cancelActivity")}
        pending={cancelEvent.isPending}
        onConfirm={() => {
          if (!cancelling || cancelEvent.isPending) return;
          cancelEvent.mutate(cancelling.id, { onSuccess: () => setCancelling(null) });
        }}
        onCancel={() => {
          if (cancelEvent.isPending) return;
          cancelEvent.reset();
          setCancelling(null);
        }}
      />
    </div>
  );
}
