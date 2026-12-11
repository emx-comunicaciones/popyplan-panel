import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";

import { SubscriptionPanel } from "./SubscriptionPanel";

const PLANS = [
  { code: "business", price_cents: 2000, currency: "eur", interval: "month", tax_included: true, includes: ["create_events"] },
  { code: "business_plus", price_cents: 5000, currency: "eur", interval: "month", tax_included: true, includes: ["create_events", "own_community"] },
];
const ME_NONE = {
  plan: "none", status: "none", current_period_end: null, cancel_at_period_end: false,
  exempt: false, enforced: true, can_create_events: false, can_own_community: false,
};

const ORGANIZER = {
  ...ME_NONE, plan: "business", status: "active", current_period_end: "2027-01-06T10:00:00Z",
  can_create_events: true, pending_plan: null, last_charge_failed: false,
};
const COMMUNITY = { ...ORGANIZER, plan: "business_plus", can_own_community: true };
const REDSYS_RESPONSE = {
  redsys: {
    url: "https://sis-t.redsys.es:25443/sis/realizarPago",
    params: { Ds_SignatureVersion: "HMAC_SHA256_V1", Ds_MerchantParameters: "eyJ4IjoxfQ==", Ds_Signature: "c2ln" },
  },
  order: "2612AB12CD34",
};

function mockApi(me: object, plans: unknown = PLANS, extra: Record<string, unknown> = {}) {
  apiFetchMock.mockImplementation(async (path: string) => {
    if (path in extra) {
      const value = extra[path];
      if (value instanceof Error) throw value;
      return value;
    }
    if (path === "/api/memberships/me/") return me;
    if (path === "/api/memberships/plans/") {
      if (plans instanceof Error) throw plans;
      return plans;
    }
    throw new Error(`inesperado ${path}`);
  });
}

let submitSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  submitSpy = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
});
afterEach(() => {
  apiFetchMock.mockReset();
  submitSpy.mockRestore();
  document.querySelectorAll("form[data-redsys-form]").forEach((n) => n.remove());
});

describe("SubscriptionPanel", () => {
  it("muestra los dos planes con precio, IVA incluido y cancelación", async () => {
    mockApi(ME_NONE);
    render(<SubscriptionPanel initialPlan={null} />);

    expect(await screen.findByText("Negocio")).toBeInTheDocument();
    expect(screen.getByText("Negocio con comunidades")).toBeInTheDocument();
    expect(screen.getByText(/20\s€/)).toBeInTheDocument();
    expect(screen.getByText(/50\s€/)).toBeInTheDocument();
    expect(screen.getAllByText("IVA incluido")).toHaveLength(2);
    expect(screen.getByText(/Cancela cuando quieras/)).toBeInTheDocument();
    expect(screen.getByText(/Todo lo de Negocio/)).toBeInTheDocument();
  });

  it("si /plans/ falla, usa los precios de respaldo", async () => {
    mockApi(ME_NONE, new ApiError(500, null));
    render(<SubscriptionPanel initialPlan={null} />);
    expect(await screen.findByText(/50\s€/)).toBeInTheDocument();
  });

  it("?plan= resalta el plan indicado", async () => {
    mockApi(ME_NONE);
    render(<SubscriptionPanel initialPlan="business_plus" />);
    await screen.findByText("Negocio");
    expect(screen.getByTestId("plan-business_plus")).toHaveAttribute("data-selected", "true");
    expect(screen.getByTestId("plan-business")).toHaveAttribute("data-selected", "false");
  });

  it("sin marcar el consentimiento los botones están deshabilitados y no se llama al checkout", async () => {
    mockApi(ME_NONE);
    render(<SubscriptionPanel initialPlan={null} />);
    const checkbox = await screen.findByRole("checkbox", { name: /pierdo el derecho de desistimiento de 14 días/ });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toBeRequired();
    const buttons = screen.getAllByRole("button", { name: /Suscribirme al plan/ });
    buttons.forEach((b) => expect(b).toBeDisabled());
    expect(screen.getByRole("link", { name: /Leer las condiciones/ })).toHaveAttribute("href", "https://popyplan.com/terms");
    await userEvent.click(buttons[0]);
    expect(apiFetchMock.mock.calls.some((c) => c[0] === "/api/memberships/checkout/")).toBe(false);
    await userEvent.click(checkbox);
    buttons.forEach((b) => expect(b).toBeEnabled());
  });

  it("Suscribirme llama al checkout y envía el formulario de Redsys", async () => {
    mockApi(ME_NONE, PLANS, { "/api/memberships/checkout/": REDSYS_RESPONSE });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("checkbox"));
    await userEvent.click(await screen.findByRole("button", { name: "Suscribirme al plan Negocio" }));

    await waitFor(() => expect(submitSpy).toHaveBeenCalledTimes(1));
    const call = apiFetchMock.mock.calls.find((c) => c[0] === "/api/memberships/checkout/");
    expect(call?.[1].body.plan).toBe("business");
    expect(call?.[1].body.success_url).toMatch(/\/cuenta\/suscripcion\/gracias$/);
    expect(call?.[1].body.success_url).not.toContain("CHECKOUT_SESSION_ID");
    expect(call?.[1].body.cancel_url).toMatch(/\/cuenta\/suscripcion$/);

    const form = document.querySelector("form[data-redsys-form]") as HTMLFormElement;
    expect(form.method).toBe("post");
    expect(form.action).toBe("https://sis-t.redsys.es:25443/sis/realizarPago");
    const fields = Object.fromEntries(new FormData(form).entries());
    expect(fields).toEqual({
      Ds_SignatureVersion: "HMAC_SHA256_V1",
      Ds_MerchantParameters: "eyJ4IjoxfQ==",
      Ds_Signature: "c2ln",
    });
  });

  it("no envía el formulario si la URL no es https", async () => {
    mockApi(ME_NONE, PLANS, {
      "/api/memberships/checkout/": { ...REDSYS_RESPONSE, redsys: { ...REDSYS_RESPONSE.redsys, url: "http://sis.redsys.es/x" } },
    });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("checkbox"));
    await userEvent.click(await screen.findByRole("button", { name: "Suscribirme al plan Negocio con comunidades" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/No hemos podido iniciar el pago/);
    expect(submitSpy).not.toHaveBeenCalled();
    expect(document.querySelector("form[data-redsys-form]")).toBeNull();
  });

  it("checkout 503 not_configured y 409 exempt tienen mensaje propio", async () => {
    mockApi(ME_NONE, PLANS, { "/api/memberships/checkout/": new ApiError(503, { code: "not_configured" }) });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("checkbox"));
    await userEvent.click(await screen.findByRole("button", { name: "Suscribirme al plan Negocio" }));
    expect(await screen.findByText(/pago con tarjeta no está disponible/)).toBeInTheDocument();
  });

  it("409 already_subscribed lo explica y vuelve a pedir el estado", async () => {
    mockApi(ME_NONE, PLANS, {
      "/api/memberships/checkout/": new ApiError(409, { code: "already_subscribed" }),
    });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("checkbox"));
    await userEvent.click(await screen.findByRole("button", { name: "Suscribirme al plan Negocio" }));
    expect(await screen.findByText(/Ya tienes una suscripción activa/)).toBeInTheDocument();
    await waitFor(() => expect(apiFetchMock.mock.calls.filter((c) => c[0] === "/api/memberships/me/").length).toBeGreaterThan(1));
  });

  it("sin cancelar: no menciona Stripe ni el portal", async () => {
    mockApi(ORGANIZER);
    const { container } = render(<SubscriptionPanel initialPlan={null} />);
    await screen.findByText("Plan actual: Negocio");
    expect(container.textContent).not.toMatch(/stripe|portal/i);
    expect(screen.queryByRole("button", { name: /Suscribirme/ })).not.toBeInTheDocument();
  });

  it("cancelar pide confirmación, explica la fecha y llama a /cancel/", async () => {
    const canceled = { ...ORGANIZER, cancel_at_period_end: true };
    mockApi(ORGANIZER, PLANS, { "/api/memberships/cancel/": canceled });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar suscripción" }));
    expect(screen.getByText(/seguirá activo hasta el 6 de enero de 2027/)).toBeInTheDocument();
    expect(apiFetchMock.mock.calls.some((c) => c[0] === "/api/memberships/cancel/")).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith("/api/memberships/cancel/", { method: "POST" }),
    );
    expect((await screen.findAllByText(/Has cancelado/)).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Reanudar suscripción" })).toBeInTheDocument();
  });

  it("«No, mantenerla» cierra la confirmación sin llamar al backend", async () => {
    mockApi(ORGANIZER);
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar suscripción" }));
    await userEvent.click(screen.getByRole("button", { name: "No, mantenerla" }));
    expect(screen.getByRole("button", { name: "Cancelar suscripción" })).toBeInTheDocument();
    expect(apiFetchMock.mock.calls.some((c) => c[0] === "/api/memberships/cancel/")).toBe(false);
  });

  it("409 already_canceled al cancelar muestra el aviso", async () => {
    mockApi(ORGANIZER, PLANS, { "/api/memberships/cancel/": new ApiError(409, { code: "already_canceled" }) });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar suscripción" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));
    expect(await screen.findByText("Tu suscripción ya estaba cancelada.")).toBeInTheDocument();
  });

  it("reanudar llama a /resume/", async () => {
    const canceled = { ...ORGANIZER, cancel_at_period_end: true };
    mockApi(canceled, PLANS, { "/api/memberships/resume/": ORGANIZER });
    render(<SubscriptionPanel initialPlan={null} />);
    expect(await screen.findByText(/Activa hasta el 6 de enero de 2027\./)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Reanudar suscripción" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/api/memberships/resume/", { method: "POST" }));
    expect(await screen.findByRole("button", { name: "Cancelar suscripción" })).toBeInTheDocument();
  });

  it("409 not_canceled al reanudar muestra el aviso", async () => {
    mockApi({ ...ORGANIZER, cancel_at_period_end: true }, PLANS, {
      "/api/memberships/resume/": new ApiError(409, { code: "not_canceled" }),
    });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("button", { name: "Reanudar suscripción" }));
    expect(await screen.findByText("Tu suscripción no estaba cancelada.")).toBeInTheDocument();
  });

  it("bajar de Comunidad a Negocio llama a /change-plan/ y muestra la fecha", async () => {
    mockApi(COMMUNITY, PLANS, { "/api/memberships/change-plan/": { ...COMMUNITY, pending_plan: "business" } });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("button", { name: "Bajar a Negocio" }));
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith("/api/memberships/change-plan/", {
        method: "POST",
        body: { plan: "business" },
      }),
    );
    expect(await screen.findByText(/Se aplicará el 6 de enero de 2027: pasarás a Negocio/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bajar a Negocio" })).not.toBeInTheDocument();
  });

  it("409 same_plan y upgrade_requires_payment tienen mensaje", async () => {
    mockApi(COMMUNITY, PLANS, { "/api/memberships/change-plan/": new ApiError(409, { code: "same_plan" }) });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("button", { name: "Bajar a Negocio" }));
    expect(await screen.findByText("Ya tienes ese plan.")).toBeInTheDocument();
  });

  it("409 upgrade_requires_payment", async () => {
    mockApi(COMMUNITY, PLANS, {
      "/api/memberships/change-plan/": new ApiError(409, { code: "upgrade_requires_payment" }),
    });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("button", { name: "Bajar a Negocio" }));
    expect(await screen.findByText(/Para subir de tarifa hay que pagar/)).toBeInTheDocument();
  });

  it("subir a Comunidad exige consentimiento y hace checkout de business_plus", async () => {
    mockApi(ORGANIZER, PLANS, { "/api/memberships/checkout/": REDSYS_RESPONSE });
    render(<SubscriptionPanel initialPlan={null} />);
    const button = await screen.findByRole("button", { name: "Subir a Negocio con comunidades" });
    expect(screen.getByText(/no se devuelve/)).toBeInTheDocument();
    expect(button).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);
    await waitFor(() => expect(submitSpy).toHaveBeenCalledTimes(1));
    const call = apiFetchMock.mock.calls.find((c) => c[0] === "/api/memberships/checkout/");
    expect(call?.[1].body.plan).toBe("business_plus");
  });

  it("cobro fallido: aviso y «Volver a suscribirme» con el plan actual", async () => {
    mockApi({ ...COMMUNITY, status: "past_due", last_charge_failed: true }, PLANS, {
      "/api/memberships/checkout/": REDSYS_RESPONSE,
    });
    render(<SubscriptionPanel initialPlan={null} />);
    expect((await screen.findAllByText(/No hemos podido cobrar la renovación/)).length).toBeGreaterThan(0);
    const button = screen.getByRole("button", { name: "Volver a suscribirme" });
    expect(button).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);
    await waitFor(() => expect(submitSpy).toHaveBeenCalledTimes(1));
    const call = apiFetchMock.mock.calls.find((c) => c[0] === "/api/memberships/checkout/");
    expect(call?.[1].body.plan).toBe("business_plus");
  });

  it("cobro fallido y baja: aviso y los planes para volver a suscribirse", async () => {
    mockApi({ ...COMMUNITY, status: "canceled", last_charge_failed: true }, PLANS, {
      "/api/memberships/checkout/": REDSYS_RESPONSE,
    });
    render(<SubscriptionPanel initialPlan={null} />);
    expect((await screen.findAllByText(/se ha dado de baja/)).length).toBeGreaterThan(0);
    const button = screen.getByRole("button", { name: /Suscribirme al plan Negocio con comunidades/ });
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);
    await waitFor(() => expect(submitSpy).toHaveBeenCalledTimes(1));
    const call = apiFetchMock.mock.calls.find((c) => c[0] === "/api/memberships/checkout/");
    expect(call?.[1].body.plan).toBe("business_plus");
  });

  it("cuenta exenta: mensaje y sin botones de compra", async () => {
    mockApi({ ...ME_NONE, exempt: true, can_create_events: true, can_own_community: true });
    render(<SubscriptionPanel initialPlan={null} />);
    expect(await screen.findByText(/no necesita una suscripción/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("error al cargar el estado permite reintentar", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(500, null));
    render(<SubscriptionPanel initialPlan={null} />);
    expect(await screen.findByText("No hemos podido cargar tu suscripción.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("sin negocio: no hay tarifas, solo el enlace para dar de alta el negocio", async () => {
    mockApi({ ...ME_NONE, business: null });
    render(<SubscriptionPanel initialPlan={null} />);
    expect(await screen.findByText("Primero, tu negocio")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dar de alta mi negocio" })).toHaveAttribute("href", "/negocio/alta");
    expect(screen.queryByTestId("plan-business")).not.toBeInTheDocument();
  });

  it("409 business_required en el checkout remite al alta del negocio", async () => {
    mockApi({ ...ME_NONE, business: { id: 1, slug: "gym", name: "Gym", active: false, plan: "none" } }, PLANS, {
      "/api/memberships/checkout/": new ApiError(409, { code: "business_required" }),
    });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Suscribirme al plan Negocio" }));
    expect(await screen.findByRole("link", { name: "Dar de alta mi negocio" })).toBeInTheDocument();
  });

  it("en el periodo de prueba: cuenta atrás con los días del backend, sin gestionar nada y con las tarifas para elegir", async () => {
    const trialEnds = new Date(Date.now() + 20 * 86400000 - 60000).toISOString();
    mockApi({
      ...ME_NONE,
      plan: "business_plus",
      status: "trialing",
      current_period_end: trialEnds,
      trial_ends_at: trialEnds,
      can_create_events: true,
      business: { id: 1, slug: "gym", name: "Gym", active: true, plan: "business_plus" },
    });
    render(<SubscriptionPanel initialPlan={null} />);
    expect(await screen.findByText("Periodo de prueba gratuito")).toBeInTheDocument();
    expect(screen.getByText(/Te quedan 20 días de prueba/)).toBeInTheDocument();
    expect(screen.getByText(/No se te ha cobrado nada/)).toBeInTheDocument();
    expect(screen.getByText("Durante la prueba tienes: Negocio con comunidades.")).toBeInTheDocument();
    // Nada que cancelar ni cambiar; sí se puede suscribir.
    expect(screen.queryByText("Gestionar suscripción")).not.toBeInTheDocument();
    expect(screen.getByTestId("plan-business")).toBeInTheDocument();
  });

  it("el último día de prueba lo dice", async () => {
    const trialEnds = new Date(Date.now() - 1000).toISOString();
    mockApi({
      ...ME_NONE,
      status: "trialing",
      plan: "business",
      current_period_end: trialEnds,
      trial_ends_at: trialEnds,
      business: { id: 1, slug: "gym", name: "Gym", active: true, plan: "business" },
    });
    render(<SubscriptionPanel initialPlan={null} />);
    expect(await screen.findByText(/Tu prueba termina hoy/)).toBeInTheDocument();
  });
});
