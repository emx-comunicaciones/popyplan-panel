import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { ComunidadesPanel } from "@/components/entidad/ComunidadesPanel";
import { NegocioComunidades } from "@/components/negocio/NegocioComunidades";
import { EmptyState } from "@/components/ui/EmptyState";
import { isEntidadPanelRole } from "@/lib/auth/area";
import { isNegocioMembership, sectionsForMembership } from "@/lib/auth/negocioMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.entidad.comunidades");
  return { title: t("title") };
}

export default async function EntidadComunidadesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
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

  const t = await getTranslations();

  if (!sectionsForMembership(membership).includes("comunidades")) {
    return (
      <EmptyState title={t("common.noAccess")} description={t("entidad.comunidades.noAccessDescription")} />
    );
  }

  const canManage = membership.role === "titular" || membership.role === "moderador";

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-text-base">{t("entidad.comunidades.heading")}</h1>
      {isNegocioMembership(membership) ? (
        <NegocioComunidades orgId={membership.organization_id} slug={slug} canManage={canManage} plan={membership.business_plan} isOwner={membership.role === "titular"} suspended={membership.business_review === "suspended"} />
      ) : (
        <ComunidadesPanel orgId={membership.organization_id} canManage={canManage} />
      )}
    </div>
  );
}
