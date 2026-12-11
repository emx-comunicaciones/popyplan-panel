import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { SubscriptionPanel } from "@/components/cuenta/SubscriptionPanel";
import { CobrosYFacturas } from "@/components/negocio/CobrosYFacturas";
import { DatosFiscales } from "@/components/negocio/DatosFiscales";
import { EmptyState } from "@/components/ui/EmptyState";
import { isEntidadPanelRole } from "@/lib/auth/area";
import { isNegocioMembership, negocioMenuFor } from "@/lib/auth/negocioMenu";
import { getServerSession } from "@/lib/auth/session";
import { parsePlanParam } from "@/lib/memberships/plans";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.negocio.suscripcion");
  return { title: t("title") };
}

/** Suscripción del negocio: el mismo panel de `/cuenta/suscripcion`, dentro del área del negocio. */
export default async function NegocioSuscripcionPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  const { slug } = await params;
  const { plan } = await searchParams;
  const session = await getServerSession();
  if (!session) redirect("/login");

  const membership = session.me.org_memberships.find(
    (m) => m.organization_slug === slug && isEntidadPanelRole(m.role),
  );
  if (!membership) redirect("/");
  if (!isNegocioMembership(membership)) notFound();

  const t = await getTranslations();
  if (!negocioMenuFor(membership.role).includes("suscripcion")) {
    return <EmptyState title={t("common.noAccess")} description={t("negocio.suscripcion.noAccessDescription")} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-text-base">{t("negocio.suscripcion.heading")}</h1>
        <p className="mt-1 text-[15px] text-text-secondary">{t("cuenta.suscripcion.intro")}</p>
      </div>
      <SubscriptionPanel initialPlan={parsePlanParam(plan)} />
      <DatosFiscales />
      <CobrosYFacturas />
    </div>
  );
}
