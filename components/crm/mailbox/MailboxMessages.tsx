"use client";

/**
 * Lista de correos del buzón con sus acciones. «Sin asignar» es la cola de
 * trabajo de dirección: asignar a una entidad (con «recordar remitente»),
 * ignorar o, en los enviados, crear la entidad del destinatario. Cada correo
 * emparejado enlaza a la ficha de su entidad.
 */
import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import type { PickerOption } from "@/components/ui/SearchPicker";
import {
  useAssignMailMessage,
  useCreateAccountsFromMail,
  useCrmMailMessages,
  useIgnoreMailMessage,
} from "@/hooks/useCrm";
import type { CrmMailCreateAccountsResult, CrmMailMessage } from "@/lib/api/crmTypes";
import { formatDateTime } from "@/lib/crm/format";
import { MAIL_CATEGORY_LABELS, type MailboxDirectionFilter, type MailboxTab } from "@/lib/crm/mailbox";
import { crmAccountHref } from "@/lib/crm/nav";

import { FormDialog, MutationError } from "../accounts/shared";
import { CrmAccountPicker } from "../common";
import { CRM_PAGE_SIZE, Pager, useCrmErrorText } from "../work/shared";

export interface MailboxMessagesProps {
  tab: MailboxTab;
  direction: MailboxDirectionFilter;
  canAct: boolean;
  /** Falso mientras se decide la pestaña inicial: no se pide nada todavía. */
  ready: boolean;
}

interface CreateResult {
  result: CrmMailCreateAccountsResult;
  subjects: Map<number, string>;
}

function AssignDialog({ message, onClose }: { message: CrmMailMessage; onClose: () => void }) {
  const t = useTranslations("crm.mailbox.assign");
  const assign = useAssignMailMessage();
  const [account, setAccount] = useState<PickerOption | null>(null);
  const [remember, setRemember] = useState(false);
  return (
    <FormDialog
      title={t("title")}
      onClose={onClose}
      pending={assign.isPending}
      error={assign.error}
      canSubmit={account !== null}
      submitLabel={t("submit")}
      onSubmit={() =>
        account && assign.mutate({ id: message.id, account: account.id, remember }, { onSuccess: onClose })
      }
    >
      <p className="text-sm font-medium text-text-base">{message.subject}</p>
      <CrmAccountPicker id="crm-mailbox-assign-account" label={t("account")} value={account} onChange={setAccount} />
      <label className="inline-flex items-center gap-1.5 text-sm">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        {message.direction === "out" ? t("rememberOut") : t("rememberIn")}
      </label>
    </FormDialog>
  );
}

function MessageItem({
  message,
  canAct,
  selected,
  onToggle,
  onAssign,
  onIgnore,
}: {
  message: CrmMailMessage;
  canAct: boolean;
  selected: boolean;
  onToggle: () => void;
  onAssign: () => void;
  onIgnore: () => void;
}) {
  const t = useTranslations("crm.mailbox");
  const root = useTranslations();
  const subject = message.subject || t("message.noSubject");
  const unmatched = message.status === "unmatched";
  const party =
    message.direction === "in"
      ? t("message.from", { name: message.from_email })
      : t("message.to", { name: message.to_emails });
  return (
    <li className="rounded-md border border-border bg-white p-2 text-sm">
      <div className="flex items-start gap-2">
        {canAct && unmatched && message.direction === "out" ? (
          <input
            type="checkbox"
            className="mt-1"
            checked={selected}
            onChange={onToggle}
            aria-label={t("message.select", { subject })}
          />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <time dateTime={message.sent_at} className="text-text-secondary">
              {formatDateTime(message.sent_at)}
            </time>
            <span className="min-w-0 break-all text-text-secondary">{party}</span>
            <Badge tone="info">{root(MAIL_CATEGORY_LABELS[message.category] ?? MAIL_CATEGORY_LABELS.other)}</Badge>
            {message.needs_reply ? <Badge tone="error">{t("message.needsReply")}</Badge> : null}
          </div>
          <p className="break-words font-medium text-text-base">{subject}</p>
          <p className="whitespace-pre-wrap break-words text-text-secondary">{message.summary || t("message.noSummary")}</p>
          {message.account ? (
            <p>
              <Link href={crmAccountHref(message.account)} className="font-medium text-primary-700 underline">
                {message.account_name}
              </Link>
              {message.contact_name ? (
                <span className="text-text-secondary"> · {t("message.contact", { name: message.contact_name })}</span>
              ) : null}
            </p>
          ) : null}
          {canAct && unmatched ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={onAssign} aria-label={t("message.assignFor", { subject })}>
                {t("actions.assign")}
              </Button>
              <Button type="button" variant="secondary" onClick={onIgnore} aria-label={t("message.ignoreFor", { subject })}>
                {t("actions.ignore")}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function MailboxMessages({ tab, direction, canAct, ready }: MailboxMessagesProps) {
  const t = useTranslations("crm.mailbox");
  const errorText = useCrmErrorText();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [assigning, setAssigning] = useState<CrmMailMessage | null>(null);
  const [ignoring, setIgnoring] = useState<CrmMailMessage | null>(null);
  const [confirmingCreate, setConfirmingCreate] = useState(false);
  const [created, setCreated] = useState<CreateResult | null>(null);
  const ignore = useIgnoreMailMessage();
  const createAccounts = useCreateAccountsFromMail();

  // Al cambiar de pestaña o filtro se vuelve a la primera página y se
  // olvida la selección (los correos de otra lista no se arrastran).
  const [listKey, setListKey] = useState(`${tab}|${direction}`);
  if (listKey !== `${tab}|${direction}`) {
    setListKey(`${tab}|${direction}`);
    setPage(1);
    setSelected(new Set());
  }

  const messages = useCrmMailMessages(
    { status: tab, direction, page, page_size: CRM_PAGE_SIZE },
    { enabled: ready },
  );
  const rows = messages.data?.results ?? [];
  const count = messages.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / CRM_PAGE_SIZE));
  const afterChange = () => {
    setPage(1);
    setSelected(new Set());
  };

  function toggle(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {canAct && tab === "unmatched" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={selected.size === 0}
            onClick={() => {
              createAccounts.reset();
              setConfirmingCreate(true);
            }}
          >
            {t("actions.createAccounts", { count: selected.size })}
          </Button>
          {selected.size === 0 ? <span className="text-xs text-text-secondary">{t("actions.selectHint")}</span> : null}
        </div>
      ) : null}

      {created ? (
        <div role="status" className="flex flex-col gap-1 rounded-md border border-border bg-border-light p-2 text-sm">
          <p>{t("result.created", { count: created.result.created.length })}</p>
          <p>{t("result.processed", { count: created.result.processed })}</p>
          {created.result.skipped.length > 0 ? (
            <>
              <p>{t("result.skipped", { count: created.result.skipped.length })}</p>
              <ul className="list-disc pl-5">
                {created.result.skipped.map((item) => (
                  <li key={item.id}>
                    {t("result.skippedItem", {
                      subject: created.subjects.get(item.id) || t("message.noSubject"),
                      reason: item.reason,
                    })}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <div>
            <Button type="button" variant="secondary" onClick={() => setCreated(null)}>
              {t("result.dismiss")}
            </Button>
          </div>
        </div>
      ) : null}

      {messages.isLoading || !ready ? (
        <p role="status" className="text-sm text-text-secondary">
          {t("loading")}
        </p>
      ) : messages.isError ? (
        <ErrorState title={t("list.loadError")} description={errorText(messages.error)} />
      ) : rows.length === 0 ? (
        <EmptyState title={t(`list.empty.${tab}`)} />
      ) : (
        <>
          <ul aria-label={t("list.caption")} className="flex flex-col gap-2">
            {rows.map((message) => (
              <MessageItem
                key={message.id}
                message={message}
                canAct={canAct}
                selected={selected.has(message.id)}
                onToggle={() => toggle(message.id)}
                onAssign={() => setAssigning(message)}
                onIgnore={() => {
                  ignore.reset();
                  setIgnoring(message);
                }}
              />
            ))}
          </ul>
          <Pager
            page={page}
            count={count}
            onPage={setPage}
            labels={{
              previous: t("pagination.previous"),
              next: t("pagination.next"),
              summary: t("pagination.page", { page, pages }),
            }}
          />
        </>
      )}

      {assigning ? (
        <AssignDialog
          key={assigning.id}
          message={assigning}
          onClose={() => {
            setAssigning(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={ignoring !== null}
        title={t("ignore.title")}
        description={
          <>
            {ignoring ? <span className="block font-medium">{ignoring.subject || t("message.noSubject")}</span> : null}
            <span className="block">{t("ignore.description")}</span>
            <MutationError error={ignore.error} />
          </>
        }
        confirmLabel={t("ignore.confirm")}
        pending={ignore.isPending}
        onCancel={() => {
          ignore.reset();
          setIgnoring(null);
        }}
        onConfirm={() => {
          if (ignoring) {
            ignore.mutate(ignoring.id, {
              onSuccess: () => {
                setIgnoring(null);
                afterChange();
              },
            });
          }
        }}
      />

      <ConfirmDialog
        open={confirmingCreate}
        title={t("createAccounts.title")}
        description={
          <>
            <span className="block">{t("createAccounts.description", { count: selected.size })}</span>
            <MutationError error={createAccounts.error} />
          </>
        }
        confirmLabel={t("createAccounts.confirm")}
        pending={createAccounts.isPending}
        onCancel={() => {
          createAccounts.reset();
          setConfirmingCreate(false);
        }}
        onConfirm={() => {
          const ids = Array.from(selected);
          const subjects = new Map(rows.filter((row) => selected.has(row.id)).map((row) => [row.id, row.subject]));
          createAccounts.mutate(ids, {
            onSuccess: (result) => {
              setConfirmingCreate(false);
              setCreated({ result, subjects });
              afterChange();
            },
          });
        }}
      />
    </div>
  );
}
