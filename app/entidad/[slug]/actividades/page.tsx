import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { ActividadesTable } from "@/components/entidad/ActividadesTable";
import { NegocioActividades } from "@/components/negocio/NegocioActividades";
import { EmptyState } from "@/components/ui/EmptyState";
import { isEntidadPanelRole } from "@/lib/auth/area";
import { isNegocioMembership, sectionsForMembership } from "@/lib/auth/negocioMenu";
import { getServerSession } from "@/lib/auth/session";

/**
 * `publicar_actividades` (`entities/permissions.py`): quien puede
 * crear/editar/cancelar una actividad sellada por la entidad —
 * titular, moderador, dinamizador y referente. `analista` no está: solo
 * tiene lectura (`ver_panel`/`exportar_informes`), nunca escritura.
 */
const ENTITY_EVENT_MANAGE_ROLES = new Set(["titular", "moderador", "dinamizador", "referente"]);

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.entidad.actividades");
  return { title: t("title") };
}

export default async function EntidadActividadesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  /** `?order=`: así vuelve el banco tras pagar un plan destacado (solo negocios). */
  searchParams?: Promise<{ order?: string | string[] }>;
}) {
  const { slug } = await params;
  const order = (await searchParams)?.order;
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const membership = session.me.org_memberships.find(
    (m) => m.organization_slug === slug && isEntidadPanelRole(m.role),
  );
  if (!membership) {
    redirect("/");
  }

  const menu = sectionsForMembership(membership);
  const t = await getTranslations();
  if (!menu.includes("actividades")) {
    return (
      <EmptyState title={t("common.noAccess")} description={t("entidad.actividades.noAccessDescription")} />
    );
  }

  if (isNegocioMembership(membership)) {
    const isOwner = membership.role === "titular";
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-semibold text-text-base">{t("entidad.actividades.heading")}</h1>
        <NegocioActividades
          orgId={membership.organization_id}
          slug={slug}
          canManage={ENTITY_EVENT_MANAGE_ROLES.has(membership.role)}
          plan={membership.business_plan}
          suspended={membership.business_review === "suspended"}
          canPromote={isOwner && membership.business_active !== false && membership.business_review === "approved"}
          awaitingApproval={isOwner && membership.business_review === "pending"}
          returnedOrder={typeof order === "string" && order !== "" ? order : null}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-text-base">{t("entidad.actividades.heading")}</h1>
      <ActividadesTable
        orgId={membership.organization_id}
        slug={slug}
        // `referente` no tiene Asistencia en su menú: sin esto, el título
        // de cada actividad le enlazaba a una pantalla «Sin acceso».
        canOpenAttendance={menu.includes("asistencia")}
        // `publicar_actividades` (`entities/permissions.py`): titular,
        // moderador, dinamizador y referente — nunca analista, que solo
        // ve el panel de métricas.
        canManage={ENTITY_EVENT_MANAGE_ROLES.has(membership.role)}
      />
    </div>
  );
}
