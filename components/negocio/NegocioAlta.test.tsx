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
