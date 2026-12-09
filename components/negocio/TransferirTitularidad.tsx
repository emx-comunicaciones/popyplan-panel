"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useBusinessTransfer, useRequestTransfer, useRevokeTransfer } from "@/hooks/useBusinessTransfer";

const FIELD = "w-full rounded-md border border-border px-3 py-1.5 text-[15px] focus-visible:outline-primary-700";
const LABEL = "mb-1 block text-sm font-medium text-text-form";

const CONSEQUENCE_KEYS = ["roleChange", "subscriptionEnds", "mustSubscribe", "accepts"] as const;

/**
 * Traspaso de la titularidad del negocio (solo la persona titular,
 * `NEGOCIOS.md` §6.4). Explica las consecuencias antes de nada y pide
 * dos confirmaciones explícitas (casilla y diálogo): al aceptar la otra
 * persona, tú pasas a Administrador, tu suscripción se da de baja al final
 * del periodo y la nueva persona titular debe suscribirse. Con un traspaso
 * ya enviado se ve su estado y se puede revocar; nada cambia hasta que la
 * otra persona acepta en la app.
 */
export function TransferirTitularidad() {
  const t = useTranslations("negocio.transfer");
  const transfer = useBusinessTransfer();
  const request = useRequestTransfer();
  const revoke = useRevokeTransfer();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const address = email.trim();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!address || !understood || request.isPending) return;
    request.reset();
    setConfirming(true);
  }

  function confirmTransfer() {
    if (request.isPending) return;
    request.mutate(
      { email: address, displayName: name.trim() },
      {
        onSuccess: () => {
          setConfirming(false);
          setEmail("");
          setName("");
          setUnderstood(false);
        },
      },
    );
  }

  const consequences = (
    <ul className="list-disc space-y-1 pl-5 text-[15px] text-text-base">
      {CONSEQUENCE_KEYS.map((key) => (
        <li key={key}>{t(`consequences.${key}`)}</li>
      ))}
    </ul>
  );

  return (
    <Card title={t("title")}>
      {transfer.isError ? (
        <p role="alert" className="text-sm text-error">
          {transfer.error.detail ?? t("loadError")}
        </p>
      ) : transfer.isPending ? (
        <p className="text-sm text-text-secondary">{t("loading")}</p>
      ) : transfer.data ? (
        <div className="flex flex-col gap-3">
          <div role="status">
            <p className="text-[15px] font-medium text-text-base">
              {t("pendingTitle", { name: transfer.data.display_name || transfer.data.email })}
            </p>
            {transfer.data.display_name && transfer.data.email ? (
              <p className="text-xs text-text-secondary">{transfer.data.email}</p>
            ) : null}
            <p className="mt-1 text-[15px] text-text-base">{t("pendingDescription")}</p>
          </div>
          <div>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                revoke.reset();
                setRevoking(true);
              }}
              className="w-full sm:w-auto"
            >
              {t("revoke")}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <p className="text-[15px] text-text-base">{t("intro")}</p>
          <div>
            <p className="mb-1 text-sm font-medium text-text-form">{t("consequencesTitle")}</p>
            {consequences}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="transfer-email" className={LABEL}>
                {t("email")}
              </label>
              <input id="transfer-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
            </div>
            <div>
              <label htmlFor="transfer-name" className={LABEL}>
                {t("name")}
              </label>
              <input id="transfer-name" type="text" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
            </div>
          </div>
          <label className="flex items-start gap-2 text-[15px] text-text-base">
            <input
              type="checkbox"
              checked={understood}
              onChange={(event) => setUnderstood(event.target.checked)}
              className="mt-1 h-4 w-4 shrink-0"
            />
            <span>{t("understood")}</span>
          </label>
          <div>
            <Button type="submit" disabled={!understood || address === "" || request.isPending} className="w-full sm:w-auto">
              {t("submit")}
            </Button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={confirming}
        title={t("confirmTitle", { email: address })}
        description={
          <div className="flex flex-col gap-2">
            {consequences}
            {request.isError ? (
              <p role="alert" className="text-error">
                {request.error.detail ?? t("requestError")}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={t("confirmButton")}
        pending={request.isPending}
        onConfirm={confirmTransfer}
        onCancel={() => {
          if (request.isPending) return;
          request.reset();
          setConfirming(false);
        }}
      />

      <ConfirmDialog
        open={revoking}
        title={t("revokeTitle")}
        description={
          <div className="flex flex-col gap-2">
            <p>{t("revokeDescription")}</p>
            {revoke.isError ? (
              <p role="alert" className="text-error">
                {revoke.error.detail ?? t("revokeError")}
              </p>
            ) : null}
          </div>
        }
        confirmLabel={t("revoke")}
        pending={revoke.isPending}
        onConfirm={() => {
          if (revoke.isPending) return;
          revoke.mutate(undefined, { onSuccess: () => setRevoking(false) });
        }}
        onCancel={() => {
          if (revoke.isPending) return;
          revoke.reset();
          setRevoking(false);
        }}
      />
    </Card>
  );
}
