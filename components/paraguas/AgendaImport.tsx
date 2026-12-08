"use client";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/LinkButton";
import {
  downloadAgendaTemplate,
  useAgendaImportCommit,
  useAgendaImportPreview,
  type AgendaError,
} from "@/hooks/useAgenda";
import type { AgendaImportCommit, AgendaImportPreview, AgendaImportRow } from "@/lib/api/types";
import { localeForUseLocale } from "@/lib/i18n/locale";
import { formatCount } from "@/lib/metrics/format";
import { HTTPS_URL_MAX_LENGTH, isHttpsUrl } from "@/lib/net/httpsUrl";

export interface AgendaImportProps {
  orgId: number | string;
  slug: string;
}

const MAX_FILE_MB = 5;
const ACCEPT = ".csv,.xlsx,.ics";
const ALLOWED_EXTENSIONS = ["csv", "xlsx", "ics"] as const;

type Step = 1 | 2 | 3;

const STEP_KEYS: Record<Step, string> = {
  1: "paraguas.agendaImport.step1",
  2: "paraguas.agendaImport.step2",
  3: "paraguas.agendaImport.step3",
};

const SUMMARY_KEYS = {
  total: "paraguas.agendaImport.summary.total",
  valid: "paraguas.agendaImport.summary.valid",
  invalid: "paraguas.agendaImport.summary.invalid",
  willCreate: "paraguas.agendaImport.summary.willCreate",
  willUpdate: "paraguas.agendaImport.summary.willUpdate",
  ignored: "paraguas.agendaImport.summary.ignored",
} as const;

const RESULT_KEYS = {
  created: "paraguas.agendaImport.result.created",
  updated: "paraguas.agendaImport.result.updated",
  unchanged: "paraguas.agendaImport.result.unchanged",
  skippedCancelled: "paraguas.agendaImport.result.skippedCancelled",
  images: "paraguas.agendaImport.result.images",
  total: "paraguas.agendaImport.result.total",
} as const;
type Source = "file" | "url";

const ACTION_KEYS: Record<AgendaImportRow["action"], string> = {
  create: "paraguas.agendaImport.actionCreate",
  update: "paraguas.agendaImport.actionUpdate",
  skip: "paraguas.agendaImport.actionSkip",
};

const ACTION_TONES: Record<AgendaImportRow["action"], BadgeTone> = {
  create: "success",
  update: "info",
  skip: "neutral",
};

const FIELD_KEYS: Record<string, string> = {
  title: "paraguas.agendaImport.fields.title",
  description: "paraguas.agendaImport.fields.description",
  starts_at: "paraguas.agendaImport.fields.starts_at",
  ends_at: "paraguas.agendaImport.fields.ends_at",
  place: "paraguas.agendaImport.fields.place",
  address: "paraguas.agendaImport.fields.address",
  category: "paraguas.agendaImport.fields.category",
  capacity: "paraguas.agendaImport.fields.capacity",
  external_url: "paraguas.agendaImport.fields.external_url",
  informative: "paraguas.agendaImport.fields.informative",
  image: "paraguas.agendaImport.fields.image",
  uid: "paraguas.agendaImport.fields.uid",
};

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/**
 * «Importar agenda» en tres pasos: 1) subir `.csv`/`.xlsx`/`.ics` o dar la URL
 * de un calendario iCal (`preview`: no escribe nada); 2) revisar fila a fila
 * (errores y avisos del backend, tal cual) y decidir si se omiten las filas
 * inválidas; 3) publicar (`commit`) y ver el resumen. El backend decide qué
 * hace cada fila (crear, actualizar o omitir, por el `uid` de cada una): el
 * panel lo enseña, no lo cambia. El token de la vista previa caduca a los 30
 * minutos: si caduca, se vuelve al paso 1.
 */
export function AgendaImport({ orgId, slug }: AgendaImportProps) {
  const t = useTranslations("paraguas.agendaImport");
  const tAll = useTranslations();
  const preview = useAgendaImportPreview(orgId);
  const commit = useAgendaImportCommit(orgId);
  const [step, setStep] = useState<Step>(1);
  const [source, setSource] = useState<Source>("file");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<"type" | "size" | null>(null);
  const [url, setUrl] = useState("");
  const [data, setData] = useState<AgendaImportPreview | null>(null);
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [result, setResult] = useState<AgendaImportCommit | null>(null);
  const [templateError, setTemplateError] = useState(false);

  const urlInvalid = url.trim() !== "" && !isHttpsUrl(url);
  const canPreview = source === "file" ? file !== null && fileError === null : url.trim() !== "" && !urlInvalid;

  function handleFile(files: FileList | null) {
    const picked = files?.[0] ?? null;
    if (!picked) {
      setFile(null);
      setFileError(null);
      return;
    }
    if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(extensionOf(picked.name))) {
      setFile(null);
      setFileError("type");
    } else if (picked.size > MAX_FILE_MB * 1024 * 1024) {
      setFile(null);
      setFileError("size");
    } else {
      setFile(picked);
      setFileError(null);
    }
  }

  function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPreview || preview.isPending) return;
    preview.mutate(source === "file" ? { file } : { icsUrl: url }, {
      onSuccess: (response) => {
        setData(response);
        setSkipInvalid(false);
        commit.reset();
        setStep(2);
      },
    });
  }

  function handlePublish() {
    if (!data || commit.isPending) return;
    commit.mutate(
      { token: data.token, skipInvalid },
      {
        onSuccess: (summary) => {
          setResult(summary);
          setStep(3);
        },
      },
    );
  }

  function restart() {
    setStep(1);
    setData(null);
    setResult(null);
    setFile(null);
    setUrl("");
    setSkipInvalid(false);
    preview.reset();
    commit.reset();
  }

  async function handleTemplate() {
    setTemplateError(false);
    try {
      await downloadAgendaTemplate(orgId);
    } catch {
      setTemplateError(true);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ol aria-label={t("stepsLabel")} className="flex flex-wrap gap-2 text-sm">
        {([1, 2, 3] as const).map((n) => (
          <li
            key={n}
            aria-current={step === n ? "step" : undefined}
            className={`rounded-full border px-3 py-1 ${step === n ? "border-primary-700 bg-primary-100 font-semibold text-text-base" : "border-border text-text-secondary"}`}
          >
            {tAll(STEP_KEYS[n])}
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <Card title={t("uploadTitle")}>
          <form onSubmit={handlePreview} className="flex flex-col gap-3">
            <p className="text-[15px] text-text-base">{t("uploadIntro")}</p>
            <fieldset>
              <legend className="mb-1 text-sm font-medium text-text-form">{t("sourceLegend")}</legend>
              <div className="flex flex-wrap gap-4 text-sm text-text-base">
                <label className="flex items-center gap-1.5">
                  <input type="radio" name="agenda-source" checked={source === "file"} onChange={() => setSource("file")} />
                  {t("sourceFile")}
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="radio" name="agenda-source" checked={source === "url"} onChange={() => setSource("url")} />
                  {t("sourceUrl")}
                </label>
              </div>
            </fieldset>

            {source === "file" ? (
              <div>
                <label htmlFor="agenda-file" className="mb-1 block text-sm font-medium text-text-form">
                  {t("fileLabel")}
                </label>
                <input
                  id="agenda-file"
                  type="file"
                  accept={ACCEPT}
                  onChange={(event) => handleFile(event.target.files)}
                  aria-describedby="agenda-file-hint"
                  className="block max-w-full text-sm"
                />
                <p id="agenda-file-hint" className="mt-1 text-xs text-text-secondary">
                  {t("fileHint", { max: MAX_FILE_MB })}
                </p>
                {fileError ? (
                  <p role="alert" className="mt-1 text-xs text-error">
                    {fileError === "type" ? t("fileBadType") : t("fileTooBig", { max: MAX_FILE_MB })}
                  </p>
                ) : null}
              </div>
            ) : (
              <div>
                <label htmlFor="agenda-url" className="mb-1 block text-sm font-medium text-text-form">
                  {t("urlLabel")}
                </label>
                <input
                  id="agenda-url"
                  type="url"
                  inputMode="url"
                  maxLength={HTTPS_URL_MAX_LENGTH}
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  aria-invalid={urlInvalid || undefined}
                  aria-describedby="agenda-url-hint"
                  className="w-full rounded-md border border-border px-3 py-1.5 text-[15px] focus-visible:outline-primary-700"
                />
                <p id="agenda-url-hint" role={urlInvalid ? "alert" : undefined} className={`mt-1 text-xs ${urlInvalid ? "text-error" : "text-text-secondary"}`}>
                  {urlInvalid ? t("urlHttps") : t("urlHint")}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="submit" disabled={!canPreview || preview.isPending} className="w-full sm:w-auto">
                {preview.isPending ? t("reading") : t("reviewButton")}
              </Button>
              <Button type="button" variant="secondary" onClick={handleTemplate} className="w-full sm:w-auto">
                {t("downloadTemplate")}
              </Button>
            </div>
            {templateError ? (
              <p role="alert" className="text-sm text-error">
                {t("templateError")}
              </p>
            ) : null}
            {preview.isError ? <ErrorText error={preview.error} fallbackKey="previewError" /> : null}
          </form>
        </Card>
      ) : null}

      {step === 2 && data ? (
        <ReviewStep
          data={data}
          skipInvalid={skipInvalid}
          onSkipInvalidChange={setSkipInvalid}
          publishing={commit.isPending}
          error={commit.isError ? commit.error : null}
          onBack={restart}
          onPublish={handlePublish}
        />
      ) : null}

      {step === 3 && result ? <ResultStep result={result} slug={slug} onAgain={restart} /> : null}
    </div>
  );
}

function ErrorText({ error, fallbackKey }: { error: AgendaError; fallbackKey: "previewError" | "publishError" }) {
  const t = useTranslations("paraguas.agendaImport");
  return (
    <p role="alert" className="text-sm text-error">
      {error.detail ?? t(fallbackKey)}
    </p>
  );
}

function rowTitle(row: AgendaImportRow): string {
  const title = row.data.title;
  return typeof title === "string" && title ? title : "—";
}

function rowStart(row: AgendaImportRow, locale: string): string {
  const value = row.data.starts_at;
  if (typeof value !== "string" || !value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(localeForUseLocale(locale), { dateStyle: "short", timeStyle: "short" });
}

interface ReviewStepProps {
  data: AgendaImportPreview;
  skipInvalid: boolean;
  onSkipInvalidChange: (value: boolean) => void;
  publishing: boolean;
  error: AgendaError | null;
  onBack: () => void;
  onPublish: () => void;
}

function ReviewStep({ data, skipInvalid, onSkipInvalidChange, publishing, error, onBack, onPublish }: ReviewStepProps) {
  const t = useTranslations("paraguas.agendaImport");
  const tAll = useTranslations();
  const locale = useLocale();
  const [onlyProblems, setOnlyProblems] = useState(false);
  const hasInvalid = data.invalid > 0;
  const rows = onlyProblems ? data.rows.filter((row) => row.errors.length > 0 || row.warnings.length > 0) : data.rows;
  // Sin filas válidas que publicar (todo inválido, ignorado o ya cancelado), el botón no tiene nada que hacer.
  const nothingToPublish = data.will_create + data.will_update === 0;
  const blocked = (hasInvalid && !skipInvalid) || nothingToPublish;

  return (
    <div className="flex flex-col gap-4">
      <Card title={t("summaryTitle")}>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              ["total", data.total],
              ["valid", data.valid],
              ["invalid", data.invalid],
              ["willCreate", data.will_create],
              ["willUpdate", data.will_update],
              ["ignored", data.ignored],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <dt className="text-xs text-text-secondary">{tAll(SUMMARY_KEYS[key])}</dt>
              <dd className="text-xl font-semibold text-text-base">{formatCount(value)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-text-secondary">{t("reviewNote")}</p>
      </Card>

      <label className="flex items-center gap-2 text-sm text-text-base">
        <input type="checkbox" checked={onlyProblems} onChange={(event) => setOnlyProblems(event.target.checked)} />
        {t("onlyProblems")}
      </label>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t("tableCaption")}</caption>
          <thead>
            <tr className="border-b border-border text-text-secondary">
              <th scope="col" className="px-3 py-1.5 font-semibold">{t("colRow")}</th>
              <th scope="col" className="px-3 py-1.5 font-semibold">{t("colActivity")}</th>
              <th scope="col" className="px-3 py-1.5 font-semibold">{t("colAction")}</th>
              <th scope="col" className="px-3 py-1.5 font-semibold">{t("colNotes")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.row}-${row.uid}`} className={`border-b border-border-light align-top ${row.errors.length > 0 ? "bg-error/5" : ""}`}>
                <td className="px-3 py-1.5 text-text-base">{row.row}</td>
                <td className="px-3 py-1.5 text-text-base">
                  <span className="font-medium">{rowTitle(row)}</span>
                  <div className="text-xs text-text-secondary">{rowStart(row, locale)}</div>
                </td>
                <td className="px-3 py-1.5">
                  {row.errors.length > 0 ? (
                    <Badge tone="error">{t("invalidRow")}</Badge>
                  ) : (
                    <Badge tone={ACTION_TONES[row.action]}>{tAll(ACTION_KEYS[row.action])}</Badge>
                  )}
                </td>
                <td className="px-3 py-1.5 text-text-base">
                  {row.errors.length === 0 && row.warnings.length === 0 ? (
                    "—"
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {row.errors.map((error, index) => (
                        <li key={`e${index}`} className="text-error">
                          <span className="font-medium">{FIELD_KEYS[error.field] ? tAll(FIELD_KEYS[error.field]) : error.field}</span>
                          {": "}
                          {error.message}
                        </li>
                      ))}
                      {row.warnings.map((warning, index) => (
                        <li key={`w${index}`} className="text-text-secondary">
                          <span className="font-medium">{t("warning")}</span>
                          {": "}
                          {warning}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hasInvalid ? (
        <label className="flex items-start gap-2 text-[15px] text-text-base">
          <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={skipInvalid} onChange={(event) => onSkipInvalidChange(event.target.checked)} />
          <span>{t("skipInvalid", { count: data.invalid })}</span>
        </label>
      ) : null}
      {nothingToPublish ? <p role="status" className="text-sm text-text-secondary">{t("nothingToPublish")}</p> : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" onClick={onPublish} disabled={blocked || publishing} className="w-full sm:w-auto">
          {publishing ? t("publishing") : t("publishButton", { count: data.will_create + data.will_update })}
        </Button>
        <Button type="button" variant="secondary" onClick={onBack} disabled={publishing} className="w-full sm:w-auto">
          {t("startOver")}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error.kind === "caducado" ? t("expired") : (error.detail ?? t("publishError"))}
        </p>
      ) : null}
    </div>
  );
}

function ResultStep({ result, slug, onAgain }: { result: AgendaImportCommit; slug: string; onAgain: () => void }) {
  const t = useTranslations("paraguas.agendaImport");
  const tAll = useTranslations();
  return (
    <Card title={t("resultTitle")}>
      <div role="status" className="flex flex-col gap-3">
        <p className="text-[15px] font-semibold text-text-base">{t("resultDone")}</p>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              ["created", result.created],
              ["updated", result.updated],
              ["unchanged", result.unchanged],
              ["skippedCancelled", result.skipped_cancelled],
              ["images", result.images],
              ["total", result.total],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <dt className="text-xs text-text-secondary">{tAll(RESULT_KEYS[key])}</dt>
              <dd className="text-xl font-semibold text-text-base">{formatCount(value)}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-2 sm:flex-row">
          <LinkButton href={`/paraguas/${slug}/actividades`} className="w-full sm:w-auto">
            {t("goToAgenda")}
          </LinkButton>
          <Button type="button" variant="secondary" onClick={onAgain} className="w-full sm:w-auto">
            {t("importAnother")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
