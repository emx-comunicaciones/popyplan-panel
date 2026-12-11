"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PeriodSelector } from "@/components/metrics/PeriodSelector";
import { StatCard } from "@/components/metrics/StatCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { downloadNegocioStats, useNegocioStats, type NegocioStatsError, type StatsScope } from "@/hooks/useNegocioStats";
import type { NegocioStats, NegocioStatsGroupBy } from "@/lib/api/types";
import { errorKindText } from "@/lib/i18n/errorKindText";
import { localeForUseLocale } from "@/lib/i18n/locale";
import { formatCount, formatPct } from "@/lib/metrics/format";
import { presetPeriod, type Period, type PeriodPreset } from "@/lib/metrics/period";

export interface NegocioStatsDashboardProps {
  orgId: number | string;
  /** `exportar_informes` (titular, moderador, analista): sin él no se ofrece el CSV. */
  canExport: boolean;
  /**
   * De quién son las cifras. `negocio` (por defecto): los planes del negocio;
   * `agenda`: la agenda de un ayuntamiento (`actividades/stats`, misma forma y
   * mismo servicio en el backend), que cambia los textos y no enseña las
   * visualizaciones de planes destacados (solo existen para negocios).
   */
  scope?: StatsScope;
}

const PRESETS = ["mes", "trimestre", "anio", "plurianual"] as const;
const GROUPS: readonly NegocioStatsGroupBy[] = ["day", "week", "month"];

const GROUP_KEYS: Record<NegocioStatsGroupBy, string> = {
  day: "negocio.stats.groupDay",
  week: "negocio.stats.groupWeek",
  month: "negocio.stats.groupMonth",
};

const STATS_ERROR_KEYS = {
  periodo_invalido: "errors.negocioStats.periodoInvalido",
  sin_acceso: "errors.negocioStats.sinAcceso",
  desconocido: "errors.negocioStats.desconocido",
} as const;

const AGENDA_STATS_ERROR_KEYS = {
  ...STATS_ERROR_KEYS,
  sin_acceso: "errors.negocioStats.sinAccesoAgenda",
} as const;

/** Textos que cambian según de quién sean las cifras. */
const SCOPE_TEXT = {
  negocio: { note: "negocio.stats.scopeNote", empty: "negocio.stats.emptyDescription" },
  agenda: { note: "paraguas.cifras.scopeNote", empty: "paraguas.cifras.emptyDescription" },
} as const;

// Colores de la marca del panel (tokens de `globals.css`): tres series con
// formas y leyenda distintas, nunca solo color.
const COLOR_REGISTRATIONS = "var(--color-secondary-600)";
const COLOR_ATTENDED = "var(--color-primary-700)";
const COLOR_NO_SHOW = "var(--color-error)";
const COLOR_VIEWS = "var(--color-card-purple)";

function formatDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(localeForUseLocale(locale), { dateStyle: "short" });
}

/**
 * Inicio de un negocio: estadísticas agregadas de sus planes
 * (`GET /api/panel/negocio/{org}/stats/`). Periodo y agrupación (día,
 * semana, mes) a elección y CSV con los mismos filtros. **Seguidores** llega
 * `null` por debajo del umbral de agregación (`followers_suppressed`): se
 * pinta «—» con la explicación al lado, nunca un cero ni el valor real.
 */
export function NegocioStatsDashboard({ orgId, canExport, scope = "negocio" }: NegocioStatsDashboardProps) {
  const t = useTranslations();
  const locale = useLocale();
  const [preset, setPreset] = useState<PeriodPreset>("mes");
  const [period, setPeriod] = useState<Period>(() => presetPeriod("mes"));
  const [groupBy, setGroupBy] = useState<NegocioStatsGroupBy>("day");
  const [pending, setPending] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<NegocioStatsError | null>(null);
  const errorKeys = scope === "agenda" ? AGENDA_STATS_ERROR_KEYS : STATS_ERROR_KEYS;
  const stats = useNegocioStats(orgId, { from: period.since, to: period.until, groupBy }, !pending, scope);

  async function handleExport() {
    setExporting(true);
    setExportError(null);
    try {
      await downloadNegocioStats(orgId, { from: period.since, to: period.until, groupBy }, scope);
    } catch (error) {
      setExportError(error as NegocioStatsError);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PeriodSelector
        presets={PRESETS}
        value={period}
        preset={preset}
        onPendingChange={setPending}
        onChange={(nextPeriod, nextPreset) => {
          setPeriod(nextPeriod);
          setPreset(nextPreset);
        }}
      />
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="negocio-groupby" className="mb-1 block text-sm font-medium text-text-form">
            {t("negocio.stats.groupBy")}
          </label>
          <select
            id="negocio-groupby"
            value={groupBy}
            onChange={(event) => setGroupBy(event.target.value as NegocioStatsGroupBy)}
            className="rounded-md border border-border px-3 py-1.5 text-sm focus-visible:outline-primary-700"
          >
            {GROUPS.map((value) => (
              <option key={value} value={value}>
                {t(GROUP_KEYS[value])}
              </option>
            ))}
          </select>
        </div>
        {canExport ? (
          <Button type="button" variant="secondary" onClick={handleExport} disabled={exporting || pending}>
            {exporting ? t("negocio.stats.exporting") : t("negocio.stats.exportCsv")}
          </Button>
        ) : null}
      </div>
      {exportError ? (
        <p role="alert" className="text-sm text-error">
          {errorKindText(exportError, errorKeys, t, "errors.negocioStats.desconocido")}
        </p>
      ) : null}

      {stats.isError ? (
        <ErrorState
          title={t("negocio.stats.loadError")}
          description={
            stats.error.detail ??
            errorKindText(stats.error, errorKeys, t, "errors.negocioStats.desconocido")
          }
        />
      ) : !stats.data ? (
        <p className="text-sm text-text-secondary">{t("negocio.stats.loading")}</p>
      ) : (
        <StatsBody data={stats.data} locale={locale} scope={scope} />
      )}
    </div>
  );
}

function StatsBody({ data, locale, scope }: { data: NegocioStats; locale: string; scope: StatsScope }) {
  const t = useTranslations("negocio.stats");
  const tAll = useTranslations();
  const s = data.summary;
  const followersHidden = s.followers === null;
  const hasActivity = s.events > 0 || s.cancelled_events > 0 || s.views > 0;

  return (
    <>
      <section aria-labelledby="negocio-summary-heading" className="flex flex-col gap-3">
        <h2 id="negocio-summary-heading" className="text-lg font-semibold text-text-base">
          {t("summaryHeading")}
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label={t("events")} value={formatCount(s.events)} />
          <StatCard label={t("registrations")} value={formatCount(s.registrations)} />
          <StatCard label={t("attended")} value={formatCount(s.attended)} />
          <StatCard label={t("attendanceRate")} value={formatPct(s.attendance_rate)} />
          <StatCard label={t("averageOccupancy")} value={formatPct(s.average_occupancy)} />
          <StatCard label={t("views")} value={formatCount(s.views)} />
          {scope === "negocio" ? <StatCard label={t("promotedViews")} value={formatCount(s.promoted_views)} /> : null}
          <StatCard label={t("followers")} value={followersHidden ? "—" : formatCount(s.followers)} />
          <StatCard label={t("cancelledEvents")} value={formatCount(s.cancelled_events)} />
          <StatCard label={t("noShow")} value={formatCount(s.no_show)} />
          <StatCard label={t("waitlist")} value={formatCount(s.waitlist)} />
          <StatCard label={t("cancellations")} value={formatCount(s.cancellations)} />
        </div>
        {followersHidden ? (
          <p className="text-xs text-text-secondary">
            {s.followers_suppressed ? t("followersSuppressed") : t("followersUnavailable")}
          </p>
        ) : null}
        <p className="text-xs text-text-secondary">{tAll(SCOPE_TEXT[scope].note)}</p>
        {scope === "negocio" ? <p className="text-xs text-text-secondary">{t("promotedViewsNote")}</p> : null}
      </section>

      {hasActivity ? (
        <>
          <SeriesSection data={data} />
          <TopEvents data={data} locale={locale} />
        </>
      ) : (
        <EmptyState title={t("emptyTitle")} description={tAll(SCOPE_TEXT[scope].empty)} />
      )}
    </>
  );
}

function SeriesSection({ data }: { data: NegocioStats }) {
  const t = useTranslations("negocio.stats");
  const rows = data.series.map((point) => ({ ...point, label: point.period }));
  return (
    <section aria-labelledby="negocio-series-heading" className="flex flex-col gap-3">
      <h2 id="negocio-series-heading" className="text-lg font-semibold text-text-base">
        {t("seriesHeading")}
      </h2>
      <Card title={t("registrationsChart")}>
        <div role="img" aria-label={t("registrationsChartAria")} style={{ width: "100%", height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="label" stroke="var(--color-text-secondary)" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} stroke="var(--color-text-secondary)" tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="registrations" name={t("registrations")} fill={COLOR_REGISTRATIONS} />
              <Bar dataKey="attended" name={t("attended")} fill={COLOR_ATTENDED} />
              <Bar dataKey="no_show" name={t("noShow")} fill={COLOR_NO_SHOW} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title={t("viewsChart")}>
        <div role="img" aria-label={t("viewsChartAria")} style={{ width: "100%", height: 220 }}>
          <ResponsiveContainer>
            <LineChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="label" stroke="var(--color-text-secondary)" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} stroke="var(--color-text-secondary)" tick={{ fontSize: 12 }} />
              <Tooltip />
              <Line type="monotone" dataKey="views" name={t("views")} stroke={COLOR_VIEWS} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <details className="rounded-lg border border-border bg-white p-3">
        <summary className="cursor-pointer text-sm font-medium text-text-base">{t("seriesTable")}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("seriesTableCaption")}</caption>
            <thead>
              <tr className="border-b border-border text-text-secondary">
                <th scope="col" className="px-3 py-1.5 font-semibold">{t("colPeriod")}</th>
                <th scope="col" className="px-3 py-1.5 font-semibold">{t("events")}</th>
                <th scope="col" className="px-3 py-1.5 font-semibold">{t("registrations")}</th>
                <th scope="col" className="px-3 py-1.5 font-semibold">{t("attended")}</th>
                <th scope="col" className="px-3 py-1.5 font-semibold">{t("noShow")}</th>
                <th scope="col" className="px-3 py-1.5 font-semibold">{t("views")}</th>
              </tr>
            </thead>
            <tbody>
              {data.series.map((point) => (
                <tr key={point.period} className="border-b border-border-light">
                  <th scope="row" className="px-3 py-1.5 font-medium text-text-base">{point.period}</th>
                  <td className="px-3 py-1.5">{formatCount(point.events)}</td>
                  <td className="px-3 py-1.5">{formatCount(point.registrations)}</td>
                  <td className="px-3 py-1.5">{formatCount(point.attended)}</td>
                  <td className="px-3 py-1.5">{formatCount(point.no_show)}</td>
                  <td className="px-3 py-1.5">{formatCount(point.views)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function TopEvents({ data, locale }: { data: NegocioStats; locale: string }) {
  const t = useTranslations("negocio.stats");
  if (data.top_events.length === 0) return null;
  const maxRegistrations = Math.max(1, ...data.top_events.map((event) => event.registrations));
  return (
    <section aria-labelledby="negocio-top-heading" className="flex flex-col gap-2">
      <h2 id="negocio-top-heading" className="text-lg font-semibold text-text-base">
        {t("topHeading")}
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t("topCaption")}</caption>
          <thead>
            <tr className="border-b border-border text-text-secondary">
              <th scope="col" className="px-3 py-1.5 font-semibold">{t("colPlan")}</th>
              <th scope="col" className="px-3 py-1.5 font-semibold">{t("registrations")}</th>
              <th scope="col" className="px-3 py-1.5 font-semibold">{t("colOccupancy")}</th>
              <th scope="col" className="px-3 py-1.5 font-semibold">{t("attended")}</th>
              <th scope="col" className="px-3 py-1.5 font-semibold">{t("views")}</th>
            </tr>
          </thead>
          <tbody>
            {data.top_events.map((event) => (
              <tr key={event.id} className="border-b border-border-light">
                <th scope="row" className="px-3 py-1.5 font-medium text-text-base">
                  {event.title}
                  <span className="block text-xs font-normal text-text-secondary">{formatDate(event.starts_at, locale)}</span>
                </th>
                <td className="px-3 py-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="block h-2 rounded-sm bg-secondary-600"
                      style={{ width: `${Math.max(4, Math.round((event.registrations / maxRegistrations) * 80))}px` }}
                    />
                    <span>
                      {event.capacity !== null
                        ? t("ofCapacity", { count: event.registrations, capacity: event.capacity })
                        : formatCount(event.registrations)}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-1.5">{formatPct(event.occupancy)}</td>
                <td className="px-3 py-1.5">{formatCount(event.attended)}</td>
                <td className="px-3 py-1.5">{formatCount(event.views)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
