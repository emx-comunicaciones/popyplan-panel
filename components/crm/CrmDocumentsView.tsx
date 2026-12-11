"use client";

/**
 * Documentos (puntos 18-19): repositorio con filtros, vista previa,
 * descarga, versiones (nunca se borran), subida y borrado lógico. Los
 * ficheros viajan siempre por la API con permiso, nunca por su URL.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { ActionMenu } from "@/components/ui/ActionMenu";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import type { PickerOption } from "@/components/ui/SearchPicker";
import { Table } from "@/components/ui/Table";
import { openCrmDocument, useCrmDocuments, useDeleteDocument } from "@/hooks/useCrm";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { CrmDocument, CrmDocumentVersion } from "@/lib/api/crmTypes";
import { formatDate } from "@/lib/crm/format";
import { CRM_DOCUMENT_CATEGORIES, CRM_DOCUMENT_CATEGORY_LABELS, crmLabel } from "@/lib/crm/labels";
import { crmAccountHref, crmOpportunityHref } from "@/lib/crm/nav";

import { CrmAccountPicker, crmInputClass, crmLabelClass } from "./common";
import { NewVersionDialog, UploadDocumentDialog, VersionsDialog } from "./work/DocumentDialogs";
import { CRM_PAGE_SIZE, Pager, useCrmErrorText } from "./work/shared";

export interface CrmDocumentsViewProps {
  isManager: boolean;
  userId: number;
}

const latestOf = (doc: CrmDocument) => doc.latest as unknown as CrmDocumentVersion | null;

/** Botón cuadrado de icono (32px, el mínimo del panel) con nombre accesible y `title`. */
function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-8 items-center justify-center rounded-md border border-border bg-white text-text-form transition-colors hover:bg-border-light"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </button>
  );
}

export function CrmDocumentsView(props: CrmDocumentsViewProps) {
  void props;
  const t = useTranslations();
  const errorText = useCrmErrorText();
  const [category, setCategory] = useState("");
  const [account, setAccount] = useState<PickerOption | null>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [versioning, setVersioning] = useState<CrmDocument | null>(null);
  const [history, setHistory] = useState<CrmDocument | null>(null);
  const [deleting, setDeleting] = useState<CrmDocument | null>(null);
  const [openError, setOpenError] = useState(false);
  const debouncedQ = useDebouncedValue(q, 300).trim();

  const documents = useCrmDocuments({
    category,
    account: account?.id,
    q: debouncedQ,
    page,
    page_size: CRM_PAGE_SIZE,
  });
  const remove = useDeleteDocument();
  const rows = documents.data?.results ?? [];
  const count = documents.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / CRM_PAGE_SIZE));

  async function open(documentId: number, versionId: number, inline: boolean) {
    setOpenError(false);
    try {
      await openCrmDocument(documentId, versionId, inline);
    } catch {
      setOpenError(true);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-text-base">{t("pages.plataforma.comercialDocumentos.title")}</h1>
        <Button type="button" onClick={() => setUploading(true)}>
          {t("crm.documents.uploadButton")}
        </Button>
      </div>

      <div className="grid items-start gap-3 rounded-lg border border-border bg-border-light p-3 sm:grid-cols-[13rem_16rem_minmax(12rem,20rem)]">
        <div>
          <label htmlFor="crm-doc-f-category" className={crmLabelClass}>
            {t("crm.documents.filters.category")}
          </label>
          <select
            id="crm-doc-f-category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className={`${crmInputClass} h-9`}
          >
            <option value="">{t("crm.documents.filters.allCategories")}</option>
            {CRM_DOCUMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(CRM_DOCUMENT_CATEGORY_LABELS[c])}
              </option>
            ))}
          </select>
        </div>
        <CrmAccountPicker
          id="crm-doc-f-account"
          label={t("crm.documents.filters.account")}
          value={account}
          compact
          onChange={(value) => {
            setAccount(value);
            setPage(1);
          }}
        />
        <div>
          <label htmlFor="crm-doc-f-q" className={crmLabelClass}>
            {t("crm.documents.filters.search")}
          </label>
          <input
            id="crm-doc-f-q"
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            className={`${crmInputClass} h-9`}
          />
        </div>
      </div>

      {openError ? (
        <p role="alert" className="text-sm text-error">
          {t("crm.documents.openError")}
        </p>
      ) : null}

      {documents.isLoading ? (
        <p role="status" className="text-sm text-text-secondary">
          {t("crm.common.loading")}
        </p>
      ) : documents.isError ? (
        <ErrorState title={t("crm.documents.loadError")} description={errorText(documents.error)} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("crm.documents.empty")} description={t("crm.documents.emptyHint")} />
      ) : (
        <>
          <Table
            caption={t("crm.documents.caption")}
            getRowKey={(d) => String(d.id)}
            rows={rows}
            columns={[
              {
                key: "name",
                header: t("crm.documents.columns.name"),
                className: "min-w-40",
                render: (d) => {
                  const latest = latestOf(d);
                  return (
                    <span className="font-medium">
                      {d.name}
                      {latest ? (
                        <span className="ml-1.5 whitespace-nowrap rounded bg-border-light px-1.5 py-0.5 text-xs font-normal text-text-secondary">
                          {t("crm.documents.version", { n: latest.version })}
                        </span>
                      ) : null}
                    </span>
                  );
                },
              },
              {
                key: "category",
                header: t("crm.documents.columns.category"),
                className: "whitespace-nowrap",
                render: (d) => crmLabel(CRM_DOCUMENT_CATEGORY_LABELS, d.category, t),
              },
              {
                key: "account",
                header: t("crm.documents.columns.account"),
                render: (d) =>
                  d.account ? (
                    <Link href={crmAccountHref(d.account)} className="text-primary-700 underline">
                      {d.account_name}
                    </Link>
                  ) : (
                    t("crm.common.none")
                  ),
              },
              {
                key: "opportunity",
                header: t("crm.documents.columns.opportunity"),
                render: (d) =>
                  d.opportunity ? (
                    <Link href={crmOpportunityHref(d.opportunity)} className="text-primary-700 underline">
                      {d.opportunity_name}
                    </Link>
                  ) : (
                    t("crm.common.none")
                  ),
              },
              {
                key: "date",
                header: t("crm.documents.columns.date"),
                className: "whitespace-nowrap",
                render: (d) => (
                  <span className="inline-flex items-center gap-1.5">
                    {formatDate(latestOf(d)?.created_at ?? d.created_at)}
                    <span className="rounded-full border border-border px-1.5 py-0.5 text-xs text-text-secondary">
                      {d.received ? t("crm.documents.received") : t("crm.documents.sent")}
                    </span>
                  </span>
                ),
              },
              {
                key: "by",
                header: t("crm.documents.columns.uploadedBy"),
                className: "whitespace-nowrap",
                render: (d) => latestOf(d)?.uploaded_by_name || d.created_by_name || t("crm.common.none"),
              },
              {
                key: "actions",
                header: <span className="sr-only">{t("common.actions")}</span>,
                className: "w-px whitespace-nowrap text-right",
                render: (d) => {
                  const latest = latestOf(d);
                  return (
                    <div className="flex items-center justify-end gap-1">
                      {latest ? (
                        <>
                          <IconButton label={t("crm.documents.view")} onClick={() => open(d.id, latest.id, true)}>
                            <path d="M1.5 8s2.3-4.5 6.5-4.5S14.5 8 14.5 8 12.2 12.5 8 12.5 1.5 8 1.5 8Z" />
                            <circle cx="8" cy="8" r="2" />
                          </IconButton>
                          <IconButton label={t("crm.documents.download")} onClick={() => open(d.id, latest.id, false)}>
                            <path d="M8 2v8m0 0L5 7m3 3 3-3M3 13h10" />
                          </IconButton>
                        </>
                      ) : null}
                      <ActionMenu
                        label={t("crm.documents.more")}
                        items={[
                          { key: "version", label: t("crm.documents.addVersion"), onSelect: () => setVersioning(d) },
                          { key: "history", label: t("crm.documents.history"), onSelect: () => setHistory(d) },
                          {
                            key: "delete",
                            label: t("crm.documents.delete"),
                            destructive: true,
                            onSelect: () => {
                              remove.reset();
                              setDeleting(d);
                            },
                          },
                        ]}
                      />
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
            labels={{
              previous: t("crm.documents.pager.previous"),
              next: t("crm.documents.pager.next"),
              summary: t("crm.documents.pager.summary", { page, pages, count }),
            }}
          />
        </>
      )}

      {uploading ? <UploadDocumentDialog onClose={() => setUploading(false)} /> : null}
      {versioning ? (
        <NewVersionDialog key={versioning.id} document={versioning} onClose={() => setVersioning(null)} />
      ) : null}
      {history ? (
        <VersionsDialog
          document={history}
          onDownload={(versionId) => open(history.id, versionId, false)}
          onClose={() => setHistory(null)}
        />
      ) : null}

      <ConfirmDialog
        open={!!deleting}
        title={t("crm.documents.deleteTitle")}
        description={
          <>
            <p>{t("crm.documents.deleteBody", { name: deleting?.name ?? "" })}</p>
            {remove.isError ? (
              <p role="alert" className="mt-2 text-error">
                {errorText(remove.error)}
              </p>
            ) : null}
          </>
        }
        confirmLabel={t("crm.documents.deleteConfirm")}
        pending={remove.isPending}
        onCancel={() => {
          remove.reset();
          setDeleting(null);
        }}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
        }}
      />
    </div>
  );
}
