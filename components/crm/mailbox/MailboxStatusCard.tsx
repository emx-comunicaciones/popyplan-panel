"use client";

/**
 * Cabecera del buzón: cuándo se leyó por última vez, qué pasó en esa lectura
 * (en lenguaje llano) y «Leer ahora» para quien puede actuar. Sin conectar,
 * un estado vacío sobrio: lo conecta el equipo técnico.
 */
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useMailboxSync } from "@/hooks/useCrm";
import type { CrmMailboxStatus } from "@/lib/api/crmTypes";
import { formatDateTime } from "@/lib/crm/format";
import { MAILBOX_COUNTERS } from "@/lib/crm/mailbox";

import { MutationError } from "../accounts/shared";

export interface MailboxStatusCardProps {
  status: CrmMailboxStatus;
  canAct: boolean;
  /** Se sigue preguntando por el estado (pasada en marcha o recién lanzada). */
  busy: boolean;
  /** Se lanzó una lectura: quien la sondea parte del `last_run_at` de ahora. */
  onQueued: (lastRunAt: string | null) => void;
}

function resultKey(status: CrmMailboxStatus): "ok" | "error" | "running" | null {
  if (status.running) return "running";
  if (status.last_status === "ok") return "ok";
  if (status.last_status === "error") return "error";
  return null;
}

export function MailboxStatusCard({ status, canAct, busy, onQueued }: MailboxStatusCardProps) {
  const t = useTranslations("crm.mailbox");
  const root = useTranslations();
  const sync = useMailboxSync();
  const result = resultKey(status);

  if (!status.configured) {
    return <EmptyState title={t("notConfigured.title")} description={t("notConfigured.description")} />;
  }

  const working = status.running || busy || sync.isPending;
  return (
    <Card>
      <section aria-labelledby="crm-mailbox-status" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5 text-sm">
            <h2 id="crm-mailbox-status" className="text-lg font-semibold text-text-base">
              {t("status.heading")}
            </h2>
            {status.last_run_at ? (
              <p>
                {t("status.last", {
                  date: formatDateTime(status.last_run_at),
                  trigger: status.last_trigger ? t(`status.trigger.${status.last_trigger}`) : "—",
                })}
              </p>
            ) : (
              <p>{t("status.never")}</p>
            )}
            {result ? <p className={result === "error" ? "text-error" : "text-text-secondary"}>{t(`status.result.${result}`)}</p> : null}
            {status.running ? <p role="status">{t("status.running")}</p> : null}
          </div>
          {canAct ? (
            <Button
              type="button"
              disabled={working}
              aria-busy={working}
              onClick={() => {
                sync.reset();
                sync.mutate(undefined, { onSuccess: () => onQueued(status.last_run_at) });
              }}
            >
              {working ? t("syncing") : t("syncNow")}
            </Button>
          ) : null}
        </div>
        {sync.isSuccess ? (
          <p role="status" className="text-sm text-text-secondary">
            {t("syncQueued")}
          </p>
        ) : null}
        <MutationError error={sync.error} />
        {status.last_run_at ? (
          <div>
            <h3 className="mb-1 text-sm font-semibold text-text-base">{t("counters.heading")}</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3 lg:grid-cols-5">
              {MAILBOX_COUNTERS.map(({ key, label }) => (
                <div key={key} className="flex items-baseline justify-between gap-2 border-b border-border-light py-0.5">
                  <dt className="text-text-secondary">{root(label)}</dt>
                  <dd className="font-medium tabular-nums">{status.counters[key] ?? 0}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </section>
    </Card>
  );
}
