import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { AgendaCalendarioSync } from "@/components/paraguas/AgendaCalendarioSync";
import { AgendaImport } from "@/components/paraguas/AgendaImport";
import { EmptyState } from "@/components/ui/EmptyState";
import { isEntidadPanelRole } from "@/lib/auth/area";
import { paraguasMenuFor } from "@/lib/auth/paraguasMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.paraguas.importar");
  return { title: t("title") };
}

export default async function ParaguasImportarPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getServerSession();
  if (!session) redirect("/login");

  const membership = session.me.org_memberships.find(
    (m) => m.organization_slug === slug && isEntidadPanelRole(m.role),
  );
  if (!membership) redirect("/");

  const t = await getTranslations();
  if (!paraguasMenuFor(membership.role).includes("actividades")) {
    return <EmptyState title={t("common.noAccess")} description={t("paraguas.agenda.noAccessDescription")} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-text-base">{t("paraguas.agendaImport.heading")}</h1>
      <AgendaImport orgId={membership.organization_id} slug={slug} />
      <AgendaCalendarioSync orgId={membership.organization_id} />
    </div>
  );
}
