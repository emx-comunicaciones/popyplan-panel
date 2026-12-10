import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { CrmMailboxView } from "@/components/crm/CrmMailboxView";
import { EmptyState } from "@/components/ui/EmptyState";
import { isCrmManager, isCrmRole } from "@/lib/auth/plataformaMenu";
import { getServerSession } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.plataforma.comercialBuzon");
  return { title: t("title") };
}

/**
 * CRM comercial: ver `docs/CRM.md` del backend («Buzón») y
 * `app/plataforma/comercial/layout.tsx`. Lee todo el CRM; actúan solo
 * dirección comercial y superadmin (el backend responde 403 al resto).
 */
export default async function PlataformaComercialBuzonPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  const role = session.platformRole.role;
  const t = await getTranslations();
  if (!isCrmRole(role)) {
    return <EmptyState title={t("common.noAccess")} description={t("crm.shell.noAccess")} />;
  }
  return <CrmMailboxView canAct={isCrmManager(role)} />;
}
