import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { NegocioStatsDashboard } from "@/components/negocio/NegocioStatsDashboard";
import { LinkButton } from "@/components/ui/LinkButton";
import { isEntidadPanelRole } from "@/lib/auth/area";
import { paraguasMenuFor } from "@/lib/auth/paraguasMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.paraguas.cifras");
  return { title: t("title") };
}

/**
 * Cifras de la agenda municipal (`ver_panel`: los cinco roles). El CSV pide
 * `exportar_informes`, el mismo permiso que «Informes» del menú.
 */
export default async function ParaguasCifrasPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getServerSession();
  if (!session) redirect("/login");

  const membership = session.me.org_memberships.find(
    (m) => m.organization_slug === slug && isEntidadPanelRole(m.role),
  );
  if (!membership) redirect("/");

  const t = await getTranslations();
  const menu = paraguasMenuFor(membership.role);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-text-base">{t("paraguas.cifras.heading")}</h1>
        <p className="mt-1 text-[15px] text-text-secondary">{t("paraguas.cifras.intro")}</p>
      </div>
      {menu.includes("actividades") ? (
        <div>
          <LinkButton href={`/paraguas/${slug}/actividades`} variant="secondary" className="w-full sm:w-auto">
            {t("paraguas.cifras.backToAgenda")}
          </LinkButton>
        </div>
      ) : null}
      <NegocioStatsDashboard
        orgId={membership.organization_id}
        canExport={menu.includes("informes")}
        scope="agenda"
      />
    </div>
  );
}
