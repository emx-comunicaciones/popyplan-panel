import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { CobrosPlataforma } from "@/components/plataforma/CobrosPlataforma";
import { EmptyState } from "@/components/ui/EmptyState";
import { isPlatformRole, plataformaMenuFor } from "@/lib/auth/plataformaMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.plataforma.cobros");
  return { title: t("title") };
}

/**
 * Cobros de suscripciones por facturar (`SUSCRIPCIONES.md` del backend,
 * «Cobros y facturas»): solo `superadmin`, porque trae datos fiscales.
 */
export default async function PlataformaCobrosPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  if (!isPlatformRole(session.platformRole.role)) {
    redirect("/");
  }

  const t = await getTranslations();

  if (!plataformaMenuFor(session.platformRole.role).includes("cobros")) {
    return <EmptyState title={t("common.noAccess")} description={t("plataforma.cobros.noAccessDescription")} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-text-base">{t("plataforma.cobros.heading")}</h1>
      <p className="text-[15px] text-text-secondary">{t("plataforma.cobros.intro")}</p>
      <CobrosPlataforma />
    </div>
  );
}
