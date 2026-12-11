import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { NegocioMarca } from "@/components/negocio/NegocioMarca";
import { EmptyState } from "@/components/ui/EmptyState";
import { isEntidadPanelRole } from "@/lib/auth/area";
import { isNegocioMembership, negocioMenuFor } from "@/lib/auth/negocioMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.negocio.marca");
  return { title: t("title") };
}

/** Marca y datos del negocio (`PATCH /api/businesses/mine/`, solo el titular). */
export default async function NegocioMarcaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getServerSession();
  if (!session) redirect("/login");

  const membership = session.me.org_memberships.find(
    (m) => m.organization_slug === slug && isEntidadPanelRole(m.role),
  );
  if (!membership) redirect("/");
  if (!isNegocioMembership(membership)) notFound();

  const t = await getTranslations();
  if (!negocioMenuFor(membership.role).includes("marca")) {
    return <EmptyState title={t("common.noAccess")} description={t("negocio.marca.noAccessDescription")} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-text-base">{t("negocio.marca.heading")}</h1>
      <NegocioMarca />
    </div>
  );
}
