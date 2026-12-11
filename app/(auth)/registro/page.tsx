import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { RegistroForm } from "./RegistroForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pages.registro");
  return { title: t("title") };
}

/**
 * Alta de cuenta pública, junto a `/login`. Render dinámico por la misma
 * razón que el login: `RegistroForm` lee `?returnTo=` con
 * `useSearchParams()`.
 */
export const dynamic = "force-dynamic";

export default function RegistroPage() {
  return <RegistroForm />;
}
