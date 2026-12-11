import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { NegociosPlataforma } from "@/components/plataforma/NegociosPlataforma";
import { EmptyState } from "@/components/ui/EmptyState";
import { isPlatformRole, plataformaMenuFor } from "@/lib/auth/plataformaMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.plataforma.negocios");
  return { title: t("title") };
}

/**
 * Revisión de negocios (`NEGOCIOS.md` §6.5 del backend): aprobar o
 * suspender, con motivo obligatorio al suspender. `superadmin`,
 * `moderator` y `verifier` (el permiso del backend).
 */
export default async function PlataformaNegociosPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  if (!isPlatformRole(session.platformRole.role)) {
    redirect("/");
  }

  const t = await getTranslations();

  if (!plataformaMenuFor(session.platformRole.role).includes("negocios")) {
    return <EmptyState title={t("common.noAccess")} description={t("plataforma.negocios.noAccessDescription")} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-text-base">{t("plataforma.negocios.heading")}</h1>
      <p className="text-[15px] text-text-secondary">{t("plataforma.negocios.intro")}</p>
      <NegociosPlataforma />
    </div>
  );
}
