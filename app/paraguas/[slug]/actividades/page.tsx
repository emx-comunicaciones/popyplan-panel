import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { AgendaPanel } from "@/components/paraguas/AgendaPanel";
import { EmptyState } from "@/components/ui/EmptyState";
import { isEntidadPanelRole } from "@/lib/auth/area";
import { paraguasMenuFor } from "@/lib/auth/paraguasMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.paraguas.actividades");
  return { title: t("title") };
}

export default async function ParaguasActividadesPage({ params }: { params: Promise<{ slug: string }> }) {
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
      <div>
        <h1 className="text-xl font-semibold text-text-base">{t("paraguas.agenda.heading")}</h1>
        <p className="mt-1 text-[15px] text-text-secondary">{t("paraguas.agenda.intro")}</p>
      </div>
      <AgendaPanel orgId={membership.organization_id} slug={slug} />
    </div>
  );
}
