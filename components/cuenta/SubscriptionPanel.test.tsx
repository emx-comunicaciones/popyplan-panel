import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});
const hardNavigateMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation/hardNavigate", () => ({ hardNavigate: hardNavigateMock }));

import { ApiError } from "@/lib/api/client";

import { SubscriptionPanel } from "./SubscriptionPanel";

const PLANS = [
  { code: "organizer", price_cents: 2000, currency: "eur", interval: "month", tax_included: true, includes: ["create_events"] },
  { code: "community_owner", price_cents: 5000, currency: "eur", interval: "month", tax_included: true, includes: ["create_events", "own_community"] },
];
const ME_NONE = {
  plan: "none", status: "none", current_period_end: null, cancel_at_period_end: false,
  exempt: false, enforced: true, can_create_events: false, can_own_community: false,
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

afterEach(() => {
  apiFetchMock.mockReset();
  hardNavigateMock.mockReset();
});

describe("SubscriptionPanel", () => {
  it("muestra los dos planes con precio, IVA incluido y cancelación", async () => {
    mockApi(ME_NONE);
    render(<SubscriptionPanel initialPlan={null} />);

    expect(await screen.findByText("Organizador")).toBeInTheDocument();
    expect(screen.getByText("Comunidad")).toBeInTheDocument();
    expect(screen.getByText(/20\s€/)).toBeInTheDocument();
    expect(screen.getByText(/50\s€/)).toBeInTheDocument();
    expect(screen.getAllByText("IVA incluido")).toHaveLength(2);
    expect(screen.getByText(/Cancela cuando quieras/)).toBeInTheDocument();
    expect(screen.getByText(/Incluye todo lo de Organizador/)).toBeInTheDocument();
  });

  it("si /plans/ falla, usa los precios de respaldo", async () => {
    mockApi(ME_NONE, new ApiError(500, null));
    render(<SubscriptionPanel initialPlan={null} />);
    expect(await screen.findByText(/50\s€/)).toBeInTheDocument();
  });

  it("?plan= resalta el plan indicado", async () => {
    mockApi(ME_NONE);
    render(<SubscriptionPanel initialPlan="community_owner" />);
    await screen.findByText("Organizador");
    expect(screen.getByTestId("plan-community_owner")).toHaveAttribute("data-selected", "true");
    expect(screen.getByTestId("plan-organizer")).toHaveAttribute("data-selected", "false");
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

  it("Suscribirme llama al checkout y redirige a la URL de Stripe", async () => {
    mockApi(ME_NONE, PLANS, { "/api/memberships/checkout/": { url: "https://checkout.stripe.com/c/1" } });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("checkbox"));
    await userEvent.click(await screen.findByRole("button", { name: "Suscribirme al plan Organizador" }));

    await waitFor(() => expect(hardNavigateMock).toHaveBeenCalledWith("https://checkout.stripe.com/c/1"));
    const call = apiFetchMock.mock.calls.find((c) => c[0] === "/api/memberships/checkout/");
    expect(call?.[1].body.plan).toBe("organizer");
    expect(call?.[1].body.success_url).toContain("{CHECKOUT_SESSION_ID}");
  });

  it("no redirige a una URL que no sea https", async () => {
    mockApi(ME_NONE, PLANS, { "/api/memberships/checkout/": { url: "javascript:alert(1)" } });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("checkbox"));
    await userEvent.click(await screen.findByRole("button", { name: "Suscribirme al plan Comunidad" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/No hemos podido iniciar el pago/);
    expect(hardNavigateMock).not.toHaveBeenCalled();
  });

  it("409 already_subscribed ofrece gestionar la suscripción", async () => {
    mockApi(ME_NONE, PLANS, {
      "/api/memberships/checkout/": new ApiError(409, { code: "already_subscribed" }),
    });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("checkbox"));
    await userEvent.click(await screen.findByRole("button", { name: "Suscribirme al plan Organizador" }));
    expect(await screen.findByText(/Ya tienes una suscripción activa/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gestionar suscripción" })).toBeInTheDocument();
  });

  it("cuenta con suscripción: estado, aviso de cancelación y portal", async () => {
    mockApi(
      { ...ME_NONE, plan: "organizer", status: "active", current_period_end: "2027-01-06T10:00:00Z", cancel_at_period_end: true, can_create_events: true },
      PLANS,
      { "/api/memberships/portal/": { url: "https://billing.stripe.com/p/1" } },
    );
    render(<SubscriptionPanel initialPlan={null} />);
    expect(await screen.findByText("Plan actual: Organizador")).toBeInTheDocument();
    expect(screen.getByText(/Has cancelado/)).toBeInTheDocument();
    expect(screen.getByText(/Activa hasta el 6 de enero de 2027/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Suscribirme/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Gestionar suscripción" }));
    await waitFor(() => expect(hardNavigateMock).toHaveBeenCalledWith("https://billing.stripe.com/p/1"));
  });

  it("portal 404 no_customer lo explica", async () => {
    mockApi({ ...ME_NONE, plan: "organizer", status: "active" }, PLANS, {
      "/api/memberships/portal/": new ApiError(404, { code: "no_customer" }),
    });
    render(<SubscriptionPanel initialPlan={null} />);
    await userEvent.click(await screen.findByRole("button", { name: "Gestionar suscripción" }));
    expect(await screen.findByText(/no hay nada que gestionar/)).toBeInTheDocument();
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
});
