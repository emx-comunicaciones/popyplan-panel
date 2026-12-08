"use client";

import { useTranslations } from "next-intl";

import { LinkButton } from "@/components/ui/LinkButton";
import { useMembershipMe } from "@/hooks/useMemberships";

/**
 * Aviso del área de un negocio sin suscripción activa. El estado
 * (`business.active`) solo viaja en `GET /api/memberships/me/` y solo para
 * el titular del negocio, así que el resto del equipo no ve el aviso (ni
 * hay nada que puedan hacer: la suscripción es de la persona titular).
 */
export function NegocioStatusBanner({ slug }: { slug: string }) {
  const t = useTranslations("negocio.inactive");
  const me = useMembershipMe();
  const business = me.data?.business;
  if (!business || business.slug !== slug || business.active) return null;
  return (
    <div role="status" className="mb-4 flex flex-col gap-2 rounded-lg border border-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-[15px] font-semibold text-text-base">{t("title")}</p>
        <p className="text-[15px] text-text-base">{t("description")}</p>
      </div>
      <LinkButton href={`/entidad/${slug}/suscripcion`} className="w-full sm:w-auto">
        {t("cta")}
      </LinkButton>
    </div>
  );
}
