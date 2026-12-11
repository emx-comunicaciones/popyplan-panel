"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useBusinessMine, useUpdateBusiness } from "@/hooks/useBusiness";
import type { Business } from "@/lib/api/types";

const FIELD = "w-full rounded-md border border-border px-3 py-1.5 text-[15px] focus-visible:outline-primary-700";
const LABEL = "mb-1 block text-sm font-medium text-text-form";

function FiscalForm({ business }: { business: Business }) {
  const t = useTranslations("negocio.fiscal");
  const update = useUpdateBusiness();
  const [legalName, setLegalName] = useState(business.legal_name);
  const [address, setAddress] = useState(business.billing_address);
  const [postalCode, setPostalCode] = useState(business.billing_postal_code);
  const [city, setCity] = useState(business.billing_city);
  const [email, setEmail] = useState(business.billing_email);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (update.isPending) return;
    update.mutate({
      legal_name: legalName.trim(),
      billing_address: address.trim(),
      billing_postal_code: postalCode.trim(),
      billing_city: city.trim(),
      billing_email: email.trim(),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <p className="text-[15px] text-text-base">{t("intro")}</p>
      <div>
        <p className={LABEL}>{t("cif")}</p>
        <p className="text-[15px] text-text-base">{business.cif}</p>
      </div>
      <div>
        <label htmlFor="fiscal-legal-name" className={LABEL}>
          {t("legalName")}
        </label>
        <input id="fiscal-legal-name" type="text" maxLength={200} autoComplete="organization" value={legalName} onChange={(e) => setLegalName(e.target.value)} className={FIELD} />
      </div>
      <div>
        <label htmlFor="fiscal-address" className={LABEL}>
          {t("address")}
        </label>
        <input id="fiscal-address" type="text" maxLength={255} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} className={FIELD} />
      </div>
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <div>
          <label htmlFor="fiscal-postal-code" className={LABEL}>
            {t("postalCode")}
          </label>
          <input id="fiscal-postal-code" type="text" inputMode="numeric" maxLength={10} autoComplete="postal-code" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className={FIELD} />
        </div>
        <div>
          <label htmlFor="fiscal-city" className={LABEL}>
            {t("city")}
          </label>
          <input id="fiscal-city" type="text" maxLength={120} autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} className={FIELD} />
        </div>
      </div>
      <div>
        <label htmlFor="fiscal-email" className={LABEL}>
          {t("email")}
        </label>
        <input id="fiscal-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
      </div>
      <div>
        <Button type="submit" disabled={update.isPending} className="w-full sm:w-auto">
          {update.isPending ? t("saving") : t("save")}
        </Button>
      </div>
      {update.isError ? (
        <p role="alert" className="text-sm text-error">
          {update.error.detail ?? t("saveError")}
        </p>
      ) : null}
      {update.isSuccess ? (
        <p role="status" className="text-sm text-success">
          {t("saved")}
        </p>
      ) : null}
    </form>
  );
}

/**
 * Datos fiscales del negocio (`legal_name`, `billing_*` de
 * `PATCH /api/businesses/mine/`, solo la persona titular): son los que la
 * plataforma usa para emitir la factura de cada cobro. El CIF se enseña pero
 * no se edita.
 */
export function DatosFiscales() {
  const t = useTranslations("negocio.fiscal");
  const mine = useBusinessMine();
  return (
    <Card title={t("title")}>
      {mine.isPending ? (
        <p className="text-[15px] text-text-secondary">{t("loading")}</p>
      ) : mine.isError ? (
        <p role="alert" className="text-[15px] text-error">
          {t("loadError")}
        </p>
      ) : (
        <FiscalForm key={mine.data.id} business={mine.data} />
      )}
    </Card>
  );
}
