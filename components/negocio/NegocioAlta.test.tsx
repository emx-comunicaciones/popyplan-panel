import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { NegocioAlta } from "./NegocioAlta";

afterEach(() => apiFetchMock.mockReset());

const PLANS = [
  { code: "business", price_cents: 2000, currency: "eur", interval: "month", tax_included: true, includes: [] },
  { code: "business_plus", price_cents: 5000, currency: "eur", interval: "month", tax_included: true, includes: [] },
];

function mockMe(extra: object) {
  apiFetchMock.mockImplementation(async (path: string) => {
    if (path === "/api/memberships/me/")
      return { plan: "none", status: "none", current_period_end: null, cancel_at_period_end: false, exempt: false, enforced: true, can_create_events: false, can_own_community: true, ...extra };
    if (path === "/api/memberships/plans/") return PLANS;
    if (path.startsWith("/api/places/")) return { count: 0, next: null, previous: null, results: [] };
    throw new Error(path);
  });
}

describe("NegocioAlta", () => {
  it("sin negocio: paso 1, el formulario", async () => {
    mockMe({ business: null });
    render(<NegocioAlta />);
    expect(await screen.findByText("Paso 1 de 2: datos y marca")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear negocio y elegir tarifa" })).toBeDisabled();
  });

  it("antes de crear explica el periodo de prueba, sin días, y el precio de «desde» sale de la API", async () => {
    mockMe({ business: null });
    render(<NegocioAlta />);
    expect(await screen.findByText("Empiezas con un periodo de prueba gratuito")).toBeInTheDocument();
    expect(screen.getByText(/una sola vez por CIF y por persona/)).toBeInTheDocument();
    expect(await screen.findByText("Después, las tarifas empiezan en 20 € al mes, IVA incluido.")).toBeInTheDocument();
    // Ninguna cifra de días a fuego en el texto.
    expect(screen.queryByText(/30 días|un mes de prueba/i)).not.toBeInTheDocument();
  });

  it("con trial_days en los planes, el aviso cita los días que manda el backend", async () => {
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path === "/api/memberships/plans/") return PLANS.map((plan) => ({ ...plan, trial_days: 14 }));
      if (path === "/api/memberships/me/")
        return { plan: "none", status: "none", current_period_end: null, cancel_at_period_end: false, exempt: false, enforced: true, can_create_events: false, can_own_community: true, business: null };
      return { count: 0, next: null, previous: null, results: [] };
    });
    render(<NegocioAlta />);
    expect(await screen.findByText("Empiezas con 14 días de prueba gratuita")).toBeInTheDocument();
    expect(screen.getByText(/durante 14 días y sin tarjeta/)).toBeInTheDocument();
  });

  it("con trial_days 0 no promete prueba y pide elegir tarifa", async () => {
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path === "/api/memberships/plans/") return PLANS.map((plan) => ({ ...plan, trial_days: 0 }));
      if (path === "/api/memberships/me/")
        return { plan: "none", status: "none", current_period_end: null, cancel_at_period_end: false, exempt: false, enforced: true, can_create_events: false, can_own_community: true, business: null };
      return { count: 0, next: null, previous: null, results: [] };
    });
    render(<NegocioAlta />);
    expect(await screen.findByText("Elige una tarifa para publicar")).toBeInTheDocument();
    expect(screen.queryByText(/prueba gratuita/i)).not.toBeInTheDocument();
  });

  it("si /plans/ falla, el precio de «desde» sale del respaldo", async () => {
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path === "/api/memberships/plans/") throw new Error("caído");
      if (path === "/api/memberships/me/")
        return { plan: "none", status: "none", current_period_end: null, cancel_at_period_end: false, exempt: false, enforced: true, can_create_events: false, can_own_community: true, business: null };
      return { count: 0, next: null, previous: null, results: [] };
    });
    render(<NegocioAlta />);
    expect(await screen.findByText("Después, las tarifas empiezan en 20 € al mes, IVA incluido.")).toBeInTheDocument();
  });

  it("con negocio en prueba: días que quedan según el backend y enlace para elegir tarifa", async () => {
    const trialEnds = new Date(Date.now() + 29 * 86400000 + 3600000).toISOString();
    mockMe({
      plan: "business_plus", status: "trialing", current_period_end: trialEnds, trial_ends_at: trialEnds,
      business: { id: 1, slug: "gym", name: "Gym", active: true, plan: "business_plus" },
    });
    render(<NegocioAlta />);
    expect(await screen.findByText(/Te quedan 30 días de prueba gratuita/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir al área de mi negocio" })).toHaveAttribute("href", "/entidad/gym");
    expect(screen.getByRole("link", { name: "Elegir tarifa ahora" })).toHaveAttribute("href", "/entidad/gym/suscripcion");
  });

  it("el último día de prueba lo dice", async () => {
    const trialEnds = new Date(Date.now() - 1000).toISOString();
    mockMe({
      plan: "business_plus", status: "trialing", current_period_end: trialEnds, trial_ends_at: trialEnds,
      business: { id: 1, slug: "gym", name: "Gym", active: true, plan: "business_plus" },
    });
    render(<NegocioAlta />);
    expect(await screen.findByText(/Tu prueba gratuita termina hoy/)).toBeInTheDocument();
  });

  it("con negocio sin pagar: paso 2, las dos tarifas con precio e IVA", async () => {
    mockMe({ business: { id: 1, slug: "gym", name: "Gym", active: false, plan: "none" } });
    render(<NegocioAlta />);
    expect(await screen.findByText("Paso 2 de 2: elige tu tarifa")).toBeInTheDocument();
    expect(await screen.findByText("Negocio con comunidades")).toBeInTheDocument();
    expect(screen.getByText("20 €")).toBeInTheDocument();
    expect(screen.getByText("50 €")).toBeInTheDocument();
    expect(screen.queryByLabelText("CIF")).not.toBeInTheDocument();
  });

  it("negocio ya activo: enlace a su área, sin tarifas", async () => {
    mockMe({ plan: "business", status: "active", business: { id: 1, slug: "gym", name: "Gym", active: true, plan: "business" } });
    render(<NegocioAlta />);
    expect(await screen.findByRole("link", { name: "Ir al área de mi negocio" })).toHaveAttribute("href", "/entidad/gym");
    expect(screen.queryByText("Elige la tarifa de tu negocio")).not.toBeInTheDocument();
  });
});
