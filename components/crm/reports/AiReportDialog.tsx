"use client";

/**
 * Vista de un informe con IA: título, periodo, autoría y el Markdown
 * pintado sin HTML crudo (`components/ui/Markdown.tsx`). Acciones:
 * copiar, descargar `.md` e imprimir (solo el informe, no el panel).
 */
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Markdown } from "@/components/ui/Markdown";
import { useCrmAiReport } from "@/hooks/useCrm";
import type { CrmAiReport } from "@/lib/api/crmTypes";
import { formatDate, formatDateTime } from "@/lib/crm/format";
import { triggerDownload } from "@/lib/download/triggerDownload";

import { useCrmErrorText } from "../work/shared";

const PRINT_CLASS = "printing-ai-report";

/** Nombre de fichero seguro a partir del título. */
export function aiReportFilename(report: Pick<CrmAiReport, "id" | "title">): string {
  const slug = report.title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || `informe-ia-${report.id}`}.md`;
}

export function AiReportDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const t = useTranslations("crm.reports.ai");
  const errorText = useCrmErrorText();
  const titleId = useId();
  const query = useCrmAiReport(id);
  const report = query.data;
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  // Si la impresión se cancela o el diálogo se cierra, el <body> queda limpio.
  useEffect(() => () => document.body.classList.remove(PRINT_CLASS), []);

  const title = report?.title || t("untitled");
  const period = report ? t("period", { from: formatDate(report.period_from), to: formatDate(report.period_to) }) : "";

  async function copy() {
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(report?.content ?? "");
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  }

  function download() {
    if (!report) return;
    triggerDownload(new Blob([report.content], { type: "text/markdown;charset=utf-8" }), aiReportFilename(report));
  }

  function print() {
    document.body.classList.add(PRINT_CLASS);
    try {
      window.print();
    } finally {
      document.body.classList.remove(PRINT_CLASS);
    }
  }

  const ready = report?.status === "done";

  return (
    <Dialog open titleId={titleId} title={title} onClose={onClose} widthClassName="max-w-3xl">
      {query.isLoading ? (
        <p role="status" className="text-sm text-text-secondary">
          {t("viewer.loading")}
        </p>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-error">
          {errorText(query.error)}
        </p>
      ) : report ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text-secondary">
            {period}
            {" · "}
            {t("viewer.by", { author: report.created_by_name, date: formatDateTime(report.created_at) })}
          </p>
          {ready ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="secondary" onClick={() => void copy()}>
                  {t("viewer.copy")}
                </Button>
                <Button type="button" variant="secondary" onClick={download}>
                  {t("viewer.download")}
                </Button>
                <Button type="button" variant="secondary" onClick={print}>
                  {t("viewer.print")}
                </Button>
                <span role="status" className="text-sm text-text-secondary">
                  {copied ? t("viewer.copied") : ""}
                </span>
                {copyFailed ? (
                  <span role="alert" className="text-sm text-error">
                    {t("viewer.copyError")}
                  </span>
                ) : null}
              </div>
              <Markdown source={report.content} />
              {createPortal(
                <div id="ai-report-print">
                  <h1 className="text-xl font-semibold">{title}</h1>
                  <p className="mb-3 text-sm">{period}</p>
                  <Markdown source={report.content} />
                </div>,
                document.body,
              )}
            </>
          ) : report.status === "pending" ? (
            <p role="status" className="text-sm text-text-secondary">
              {t("viewer.pending")}
            </p>
          ) : (
            <div role="alert" className="text-sm text-error">
              <p>{t("failed")}</p>
              {report.error ? <p className="mt-1 text-xs text-text-secondary">{report.error}</p> : null}
            </div>
          )}
        </div>
      ) : null}
    </Dialog>
  );
}
