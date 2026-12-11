import type { MembershipCheckoutResponse } from "@/lib/api/types";

const FORM_ATTR = "data-redsys-form";

/**
 * Envía por POST al TPV de Redsys los tres campos firmados que devuelve el
 * checkout. Solo se admite una URL `https://`; devuelve `false` (sin enviar
 * nada) si la respuesta no tiene la forma esperada.
 */
export function submitRedsysForm(redsys: MembershipCheckoutResponse["redsys"] | undefined | null): boolean {
  const url = redsys?.url;
  const params = redsys?.params;
  if (typeof url !== "string" || !url.startsWith("https://") || !params) return false;
  const fields = {
    Ds_SignatureVersion: params.Ds_SignatureVersion,
    Ds_MerchantParameters: params.Ds_MerchantParameters,
    Ds_Signature: params.Ds_Signature,
  };
  if (Object.values(fields).some((value) => typeof value !== "string" || value === "")) return false;

  document.querySelectorAll(`form[${FORM_ATTR}]`).forEach((node) => node.remove());
  const form = document.createElement("form");
  form.method = "POST";
  form.action = url;
  form.hidden = true;
  form.setAttribute(FORM_ATTR, "true");
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
  return true;
}
