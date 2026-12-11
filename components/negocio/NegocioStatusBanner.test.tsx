import { afterEach, describe, expect, it, vi } from "vitest";

import { waitFor } from "@testing-library/react";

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
  it("titular: aviso con botón a la suscripción, sin pedir la ficha", () => {
    render(<NegocioStatusBanner slug="gym" canManage suspended={false} />);
    expect(screen.getByText("Tu negocio no tiene una suscripción activa")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a la suscripción" })).toHaveAttribute("href", "/entidad/gym/suscripcion");
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("titular con el negocio suspendido: aviso claro, sin acciones de pagar ni publicar y sin motivo si no viene", async () => {
    apiFetchMock.mockResolvedValue({ id: 5, business_review: "suspended", business_review_reason: "" });
    const { container } = render(<NegocioStatusBanner slug="gym" canManage suspended />);
    expect(screen.getByText("La plataforma ha suspendido tu negocio")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("no puede publicar");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalled());
    expect(screen.queryByText(/Motivo/)).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("titular: pinta el motivo de la suspensión que manda businesses/mine", async () => {
    apiFetchMock.mockResolvedValue({ id: 5, business_review: "suspended", business_review_reason: "Suplantación de marca" });
    render(<NegocioStatusBanner slug="gym" canManage suspended />);
    expect(await screen.findByText("Motivo: Suplantación de marca")).toBeInTheDocument();
  });

  it("titular: si la ficha no se puede leer, el aviso de suspensión sigue sin motivo", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(500, {}));
    render(<NegocioStatusBanner slug="gym" canManage suspended />);
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalled());
    expect(screen.getByText("La plataforma ha suspendido tu negocio")).toBeInTheDocument();
  });

  it("resto del equipo suspendido: el mismo aviso, sin botón y sin pedir la ficha", () => {
    render(<NegocioStatusBanner slug="gym" canManage={false} suspended />);
    expect(screen.getByText("La plataforma ha suspendido tu negocio")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("resto del equipo sin suscripción: aviso sin botón, con la indicación de avisar a la persona titular", () => {
    render(<NegocioStatusBanner slug="gym" canManage={false} suspended={false} />);
    expect(screen.getByText(/Avisa a la persona titular/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});
