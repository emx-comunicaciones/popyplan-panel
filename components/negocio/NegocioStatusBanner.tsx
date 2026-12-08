import { useTranslations } from "next-intl";

import { LinkButton } from "@/components/ui/LinkButton";

/**
 * Aviso del área de un negocio sin suscripción activa. El estado sale de la
 * membresía (`business_active`), así que lo ve todo el equipo; el botón a la
 * suscripción solo lo ofrece a quien puede gestionarla (la persona titular).
 */
export function NegocioStatusBanner({ slug, canManage }: { slug: string; canManage: boolean }) {
  const t = useTranslations("negocio.inactive");
  return (
    <div role="status" className="mb-4 flex flex-col gap-2 rounded-lg border border-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-[15px] font-semibold text-text-base">{t("title")}</p>
        <p className="text-[15px] text-text-base">{canManage ? t("description") : t("descriptionTeam")}</p>
      </div>
      {canManage ? (
        <LinkButton href={`/entidad/${slug}/suscripcion`} className="w-full sm:w-auto">
          {t("cta")}
        </LinkButton>
      ) : null}
    </div>
  );
}
