"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useTranslations } from "next-intl";

import { StatCard } from "@/components/metrics/StatCard";
import { ErrorState } from "@/components/ui/ErrorState";
import { useNegocioStats } from "@/hooks/useNegocioStats";
import { formatCount, formatPct } from "@/lib/metrics/format";
import { presetPeriod } from "@/lib/metrics/period";

const STATS_ERROR_KEYS = {
  periodo_invalido: "errors.negocioStats.periodoInvalido",
  sin_acceso: "errors.negocioStats.sinAccesoAgenda",
  desconocido: "errors.negocioStats.desconocido",
} as const;

/**
 * Resumen de la agenda municipal en el Inicio del ayuntamiento: las cifras del
 * mes en curso de `actividades/stats/` (`NEGOCIOS.md` §6.8, `ver_panel`), con
 * enlace al detalle. Seguidores llega `null` por debajo del umbral de
 * agregación: se pinta «—», nunca un cero.
 */
export function AgendaResumen({ orgId, slug }: { orgId: number | string; slug: string }) {
  const t = useTranslations("paraguas.inicio");
  const tAll = useTranslations();
  const period = useMemo(() => presetPeriod("mes"), []);
  const stats = useNegocioStats(orgId, { from: period.since, to: period.until, groupBy: "day" }, true, "agenda");
  const summary = stats.data?.summary;

  return (
    <section aria-labelledby="inicio-agenda-heading" className="flex flex-col gap-3">
      <h2 id="inicio-agenda-heading" className="text-lg font-semibold text-text-base">
        {t("agendaHeading")}
      </h2>
      {stats.isError ? (
        <ErrorState
          title={t("agendaLoadError")}
          description={stats.error.detail ?? tAll(STATS_ERROR_KEYS[stats.error.kind])}
        />
      ) : !summary ? (
        <p className="text-sm text-text-secondary">{t("agendaLoading")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard label={tAll("negocio.stats.events")} value={formatCount(summary.events)} />
          <StatCard label={tAll("negocio.stats.registrations")} value={formatCount(summary.registrations)} />
          <StatCard label={tAll("negocio.stats.attended")} value={formatCount(summary.attended)} />
          <StatCard label={tAll("negocio.stats.views")} value={formatCount(summary.views)} />
          <StatCard
            label={tAll("negocio.stats.attendanceRate")}
            value={formatPct(summary.attendance_rate)}
          />
        </div>
      )}
      <Link href={`/paraguas/${slug}/actividades/cifras`} className="text-sm text-primary-700 underline">
        {t("agendaLink")}
      </Link>
    </section>
  );
}
