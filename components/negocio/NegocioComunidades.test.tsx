import { beforeEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";

vi.mock("@/hooks/useMemberships", () => ({
  useMembershipPlans: () => ({ data: [] }),
}));
const reviewMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useBusiness", () => ({ useBusinessReview: reviewMock }));
vi.mock("@/components/entidad/ComunidadesPanel", () => ({
  ComunidadesPanel: ({ canManage }: { canManage: boolean }) => <p>{canManage ? "panel gestionable" : "panel de solo lectura"}</p>,
}));

beforeEach(() => reviewMock.mockReturnValue({ status: "approved", reason: null, suspended: false, loading: false }));

import { NegocioComunidades } from "./NegocioComunidades";

describe("NegocioComunidades", () => {
  it("plan básico: tarjeta con el precio y enlace a la suscripción para el titular", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="business" isOwner />);
    expect(screen.getByText("Comunidades con la marca de tu negocio")).toBeInTheDocument();
    expect(screen.getByText(/50 € al mes, IVA incluido/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Subir de tarifa" })).toHaveAttribute("href", "/entidad/gym/suscripcion");
    expect(screen.queryByText(/^panel /)).not.toBeInTheDocument();
  });

  it("plan básico para un moderador: tarjeta sin botón, avisa de que es cosa de la persona titular", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="business" />);
    expect(screen.getByText("Comunidades con la marca de tu negocio")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Subir de tarifa" })).not.toBeInTheDocument();
    expect(screen.getByText(/Solo la persona titular del negocio puede subir de tarifa/)).toBeInTheDocument();
  });

  it("plan none (cobro apagado, negocio activo): el panel, sin tarjeta de subir", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="none" isOwner />);
    expect(screen.getByText(/^panel /)).toBeInTheDocument();
    expect(screen.queryByText("Comunidades con la marca de tu negocio")).not.toBeInTheDocument();
  });

  it("plan con comunidades: el panel", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="business_plus" />);
    expect(screen.getByText(/^panel /)).toBeInTheDocument();
  });

  it("plan desconocido (backend antiguo): el panel", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage={false} plan={null} />);
    expect(screen.getByText(/^panel /)).toBeInTheDocument();
  });

  it("con el negocio suspendido el panel pasa a solo lectura (sin crear ni editar)", () => {
    reviewMock.mockReturnValue({ status: "suspended", reason: null, suspended: true, loading: false });
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="business_plus" isOwner />);
    expect(screen.getByText("panel de solo lectura")).toBeInTheDocument();
    expect(reviewMock).toHaveBeenCalledWith(true);
  });

  it("solo la persona titular pide la revisión", () => {
    render(<NegocioComunidades orgId={1} slug="gym" canManage plan="business_plus" />);
    expect(reviewMock).toHaveBeenCalledWith(false);
    expect(screen.getByText("panel gestionable")).toBeInTheDocument();
  });
});
