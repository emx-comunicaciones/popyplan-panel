"use client";

import { useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Table } from "@/components/ui/Table";
import { useAttachInvoice, useExportCharges, usePlatformCharges, type InvoicedFilter } from "@/hooks/usePlatformCharges";
import type { PlatformCharge } from "@/lib/api/types";
import { formatPlanPrice } from "@/lib/memberships/plans";

const MAX_INVOICE_BYTES = 5 * 1024 * 1024;

const KIND_KEYS: Record<string, string> = {
  initial: "negocio.cobros.kind.initial",
  renewal: "negocio.cobros.kind.renewal",
  upgrade: "negocio.cobros.kind.upgrade",
  promotion: "negocio.cobros.kind.promotion",
};

const PLAN_KEYS: Record<string, string> = {
  business: "cuenta.suscripcion.plans.business.name",
  business_plus: "cuenta.suscripcion.plans.business_plus.name",
};

function isPdf(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function InvoiceDialog({ charge, onClose }: { charge: PlatformCharge; onClose: () => void }) {
  const t = useTranslations("plataforma.cobros");
  const titleId = useId();
  const attach = useAttachInvoice();
  const [number, setNumber] = useState(charge.invoice_number);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<"missing" | "notPdf" | "tooBig" | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (attach.isPending || number.trim() === "") return;
    if (!file) return setFileError("missing");
    if (!isPdf(file)) return setFileError("notPdf");
    if (file.size > MAX_INVOICE_BYTES) return setFileError("tooBig");
    setFileError(null);
    attach.mutate({ id: charge.id, number: number.trim(), file }, { onSuccess: onClose });
  }

  const fileErrorKeys = { missing: "fileMissing", notPdf: "fileNotPdf", tooBig: "fileTooBig" } as const;

  return (
    <Dialog open titleId={titleId} title={t("invoiceDialogTitle", { order: charge.order })} onClose={onClose} pending={attach.isPending} widthClassName="max-w-md">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <p className="text-sm text-text-secondary">{charge.has_invoice ? t("invoiceReplaceNote") : t("invoiceIntro")}</p>
        <div>
          <label htmlFor="cobro-invoice-number" className="mb-1 block text-sm font-medium text-text-form">
            {t("invoiceNumber")}
          </label>
          <input
            id="cobro-invoice-number"
            type="text"
            required
            maxLength={40}
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            className="w-full rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          />
        </div>
        <div>
          <label htmlFor="cobro-invoice-file" className="mb-1 block text-sm font-medium text-text-form">
            {t("invoiceFile")}
          </label>
          <input
            id="cobro-invoice-file"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setFileError(null);
            }}
            className="w-full text-sm"
          />
          {fileError ? (
            <p role="alert" className="mt-1 text-xs text-error">
              {t(fileErrorKeys[fileError])}
            </p>
          ) : null}
        </div>
        {attach.isError ? (
          <p role="alert" className="text-sm text-error">
            {attach.error.detail ?? t("invoiceError")}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={attach.isPending}>
            {t("cancel")}
          </Button>
          <Button type="submit" disabled={attach.isPending || number.trim() === ""}>
            {attach.isPending ? t("invoiceSaving") : t("invoiceSave")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/**
 * «Cobros» de plataforma (solo `superadmin`): cobros pagados con los datos
 * fiscales del negocio y su base, IVA y total, para pasarlos a la gestoría
 * (CSV con el mismo filtro) y adjuntar la factura que Popyplan emite fuera
 * (número + PDF). El sistema no genera facturas.
 */
export function CobrosPlataforma() {
  const t = useTranslations();
  const locale = useLocale();
  const [invoiced, setInvoiced] = useState<InvoicedFilter>("");
  const [attaching, setAttaching] = useState<PlatformCharge | null>(null);
  const charges = usePlatformCharges(invoiced);
  const exportCsv = useExportCharges();
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const money = (cents: number) => formatPlanPrice(cents, "eur", locale);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <label htmlFor="cobros-invoiced" className="mb-1 block text-sm font-medium text-text-form">
            {t("plataforma.cobros.invoicedFilter")}
          </label>
          <select
            id="cobros-invoiced"
            value={invoiced}
            onChange={(event) => setInvoiced(event.target.value as InvoicedFilter)}
            className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          >
            <option value="">{t("plataforma.cobros.invoicedAll")}</option>
            <option value="false">{t("plataforma.cobros.invoicedFalse")}</option>
            <option value="true">{t("plataforma.cobros.invoicedTrue")}</option>
          </select>
        </div>
        <Button type="button" variant="secondary" disabled={exportCsv.isPending} onClick={() => exportCsv.mutate(invoiced)}>
          {exportCsv.isPending ? t("plataforma.cobros.exporting") : t("plataforma.cobros.export")}
        </Button>
      </div>
      {exportCsv.isError ? (
        <p role="alert" className="text-sm text-error">
          {t("plataforma.cobros.exportError")}
        </p>
      ) : null}

      {charges.isError ? (
        <ErrorState title={t("plataforma.cobros.loadError")} description={t("plataforma.cobros.loadErrorDescription")} />
      ) : !charges.data ? (
        <p className="text-sm text-text-secondary">{t("plataforma.cobros.loading")}</p>
      ) : charges.data.length === 0 ? (
        <EmptyState title={t("plataforma.cobros.emptyTitle")} />
      ) : (
        <Table<PlatformCharge>
          caption={t("plataforma.cobros.tableCaption")}
          rows={charges.data}
          getRowKey={(row) => String(row.id)}
          columns={[
            {
              key: "date",
              header: t("plataforma.cobros.dateHeader"),
              render: (row) => (
                <>
                  {row.processed_at ? dateFormat.format(new Date(row.processed_at)) : "—"}
                  <span className="block text-xs text-text-secondary">{row.order}</span>
                </>
              ),
            },
            {
              key: "business",
              header: t("plataforma.cobros.businessHeader"),
              render: (row) =>
                row.business ? (
                  <>
                    <span className="font-medium">{row.business.name}</span>
                    <span className="block text-xs text-text-secondary">{row.business.cif}</span>
                  </>
                ) : (
                  "—"
                ),
            },
            {
              key: "fiscal",
              header: t("plataforma.cobros.fiscalHeader"),
              render: (row) => {
                const b = row.business;
                if (!b || (!b.legal_name && !b.billing_address && !b.billing_email)) {
                  return <span className="text-text-secondary">{t("plataforma.cobros.fiscalMissing")}</span>;
                }
                return (
                  <>
                    <span className="block">{b.legal_name || b.name}</span>
                    <span className="block text-xs text-text-secondary">{b.billing_address}</span>
                    <span className="block text-xs text-text-secondary">{[b.billing_postal_code, b.billing_city].filter(Boolean).join(" ")}</span>
                    <span className="block text-xs text-text-secondary">{b.billing_email}</span>
                  </>
                );
              },
            },
            {
              key: "concept",
              header: t("plataforma.cobros.conceptHeader"),
              render: (row) => (
                <>
                  {row.kind === "promotion"
                    ? row.event
                      ? t("negocio.cobros.promotionFor", { title: row.event.title })
                      : null
                    : PLAN_KEYS[row.plan]
                      ? t(PLAN_KEYS[row.plan])
                      : row.plan}
                  <span className="block text-xs text-text-secondary">
                    {KIND_KEYS[row.kind] ? t(KIND_KEYS[row.kind]) : t("negocio.cobros.kind.other")}
                  </span>
                </>
              ),
            },
            {
              key: "amounts",
              header: t("plataforma.cobros.amountsHeader"),
              render: (row) => (
                <>
                  <span className="block font-medium">{money(row.amount_cents)}</span>
                  <span className="block text-xs text-text-secondary">
                    {t("negocio.cobros.breakdown", { base: money(row.base_cents), vat: money(row.vat_cents), total: money(row.amount_cents) })}
                  </span>
                </>
              ),
            },
            {
              key: "invoice",
              header: t("plataforma.cobros.invoiceHeader"),
              render: (row) =>
                row.has_invoice ? (
                  <>
                    <Badge tone="success">{t("plataforma.cobros.invoicedBadge")}</Badge>
                    <span className="block text-xs text-text-secondary">
                      {row.invoice_number}
                      {row.invoiced_at ? ` · ${dateFormat.format(new Date(row.invoiced_at))}` : ""}
                    </span>
                  </>
                ) : (
                  <Badge tone="neutral">{t("plataforma.cobros.notInvoicedBadge")}</Badge>
                ),
            },
            {
              key: "actions",
              header: <span className="sr-only">{t("common.actions")}</span>,
              render: (row) => (
                <Button
                  type="button"
                  variant="secondary"
                  aria-label={t(row.has_invoice ? "plataforma.cobros.replaceAria" : "plataforma.cobros.attachAria", { order: row.order })}
                  onClick={() => setAttaching(row)}
                >
                  {row.has_invoice ? t("plataforma.cobros.replace") : t("plataforma.cobros.attach")}
                </Button>
              ),
            },
          ]}
        />
      )}

      {attaching ? <InvoiceDialog key={attaching.id} charge={attaching} onClose={() => setAttaching(null)} /> : null}
    </div>
  );
}
