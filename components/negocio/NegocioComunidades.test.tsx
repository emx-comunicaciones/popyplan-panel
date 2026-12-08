import { describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";

vi.mock("@/hooks/useMemberships", () => ({
  useMembershipPlans: () => ({ data: [] }),
}));
vi.mock("@/components/entidad/ComunidadesPanel", () => ({
  ComunidadesPanel: () => <p>panel de comunidades</p>,
}));

import { NegocioComunidades } from "./NegocioComunidades";

describe("NegocioComunidades", () => {
  it("plan básico: tarjeta con el precio y enlace a la suscripción para el titular", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="business" isOwner />);
    expect(screen.getByText("Comunidades con la marca de tu negocio")).toBeInTheDocument();
    expect(screen.getByText(/50 € al mes, IVA incluido/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Subir de tarifa" })).toHaveAttribute("href", "/entidad/gym/suscripcion");
    expect(screen.queryByText("panel de comunidades")).not.toBeInTheDocument();
  });

  it("plan básico para un moderador: tarjeta sin botón, avisa de que es cosa de la persona titular", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="business" />);
    expect(screen.getByText("Comunidades con la marca de tu negocio")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Subir de tarifa" })).not.toBeInTheDocument();
    expect(screen.getByText(/Solo la persona titular del negocio puede subir de tarifa/)).toBeInTheDocument();
  });

  it("plan none (cobro apagado, negocio activo): el panel, sin tarjeta de subir", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="none" isOwner />);
    expect(screen.getByText("panel de comunidades")).toBeInTheDocument();
    expect(screen.queryByText("Comunidades con la marca de tu negocio")).not.toBeInTheDocument();
  });

  it("plan con comunidades: el panel", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="business_plus" />);
    expect(screen.getByText("panel de comunidades")).toBeInTheDocument();
  });

  it("plan desconocido (backend antiguo): el panel", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage={false} plan={null} />);
    expect(screen.getByText("panel de comunidades")).toBeInTheDocument();
  });
});
