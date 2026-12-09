import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";
import { ApiError } from "@/lib/api/client";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { NegocioStatusBanner } from "./NegocioStatusBanner";

afterEach(() => apiFetchMock.mockReset());

describe("NegocioStatusBanner", () => {
  it("titular: aviso con botón a la suscripción", async () => {
    apiFetchMock.mockResolvedValue({ id: 5, business_review: "approved" });
    render(<NegocioStatusBanner slug="gym" canManage />);
    expect(await screen.findByText("Tu negocio no tiene una suscripción activa")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a la suscripción" })).toHaveAttribute("href", "/entidad/gym/suscripcion");
  });

  it("titular: no enseña nada mientras comprueba si está suspendido", () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));
    render(<NegocioStatusBanner slug="gym" canManage />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("titular: si la ficha no se puede leer, el aviso de siempre", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(500, {}));
    render(<NegocioStatusBanner slug="gym" canManage />);
    expect(await screen.findByText("Tu negocio no tiene una suscripción activa")).toBeInTheDocument();
  });

  it("titular con el negocio suspendido: aviso claro, sin acciones de pagar ni publicar y sin motivo si no viene", async () => {
    apiFetchMock.mockResolvedValue({ id: 5, business_review: "suspended" });
    const { container } = render(<NegocioStatusBanner slug="gym" canManage />);
    expect(await screen.findByText("La plataforma ha suspendido tu negocio")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("no puede publicar");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByText(/Motivo/)).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("pinta el motivo de la suspensión cuando el backend lo manda", async () => {
    apiFetchMock.mockResolvedValue({ id: 5, business_review: "suspended", business_review_reason: "Suplantación de marca" });
    render(<NegocioStatusBanner slug="gym" canManage />);
    expect(await screen.findByText("Motivo: Suplantación de marca")).toBeInTheDocument();
  });

  it("resto del equipo: aviso sin botón, con la indicación de avisar a la persona titular, y sin pedir la ficha", () => {
    render(<NegocioStatusBanner slug="gym" canManage={false} />);
    expect(screen.getByText(/Avisa a la persona titular/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});
