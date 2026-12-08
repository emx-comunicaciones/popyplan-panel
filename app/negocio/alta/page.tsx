import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { NegocioAlta } from "@/components/negocio/NegocioAlta";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("negocio.alta");
  return { title: t("title") };
}

export default async function NegocioAltaPage() {
  const t = await getTranslations("negocio.alta");
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-text-base">{t("title")}</h1>
        <p className="mt-1 text-[15px] text-text-secondary">{t("intro")}</p>
      </div>
      <NegocioAlta />
    </div>
  );
}
