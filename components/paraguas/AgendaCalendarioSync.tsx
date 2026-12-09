"use client";

import { useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  useAgendaFeed,
  useDeleteAgendaFeed,
  useSaveAgendaFeed,
  useSyncAgendaFeed,
} from "@/hooks/useAgendaFeed";
import type { AgendaFeed } from "@/lib/api/types";
import { localeForUseLocale } from "@/lib/i18n/locale";
import { formatCount } from "@/lib/metrics/format";
import { HTTPS_URL_MAX_LENGTH, isHttpsUrl } from "@/lib/net/httpsUrl";

/** Recuentos del resumen de la última sincronización (mismos que el commit de la importación). */
const SUMMARY_KEYS: Record<string, string> = {
  created: "paraguas.agendaImport.result.created",
  updated: "paraguas.agendaImport.result.updated",
  unchanged: "paraguas.agendaImport.result.unchanged",
  skipped_cancelled: "paraguas.agendaImport.result.skippedCancelled",
  images: "paraguas.agendaImport.result.images",
  invalid: "paraguas.agendaImport.summary.invalid",
  total: "paraguas.agendaImport.result.total",
};

/** Tras este número de fallos seguidos el backend desactiva el calendario y avisa por correo. */
const FAILURES_BEFORE_DEACTIVATION = 3;

function summaryEntries(feed: AgendaFeed): [string, number][] {
  const summary = feed.last_summary;
  if (!summary) return [];
  return Object.entries(summary).filter(
    (entry): entry is [string, number] => typeof entry[1] === "number" && entry[0] in SUMMARY_KEYS,
  );
}

function summaryError(feed: AgendaFeed): string | null {
  const value = feed.last_summary?.error;
  return typeof value === "string" && value !== "" ? value : null;
}

/**
 * «Sincronización del calendario» (Actividades → Importar agenda): la
 * dirección de un calendario iCal que el backend sincroniza cada día con la
 * agenda municipal (`feed/`, `NEGOCIOS.md` §6.9; mismas reglas que la
 * importación, idempotente por `uid`). Se puede guardar la dirección,
 * activar o desactivar, sincronizar ahora y borrar. Un fallo del calendario
 * no es un error de la petición: se lee en «Última sincronización». Tras 3
 * fallos seguidos el calendario se desactiva y se avisa por correo al
 * titular y a los moderadores.
 */
export function AgendaCalendarioSync({ orgId }: { orgId: number | string }) {
  const t = useTranslations("paraguas.feed");
  const tAll = useTranslations();
  const locale = useLocale();
  const feed = useAgendaFeed(orgId);
  const save = useSaveAgendaFeed(orgId);
  const toggle = useSaveAgendaFeed(orgId);
  const sync = useSyncAgendaFeed(orgId);
  const remove = useDeleteAgendaFeed(orgId);
  const [draft, setDraft] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const urlErrorId = useId();
  const switchHintId = useId();

  if (feed.isPending) return <p className="text-[15px] text-text-secondary">{t("loading")}</p>;
  if (feed.isError) {
    return (
      <ErrorState
        title={t("loadError")}
        description={feed.error.detail ?? tAll(feed.error.kind === "sin_acceso" ? "errors.agendaFeed.sinAcceso" : "errors.agendaFeed.desconocido")}
        action={
          <Button variant="secondary" onClick={() => feed.refetch()} className="mt-2">
            {t("retry")}
          </Button>
        }
      />
    );
  }

  const current = feed.data;
  const url = draft ?? current?.url ?? "";
  const urlInvalid = url.trim() !== "" && !isHttpsUrl(url.trim());
  const dirty = url.trim() !== (current?.url ?? "");
  const canSave = url.trim() !== "" && !urlInvalid && dirty && !save.isPending;

  function dateTime(iso: string): string {
    return new Date(iso).toLocaleString(localeForUseLocale(locale), { dateStyle: "medium", timeStyle: "short" });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    save.mutate({ url: url.trim(), active: current?.active ?? true }, { onSuccess: () => setDraft(null) });
  }

  const entries = current ? summaryEntries(current) : [];
  const errorText = current ? summaryError(current) : null;
  const deactivatedByFailures = current && !current.active && current.consecutive_failures >= FAILURES_BEFORE_DEACTIVATION;

  return (
    <Card title={t("title")}>
      <div className="flex flex-col gap-4">
        <p className="text-[15px] text-text-base">{t("intro")}</p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label htmlFor="feed-url" className="mb-1 block text-sm font-medium text-text-form">
              {t("urlLabel")}
            </label>
            <input
              id="feed-url"
              type="url"
              inputMode="url"
              maxLength={HTTPS_URL_MAX_LENGTH}
              value={url}
              onChange={(event) => setDraft(event.target.value)}
              aria-invalid={urlInvalid || undefined}
              aria-describedby={urlInvalid ? urlErrorId : undefined}
              className="w-full rounded-md border border-border px-3 py-1.5 text-[15px] focus-visible:outline-primary-700"
            />
            {urlInvalid ? (
              <p id={urlErrorId} role="alert" className="mt-1 text-xs text-error">
                {tAll("paraguas.agendaImport.urlHttps")}
              </p>
            ) : (
              <p className="mt-1 text-xs text-text-secondary">{t("urlHint")}</p>
            )}
          </div>
          <div>
            <Button type="submit" disabled={!canSave} className="w-full sm:w-auto">
              {save.isPending ? t("saving") : current ? t("saveChanges") : t("saveNew")}
            </Button>
          </div>
          {save.isError ? (
            <p role="alert" className="text-sm text-error">
              {save.error.detail ?? t("saveError")}
            </p>
          ) : null}
        </form>

        {current ? (
          <>
            <div>
              <label className="flex items-center gap-2 text-[15px] font-medium text-text-base">
                <input
                  type="checkbox"
                  role="switch"
                  checked={current.active}
                  disabled={toggle.isPending}
                  aria-describedby={switchHintId}
                  onChange={(event) => toggle.mutate({ url: current.url, active: event.target.checked })}
                />
                {t("activeLabel")}
              </label>
              <p id={switchHintId} className="mt-1 text-xs text-text-secondary">
                {current.active ? t("activeOn") : t("activeOff")}
              </p>
              {toggle.isError ? (
                <p role="alert" className="mt-1 text-xs text-error">
                  {toggle.error.detail ?? t("saveError")}
                </p>
              ) : null}
            </div>

            {deactivatedByFailures ? (
              <p role="alert" className="rounded-md border border-error bg-white p-3 text-[15px] text-text-base">
                {t("deactivated")}
              </p>
            ) : null}

            <section aria-labelledby="feed-last-heading" className="flex flex-col gap-2">
              <h3 id="feed-last-heading" className="text-sm font-semibold text-text-secondary">
                {t("lastHeading")}
              </h3>
              {current.last_run_at ? (
                <div className="flex flex-wrap items-center gap-2 text-[15px] text-text-base">
                  <Badge tone={current.last_status === "ok" ? "success" : "error"}>
                    {current.last_status === "ok" ? t("statusOk") : t("statusError")}
                  </Badge>
                  <span>{t("lastRun", { date: dateTime(current.last_run_at) })}</span>
                </div>
              ) : (
                <p className="text-[15px] text-text-secondary">{t("neverRun")}</p>
              )}
              {errorText ? <p className="text-sm text-error">{errorText}</p> : null}
              {entries.length > 0 ? (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-base">
                  {entries.map(([key, value]) => (
                    <li key={key}>
                      {tAll(SUMMARY_KEYS[key])}: <span className="font-medium">{formatCount(value)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {current.consecutive_failures > 0 && !deactivatedByFailures ? (
                <p className="text-sm text-text-secondary">
                  {t("failures", { count: current.consecutive_failures, max: FAILURES_BEFORE_DEACTIVATION })}
                </p>
              ) : null}
            </section>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="secondary"
                disabled={sync.isPending}
                onClick={() => sync.mutate()}
                className="w-full sm:w-auto"
              >
                {sync.isPending ? t("syncing") : t("syncNow")}
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  remove.reset();
                  setConfirmingDelete(true);
                }}
                className="w-full sm:w-auto"
              >
                {t("delete")}
              </Button>
            </div>
            {sync.isError ? (
              <p role="alert" className="text-sm text-error">
                {sync.error.detail ?? t("syncError")}
              </p>
            ) : null}
            {sync.isSuccess ? (
              <p role="status" className="text-sm text-text-base">
                {sync.data.status === "ok" ? t("syncedOk") : t("syncedError")}
              </p>
            ) : null}
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        title={t("deleteTitle")}
        description={
          <div className="flex flex-col gap-2">
            <p>{t("deleteDescription")}</p>
            {remove.isError ? (
              <p role="alert" className="text-error">
                {remove.error.detail ?? t("deleteError")}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={t("delete")}
        pending={remove.isPending}
        onConfirm={() => {
          if (remove.isPending) return;
          remove.mutate(undefined, { onSuccess: () => { setConfirmingDelete(false); setDraft(null); } });
        }}
        onCancel={() => {
          if (remove.isPending) return;
          remove.reset();
          setConfirmingDelete(false);
        }}
      />
    </Card>
  );
}
