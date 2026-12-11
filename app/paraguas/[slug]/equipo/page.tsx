import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { Equipo } from "@/components/entidad/ConfiguracionPanel";
import { InvitarEquipo } from "@/components/negocio/InvitarEquipo";
import { EmptyState } from "@/components/ui/EmptyState";
import { isEntidadPanelRole } from "@/lib/auth/area";
import { paraguasMenuFor } from "@/lib/auth/paraguasMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.paraguas.equipo");
  return { title: t("title") };
}

/** Equipo del ayuntamiento: solo la persona titular (permiso `equipo`), por invitación con rol. */
export default async function ParaguasEquipoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getServerSession();
  if (!session) redirect("/login");

  const membership = session.me.org_memberships.find(
    (m) => m.organization_slug === slug && isEntidadPanelRole(m.role),
  );
  if (!membership) redirect("/");

  const t = await getTranslations();
  if (!paraguasMenuFor(membership.role).includes("equipo")) {
    return <EmptyState title={t("common.noAccess")} description={t("paraguas.equipo.noAccessDescription")} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-text-base">{t("paraguas.equipo.heading")}</h1>
        <p className="mt-1 text-[15px] text-text-secondary">{t("paraguas.equipo.intro")}</p>
      </div>
      <InvitarEquipo orgId={membership.organization_id} variant="administracion" />
      <Equipo orgId={membership.organization_id} currentUserId={session.me.id} inviteOnly />
    </div>
  );
}
