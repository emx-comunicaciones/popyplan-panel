"use client";

import { useTranslations } from "next-intl";

import { BusinessForm } from "@/components/negocio/BusinessForm";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { useBusinessMine, useUpdateBusiness } from "@/hooks/useBusiness";

/**
 * «Marca y datos»: ficha del negocio (`GET`/`PATCH /api/businesses/mine/`).
 * Sin suscripción activa y con planes futuros publicados, el backend rechaza
 * cambiar nombre, logo y colores (la marca viaja en cada plan): su mensaje
 * sale literal junto al botón, y aquí se avisa de antemano.
 */
export function NegocioMarca() {
  const t = useTranslations("negocio.marca");
  const mine = useBusinessMine();
  const update = useUpdateBusiness();

  if (mine.isPending) return <p className="text-[15px] text-text-secondary">{t("loading")}</p>;
  if (mine.isError) {
    return (
      <ErrorState
        title={t("loadError")}
        action={
          <Button variant="secondary" onClick={() => mine.refetch()} className="mt-2">
            {t("retry")}
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {mine.data.active ? null : (
        <p role="status" className="rounded-lg border border-border bg-white p-3 text-[15px] text-text-base">
          {t("inactiveNote")}
        </p>
      )}
      <Card title={t("cardTitle")}>
        <BusinessForm
          key={mine.data.id}
          mode="edit"
          business={mine.data}
          pending={update.isPending}
          error={update.error}
          saved={update.isSuccess}
          submitLabel={t("save")}
          onSubmit={(fields) => update.mutate(fields)}
        />
      </Card>
    </div>
  );
}
