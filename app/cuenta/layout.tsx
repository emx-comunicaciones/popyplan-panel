import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { Footer } from "@/components/layout/Footer";
import { UserMenu } from "@/components/layout/UserMenu";
import { SkipLink } from "@/components/ui/SkipLink";
import { resolveArea } from "@/lib/auth/area";
import { displayName } from "@/lib/auth/displayName";
import { getServerSession } from "@/lib/auth/session";

/**
 * Área personal (`/cuenta/*`): la ve **cualquier** cuenta con sesión, tenga
 * o no un rol de panel (la suscripción es de la persona, no de una
 * entidad). Sin sesión, al login; el middleware ya manda a
 * `/login?returnTo=` en navegaciones de documento.
 */
export default async function CuentaLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("layout.cuenta");
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  const hasPanel = resolveArea(session.me, session.platformRole) !== "sin-acceso";

  return (
    <div className="flex min-h-screen flex-col bg-border-light">
      <SkipLink />
      <header className="flex items-center justify-between gap-3 bg-secondary-900 px-4 py-2 text-text-inverse">
        <span className="text-base font-semibold">{t("brand")}</span>
        <div className="flex items-center gap-3">
          {hasPanel ? (
            <Link href="/" className="text-sm underline underline-offset-2">
              {t("backToPanel")}
            </Link>
          ) : null}
          <UserMenu email={session.me.email} name={displayName(session.me)} />
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-3xl flex-1 p-4 focus:outline-none"
      >
        {children}
      </main>
      <Footer />
    </div>
  );
}
