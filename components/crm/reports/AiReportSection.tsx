"use client";

/**
 * «Informe con IA» de Informes: solo `superadmin`.
 * El botón encola el informe (`POST reports/ai/`), se sondea cada 3 s
 * hasta que termina (tope de 3 min) y se abre. Debajo, los informes
 * anteriores con abrir y borrar.
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Table } from "@/components/ui/Table";
import {
  AI_REPORT_POLL_MS,
  useCreateAiReport,
  useCrmAiReport,
  useCrmAiReports,
  useDeleteAiReport,
  type QueryParams,
} from "@/hooks/useCrm";
import type { CrmAiReportRow, CrmAiReportStatus } from "@/lib/api/crmTypes";
import { formatDate, formatDateTime } from "@/lib/crm/format";

import { Pager, useCrmErrorText } from "../work/shared";
import { AiReportDialog } from "./AiReportDialog";

/** Tiempo máximo esperando a que termine un informe antes de avisar. */
export const AI_REPORT_TIMEOUT_MS = 3 * 60 * 1000;
const LIST_PAGE_SIZE = 5;

const STATUS_TONE: Record<CrmAiReportStatus, BadgeTone> = { pending: "info", done: "success", error: "error" };

export interface AiReportSectionProps {
  /** Mismos parámetros de periodo y filtros que `GET reports/`. */
  params: QueryParams;
  pollMs?: number;
  timeoutMs?: number;
}

export function AiReportSection({
  params,
  pollMs = AI_REPORT_POLL_MS,
  timeoutMs = AI_REPORT_TIMEOUT_MS,
}: AiReportSectionProps) {
  const t = useTranslations("crm.reports.ai");
  const errorText = useCrmErrorText();
  const create = useCreateAiReport();
  const remove = useDeleteAiReport();
  const [generatingId, setGeneratingId] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<CrmAiReportRow | null>(null);
  const [page, setPage] = useState(1);

  const polled = useCrmAiReport(generatingId, { poll: !timedOut, pollMs });
  const status = polled.data?.status;
  const list = useCrmAiReports({ page, page_size: LIST_PAGE_SIZE });
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / LIST_PAGE_SIZE));

  useEffect(() => {
    if (generatingId === null) return;
    if (status === "done") {
      setOpenId(generatingId);
      setGeneratingId(null);
    } else if (status === "error" || polled.isError) {
      setFailed(true);
      setGeneratingId(null);
    }
  }, [generatingId, status, polled.isError]);

  useEffect(() => {
    if (generatingId === null) return;
    const timer = setTimeout(() => setTimedOut(true), timeoutMs);
    return () => clearTimeout(timer);
  }, [generatingId, timeoutMs]);

  function start() {
    setFailed(false);
    setTimedOut(false);
    create.mutate(params, { onSuccess: (result) => setGeneratingId(result.id) });
  }

  // El backend da 403 a quien no es superadmin: no se pinta un bloque roto.
  if (list.error?.kind === "sin_acceso" || create.error?.kind === "sin_acceso") return null;

  const generating = create.isPending || (generatingId !== null && !timedOut);

  return (
    <section aria-labelledby="crm-reports-ai" className="flex flex-col gap-2">
      <h2 id="crm-reports-ai" className="text-lg font-semibold text-text-base">
        {t("heading")}
      </h2>
      <p className="text-sm text-text-secondary">{t("note")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={generating} onClick={start}>
          {t("create")}
        </Button>
        <p role="status" className="text-sm text-text-secondary">
          {generating ? t("generating") : timedOut && generatingId !== null ? t("timeout") : ""}
        </p>
      </div>
      {create.isError ? (
        <p role="alert" className="text-sm text-error">
          {errorText(create.error)}
        </p>
      ) : null}
      {failed ? (
        <p role="alert" className="text-sm text-error">
          {t("failed")}
        </p>
      ) : null}

      <h3 className="mt-2 text-sm font-semibold text-text-base">{t("previous")}</h3>
      {list.isError ? (
        <p role="alert" className="text-sm text-error">
          {t("listError")}
        </p>
      ) : list.isLoading ? (
        <p className="text-sm text-text-secondary">{t("loading")}</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-text-secondary">{t("empty")}</p>
      ) : (
        <>
          <Table
            caption={t("caption")}
            getRowKey={(row) => String(row.id)}
            rows={rows}
            columns={[
              {
                key: "date",
                header: t("columns.date"),
                className: "whitespace-nowrap",
                render: (row) => formatDateTime(row.created_at),
              },
              {
                key: "period",
                header: t("columns.period"),
                className: "whitespace-nowrap",
                render: (row) => t("period", { from: formatDate(row.period_from), to: formatDate(row.period_to) }),
              },
              {
                key: "author",
                header: t("columns.author"),
                className: "whitespace-nowrap",
                render: (row) => row.created_by_name,
              },
              {
                key: "status",
                header: t("columns.status"),
                render: (row) => <Badge tone={STATUS_TONE[row.status]}>{t(`status.${row.status}`)}</Badge>,
              },
              {
                key: "actions",
                header: <span className="sr-only">{t("columns.actions")}</span>,
                className: "w-px whitespace-nowrap text-right",
                render: (row) => {
                  const name = row.title || t("untitled");
                  return (
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={row.status === "pending"}
                        aria-label={t("openNamed", { name })}
                        onClick={() => setOpenId(row.id)}
                      >
                        {t("open")}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        aria-label={t("deleteNamed", { name })}
                        onClick={() => {
                          remove.reset();
                          setDeleting(row);
                        }}
                      >
                        {t("delete")}
                      </Button>
                    </div>
                  );
                },
              },
            ]}
          />
          <Pager
            page={page}
            count={count}
            onPage={setPage}
            pageSize={LIST_PAGE_SIZE}
            labels={{
              previous: t("pager.previous"),
              next: t("pager.next"),
              summary: t("pager.summary", { page, pages, count }),
            }}
          />
        </>
      )}

      {openId !== null ? <AiReportDialog key={openId} id={openId} onClose={() => setOpenId(null)} /> : null}

      <ConfirmDialog
        open={!!deleting}
        title={t("deleteTitle")}
        description={
          <>
            <p>{t("deleteBody", { name: deleting?.title || t("untitled") })}</p>
            {remove.isError ? (
              <p role="alert" className="mt-2 text-error">
                {errorText(remove.error)}
              </p>
            ) : null}
          </>
        }
        confirmLabel={t("deleteConfirm")}
        pending={remove.isPending}
        onCancel={() => {
          remove.reset();
          setDeleting(null);
        }}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
        }}
      />
    </section>
  );
}
