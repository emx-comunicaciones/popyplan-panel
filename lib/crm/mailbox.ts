/**
 * Piezas puras del buzón comercial (`docs/CRM.md` del backend, «Buzón»).
 * Sin `t()`: devuelven claves de catálogo y las traduce el componente.
 */
import type { CrmMailboxCounterKey, CrmMailboxStatus, CrmMailCategory } from "@/lib/api/crmTypes";

export type MailboxTab = "unmatched" | "matched" | "ignored";
export const MAILBOX_TABS: readonly MailboxTab[] = ["unmatched", "matched", "ignored"];
export type MailboxDirectionFilter = "" | "in" | "out";

/** Etiqueta de cada categoría; una desconocida cae a «Otro». */
export const MAIL_CATEGORY_LABELS: Record<CrmMailCategory, string> = {
  reply: "crm.mailbox.category.reply",
  auto_reply: "crm.mailbox.category.auto_reply",
  bounce: "crm.mailbox.category.bounce",
  outgoing: "crm.mailbox.category.outgoing",
  other: "crm.mailbox.category.other",
};

/** Contadores de la última pasada, en el orden en que se cuentan en llano. */
export const MAILBOX_COUNTERS: { key: CrmMailboxCounterKey; label: string }[] = [
  { key: "fetched", label: "crm.mailbox.counters.fetched" },
  { key: "new", label: "crm.mailbox.counters.new" },
  { key: "known", label: "crm.mailbox.counters.known" },
  { key: "matched", label: "crm.mailbox.counters.matched" },
  { key: "unmatched", label: "crm.mailbox.counters.unmatched" },
  { key: "bounces", label: "crm.mailbox.counters.bounces" },
  { key: "auto_replies", label: "crm.mailbox.counters.auto_replies" },
  { key: "ai_summaries", label: "crm.mailbox.counters.ai_summaries" },
  { key: "fallback_summaries", label: "crm.mailbox.counters.fallback_summaries" },
  { key: "tasks", label: "crm.mailbox.counters.tasks" },
];

/** Cuánto se sigue sondeando tras lanzar una lectura a mano antes de rendirse. */
export const MAILBOX_WATCH_MAX_MS = 90_000;
export const MAILBOX_POLL_MS = 3_000;

export interface MailboxWatch {
  /** `last_run_at` al lanzar: la lectura ha acabado cuando cambia y ya no corre. */
  baseline: string | null;
  startedAt: number;
}

/**
 * ¿Hay que volver a preguntar por el estado? Sí mientras corre una pasada y,
 * tras «Leer ahora», hasta que aparezca una pasada nueva (o pasen
 * `MAILBOX_WATCH_MAX_MS`): el aviso de 202 llega antes de que arranque.
 */
export function shouldPollMailbox(
  status: Pick<CrmMailboxStatus, "running" | "last_run_at"> | undefined,
  watch: MailboxWatch | null,
  now: number,
): boolean {
  if (status?.running) return true;
  if (!watch || now - watch.startedAt >= MAILBOX_WATCH_MAX_MS) return false;
  return !status || status.last_run_at === watch.baseline;
}

/** Pestaña inicial: «Sin asignar» si quien puede actuar tiene algo en cola. */
export function defaultMailboxTab(canAct: boolean, unmatchedCount: number): MailboxTab {
  return canAct && unmatchedCount > 0 ? "unmatched" : "matched";
}
