import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SubscriptionPanel } from "@/components/cuenta/SubscriptionPanel";
import { parsePlanParam } from "@/lib/memberships/plans";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cuenta.suscripcion");
  return { title: t("title") };
}

export default async function SuscripcionPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  const t = await getTranslations("cuenta.suscripcion");
  const { plan } = await searchParams;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-text-base">{t("title")}</h1>
        <p className="mt-1 text-[15px] text-text-secondary">{t("intro")}</p>
      </div>
      <SubscriptionPanel initialPlan={parsePlanParam(plan)} />
    </div>
  );
}
