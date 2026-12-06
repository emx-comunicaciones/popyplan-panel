import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { GraciasPanel } from "@/components/cuenta/GraciasPanel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cuenta.suscripcion.gracias");
  return { title: t("title") };
}

export default async function GraciasPage() {
  const t = await getTranslations("cuenta.suscripcion.gracias");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-text-base">{t("title")}</h1>
      <GraciasPanel />
    </div>
  );
}
