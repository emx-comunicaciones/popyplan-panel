import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});
vi.mock("@/components/entidad/ComunidadesPanel", () => ({
  ComunidadesPanel: () => <p>panel de comunidades</p>,
}));

import { NegocioComunidades } from "./NegocioComunidades";

afterEach(() => apiFetchMock.mockReset());

function mockMe(business: unknown) {
  apiFetchMock.mockImplementation(async (path: string) => {
    if (path === "/api/memberships/me/") return { plan: "none", status: "none", business };
    if (path === "/api/memberships/plans/") return [];
    throw new Error(path);
  });
}

describe("NegocioComunidades", () => {
  it("plan básico: tarjeta para subir de tarifa con el precio y enlace a la suscripción", async () => {
    mockMe({ id: 1, slug: "gym", name: "Gym", active: true, plan: "business" });
    render(<NegocioComunidades orgId={1} slug="gym" canManage />);
    expect(await screen.findByText("Comunidades con la marca de tu negocio")).toBeInTheDocument();
    expect(screen.getByText(/50 € al mes, IVA incluido/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Subir de tarifa" })).toHaveAttribute("href", "/entidad/gym/suscripcion");
    expect(screen.queryByText("panel de comunidades")).not.toBeInTheDocument();
  });

  it("plan con comunidades: el panel", async () => {
    mockMe({ id: 1, slug: "gym", name: "Gym", active: true, plan: "business_plus" });
    render(<NegocioComunidades orgId={1} slug="gym" canManage />);
    expect(await screen.findByText("panel de comunidades")).toBeInTheDocument();
  });

  it("quien no es titular (sin business en /me/) ve el panel", async () => {
    mockMe(null);
    render(<NegocioComunidades orgId={1} slug="gym" canManage={false} />);
    expect(await screen.findByText("panel de comunidades")).toBeInTheDocument();
  });
});
