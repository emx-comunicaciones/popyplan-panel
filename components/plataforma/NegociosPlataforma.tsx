"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { CATEGORY_KEYS } from "@/components/negocio/BusinessForm";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Table } from "@/components/ui/Table";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePlatformBusinesses, useReviewBusiness } from "@/hooks/usePlatformBusinesses";
import type { BusinessReview, PlatformBusiness } from "@/lib/api/types";

const REASON_MAX = 500;

const REVIEW_LABEL_KEYS: Record<BusinessReview, string> = {
  pending: "plataforma.negocios.review.pending",
  approved: "plataforma.negocios.review.approved",
  suspended: "plataforma.negocios.review.suspended",
};

const REVIEW_TONES: Record<BusinessReview, BadgeTone> = {
  pending: "info",
  approved: "success",
  suspended: "error",
};

const PLAN_LABEL_KEYS: Record<string, string> = {
  business: "cuenta.suscripcion.plans.business.name",
  business_plus: "cuenta.suscripcion.plans.business_plus.name",
};

type Pending = { business: PlatformBusiness; action: "approve" | "suspend" } | null;

/**
 * «Negocios» de plataforma (`superadmin`, `moderator`, `verifier`): la
 * revisión es a posteriori —un negocio nuevo ya funciona en `pending`—, así
 * que aquí se aprueba o se suspende. Suspender **exige un motivo** (va al
 * correo de la persona titular y a la auditoría) y quita la ficha pública,
 * la marca y la publicación. El mensaje del backend, si rechaza, sale
 * literal dentro del diálogo.
 */
export function NegociosPlataforma() {
  const t = useTranslations();
  const locale = useLocale();
  const [review, setReview] = useState<"" | BusinessReview>("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<Pending>(null);
  const [reason, setReason] = useState("");
  const [reasonMissing, setReasonMissing] = useState(false);
  const debouncedSearch = useDebouncedValue(search);
  const businesses = usePlatformBusinesses({
    review: review || undefined,
    search: debouncedSearch || undefined,
    page,
  });
  const mutation = useReviewBusiness();

  // La búsqueda vuelve a la página 1 cuando se aplica (con retardo), no con cada tecla.
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  function close() {
    if (mutation.isPending) return;
    mutation.reset();
    setPending(null);
    setReason("");
    setReasonMissing(false);
  }

  function confirm() {
    if (!pending || mutation.isPending) return;
    if (pending.action === "suspend") {
      if (reason.trim() === "") {
        setReasonMissing(true);
        return;
      }
      mutation.mutate({ id: pending.business.id, status: "suspended", reason: reason.trim() }, { onSuccess: close });
    } else {
      mutation.mutate({ id: pending.business.id, status: "approved" }, { onSuccess: close });
    }
  }

  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="negocios-review" className="mb-1 block text-sm font-medium text-text-form">
            {t("plataforma.negocios.reviewFilter")}
          </label>
          <select
            id="negocios-review"
            value={review}
            onChange={(event) => {
              setReview(event.target.value as typeof review);
              setPage(1);
            }}
            className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          >
            <option value="">{t("plataforma.negocios.reviewAll")}</option>
            <option value="pending">{t(REVIEW_LABEL_KEYS.pending)}</option>
            <option value="approved">{t(REVIEW_LABEL_KEYS.approved)}</option>
            <option value="suspended">{t(REVIEW_LABEL_KEYS.suspended)}</option>
          </select>
        </div>
        <div>
          <label htmlFor="negocios-search" className="mb-1 block text-sm font-medium text-text-form">
            {t("plataforma.negocios.searchLabel")}
          </label>
          <input
            id="negocios-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          />
        </div>
      </div>

      {businesses.isError ? (
        <ErrorState title={t("plataforma.negocios.loadError")} description={t("plataforma.negocios.loadErrorDescription")} />
      ) : !businesses.data ? (
        <p className="text-sm text-text-secondary">{t("plataforma.negocios.loading")}</p>
      ) : businesses.data.results.length === 0 ? (
        <EmptyState title={t("plataforma.negocios.emptyTitle")} />
      ) : (
        <>
          <Table<PlatformBusiness>
            caption={t("plataforma.negocios.tableCaption")}
            rows={businesses.data.results}
            getRowKey={(row) => String(row.id)}
            columns={[
              {
                key: "name",
                header: t("plataforma.negocios.nameHeader"),
                render: (row) => (
                  <>
                    <span className="font-medium">{row.name}</span>
                    <span className="block text-xs text-text-secondary">{row.slug}</span>
                  </>
                ),
              },
              { key: "cif", header: t("plataforma.negocios.cifHeader"), render: (row) => row.cif },
              {
                key: "category",
                header: t("plataforma.negocios.categoryHeader"),
                render: (row) => (CATEGORY_KEYS[row.business_category] ? t(CATEGORY_KEYS[row.business_category]) : "—"),
              },
              { key: "place", header: t("plataforma.negocios.placeHeader"), render: (row) => row.place ?? "—" },
              { key: "titular", header: t("plataforma.negocios.titularHeader"), render: (row) => row.titular?.public_name ?? "—" },
              {
                key: "review",
                header: t("plataforma.negocios.reviewHeader"),
                render: (row) => <Badge tone={REVIEW_TONES[row.business_review]}>{t(REVIEW_LABEL_KEYS[row.business_review])}</Badge>,
              },
              {
                key: "plan",
                header: t("plataforma.negocios.planHeader"),
                render: (row) =>
                  row.active
                    ? t("plataforma.negocios.planActive", { plan: PLAN_LABEL_KEYS[row.plan] ? t(PLAN_LABEL_KEYS[row.plan]) : t("plataforma.negocios.planNone") })
                    : t("plataforma.negocios.inactive"),
              },
              { key: "created", header: t("plataforma.negocios.createdHeader"), render: (row) => dateFormat.format(new Date(row.created_at)) },
              {
                key: "actions",
                header: <span className="sr-only">{t("common.actions")}</span>,
                render: (row) => (
                  <div className="flex gap-2">
                    {row.business_review === "approved" ? null : (
                      <Button
                        type="button"
                        variant="secondary"
                        aria-label={t("plataforma.negocios.approveAria", { name: row.name })}
                        onClick={() => {
                          mutation.reset();
                          setPending({ business: row, action: "approve" });
                        }}
                      >
                        {t("plataforma.negocios.approve")}
                      </Button>
                    )}
                    {row.business_review === "suspended" ? null : (
                      <Button
                        type="button"
                        variant="danger"
                        aria-label={t("plataforma.negocios.suspendAria", { name: row.name })}
                        onClick={() => {
                          mutation.reset();
                          setReason("");
                          setReasonMissing(false);
                          setPending({ business: row, action: "suspend" });
                        }}
                      >
                        {t("plataforma.negocios.suspend")}
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
          <div className="flex items-center justify-between">
            <Button type="button" variant="secondary" disabled={!businesses.data.previous} onClick={() => setPage((prev) => Math.max(1, prev - 1))}>
              {t("plataforma.negocios.previous")}
            </Button>
            <span className="text-sm text-text-secondary">{t("plataforma.negocios.count", { count: businesses.data.count })}</span>
            <Button type="button" variant="secondary" disabled={!businesses.data.next} onClick={() => setPage((prev) => prev + 1)}>
              {t("plataforma.negocios.next")}
            </Button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={
          pending
            ? t(pending.action === "approve" ? "plataforma.negocios.approveTitle" : "plataforma.negocios.suspendTitle", {
                name: pending.business.name,
              })
            : ""
        }
        description={
          <div className="flex flex-col gap-2">
            <p>
              {pending?.action === "suspend" ? t("plataforma.negocios.suspendDescription") : t("plataforma.negocios.approveDescription")}
            </p>
            {pending?.action === "suspend" ? (
              <>
                <label htmlFor="negocios-reason" className="block text-sm font-medium text-text-form">
                  {t("plataforma.negocios.reasonLabel")}
                </label>
                <textarea
                  id="negocios-reason"
                  value={reason}
                  maxLength={REASON_MAX}
                  rows={3}
                  required
                  onChange={(event) => {
                    setReason(event.target.value);
                    setReasonMissing(false);
                  }}
                  className="w-full rounded-md border border-border px-3 py-1.5 text-sm text-text-base focus-visible:outline-primary-700"
                />
                {reasonMissing ? (
                  <p role="alert" className="text-error">
                    {t("plataforma.negocios.reasonRequired")}
                  </p>
                ) : null}
              </>
            ) : null}
            {mutation.isError ? (
              <p role="alert" className="text-error">
                {mutation.error.detail ?? t("plataforma.negocios.reviewError")}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={pending?.action === "suspend" ? t("plataforma.negocios.suspend") : t("plataforma.negocios.approve")}
        pending={mutation.isPending}
        onConfirm={confirm}
        onCancel={close}
      />
    </div>
  );
}
