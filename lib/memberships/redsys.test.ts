import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { submitRedsysForm } from "./redsys";

const GOOD = {
  url: "https://sis.redsys.es/sis/realizarPago",
  params: { Ds_SignatureVersion: "HMAC_SHA256_V1", Ds_MerchantParameters: "abc", Ds_Signature: "sig" },
};

let submitSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  submitSpy = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
});
afterEach(() => {
  submitSpy.mockRestore();
  document.body.innerHTML = "";
});

describe("submitRedsysForm", () => {
  it("crea el formulario POST con los tres campos ocultos y lo envía", () => {
    expect(submitRedsysForm(GOOD)).toBe(true);
    const form = document.querySelector("form") as HTMLFormElement;
    expect(form.action).toBe(GOOD.url);
    expect(form.method).toBe("post");
    const inputs = [...form.querySelectorAll("input")];
    expect(inputs.map((i) => [i.type, i.name, i.value])).toEqual([
      ["hidden", "Ds_SignatureVersion", "HMAC_SHA256_V1"],
      ["hidden", "Ds_MerchantParameters", "abc"],
      ["hidden", "Ds_Signature", "sig"],
    ]);
    expect(submitSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["http", { ...GOOD, url: "http://sis.redsys.es/x" }],
    ["javascript", { ...GOOD, url: "javascript:alert(1)" }],
    ["sin params", { url: GOOD.url }],
    ["campo vacío", { ...GOOD, params: { ...GOOD.params, Ds_Signature: "" } }],
    ["nada", undefined],
  ])("no envía nada si %s", (_name, value) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(submitRedsysForm(value as any)).toBe(false);
    expect(submitSpy).not.toHaveBeenCalled();
    expect(document.querySelector("form")).toBeNull();
  });
});
