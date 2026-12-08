import { describe, expect, it } from "vitest";

import { render, screen } from "@/test-utils/render";

import { NegocioStatusBanner } from "./NegocioStatusBanner";

describe("NegocioStatusBanner", () => {
  it("titular: aviso con botón a la suscripción", () => {
    render(<NegocioStatusBanner slug="gym" canManage />);
    expect(screen.getByText("Tu negocio no tiene una suscripción activa")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a la suscripción" })).toHaveAttribute("href", "/entidad/gym/suscripcion");
  });

  it("resto del equipo: aviso sin botón y con la indicación de avisar a la persona titular", () => {
    render(<NegocioStatusBanner slug="gym" canManage={false} />);
    expect(screen.getByText(/Avisa a la persona titular/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
