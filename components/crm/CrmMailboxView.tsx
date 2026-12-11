"use client";

/**
 * Buzón comercial (`/plataforma/comercial/buzon`, «Buzón» de `docs/CRM.md`):
 * estado de la última lectura de `info@popyplan.com` y los correos que ha
 * dejado, en cola («Sin asignar»), en seguimiento o ignorados. Leer lo ve
 * todo el CRM (un comercial, solo lo de sus entidades); actuar —leer ahora,
 * asignar, ignorar, crear entidades— solo dirección comercial y
 * administración, y a los demás los botones no se les pintan.
 */
import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { useCrmMailbox } from "@/hooks/useCrm";
import {
  MAILBOX_POLL_MS,
  defaultMailboxTab,
  shouldPollMailbox,
  type MailboxDirectionFilter,
  type MailboxTab,
  type MailboxWatch,
} from "@/lib/crm/mailbox";

import { crmLabelClass } from "./common";
import { MailboxMessages } from "./mailbox/MailboxMessages";
import { MailboxStatusCard } from "./mailbox/MailboxStatusCard";
import { useCrmErrorText } from "./work/shared";

export interface CrmMailboxViewProps {
  /** Dirección comercial o superadmin: pueden leer ahora, asignar, ignorar y crear. */
  canAct: boolean;
  /** Pausa entre consultas mientras se lee (solo los tests la acortan). */
  pollMs?: number;
}

export function CrmMailboxView({ canAct, pollMs = MAILBOX_POLL_MS }: CrmMailboxViewProps) {
  const t = useTranslations("crm.mailbox");
  const tp = useTranslations("pages.plataforma.comercialBuzon");
  const errorText = useCrmErrorText();
  const [watch, setWatch] = useState<MailboxWatch | null>(null);
  const [tab, setTab] = useState<MailboxTab | null>(null);
  const [direction, setDirection] = useState<MailboxDirectionFilter>("");
  const mailbox = useCrmMailbox({ watch, pollMs });
  const status = mailbox.data;

  const effectiveTab = tab ?? defaultMailboxTab(canAct, status?.unmatched_count ?? 0);
  // Sin sondeo de estado no se sabe cuál es la pestaña inicial: se espera a él.
  const ready = tab !== null || !canAct || !mailbox.isLoading;
  const tabs: MailboxTab[] = canAct ? ["unmatched", "matched", "ignored"] : ["matched", "ignored"];
  const busy = shouldPollMailbox(status, watch, Date.now());

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold text-text-base">{tp("title")}</h1>

      {mailbox.isLoading ? (
        <p role="status" className="text-sm text-text-secondary">
          {t("loading")}
        </p>
      ) : mailbox.isError || !status ? (
        <ErrorState title={t("loadError")} description={errorText(mailbox.error)} />
      ) : (
        <MailboxStatusCard
          status={status}
          canAct={canAct}
          busy={busy}
          onQueued={(baseline) => setWatch({ baseline, startedAt: Date.now() })}
        />
      )}

      {status?.configured || mailbox.isError ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div role="group" aria-label={t("tabs.label")} className="flex flex-wrap gap-1">
              {tabs.map((key) => (
                <Button
                  key={key}
                  type="button"
                  variant={effectiveTab === key ? "primary" : "secondary"}
                  aria-pressed={effectiveTab === key}
                  onClick={() => setTab(key)}
                >
                  {key === "unmatched" && status && status.unmatched_count > 0
                    ? t("tabs.unmatchedCount", { count: status.unmatched_count })
                    : t(`tabs.${key}`)}
                </Button>
              ))}
            </div>
            <div>
              <label htmlFor="crm-mailbox-direction" className={crmLabelClass}>
                {t("direction.label")}
              </label>
              <select
                id="crm-mailbox-direction"
                value={direction}
                onChange={(event) => setDirection(event.target.value as MailboxDirectionFilter)}
                className="rounded-md border border-border bg-white px-2 py-1.5 text-sm"
              >
                <option value="">{t("direction.all")}</option>
                <option value="in">{t("direction.in")}</option>
                <option value="out">{t("direction.out")}</option>
              </select>
            </div>
          </div>
          <MailboxMessages tab={effectiveTab} direction={direction} canAct={canAct} ready={ready} />
        </>
      ) : null}
    </div>
  );
}
