import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { Equipo } from "@/components/entidad/ConfiguracionPanel";
import { InvitarEquipo } from "@/components/negocio/InvitarEquipo";
import { TransferirTitularidad } from "@/components/negocio/TransferirTitularidad";
import { EmptyState } from "@/components/ui/EmptyState";
import { isEntidadPanelRole } from "@/lib/auth/area";
import { isNegocioMembership, negocioMenuFor } from "@/lib/auth/negocioMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.negocio.equipo");
  return { title: t("title") };
}

/** Equipo del negocio: solo el titular (`equipo` en `entities/permissions.py`). */
export default async function NegocioEquipoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getServerSession();
  if (!session) redirect("/login");

  const membership = session.me.org_memberships.find(
    (m) => m.organization_slug === slug && isEntidadPanelRole(m.role),
  );
  if (!membership) redirect("/");
  if (!isNegocioMembership(membership)) notFound();

  const t = await getTranslations();
  if (!negocioMenuFor(membership.role).includes("equipo")) {
    return <EmptyState title={t("common.noAccess")} description={t("negocio.equipo.noAccessDescription")} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-text-base">{t("negocio.equipo.heading")}</h1>
      <p className="text-[15px] text-text-secondary">{t("negocio.equipo.intro")}</p>
      <InvitarEquipo orgId={membership.organization_id} />
      <Equipo orgId={membership.organization_id} currentUserId={session.me.id} business />
      <TransferirTitularidad />
    </div>
  );
}
