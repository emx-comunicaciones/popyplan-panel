import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { NegocioStatusBanner } from "./NegocioStatusBanner";

afterEach(() => apiFetchMock.mockReset());

describe("NegocioStatusBanner", () => {
  it("negocio inactivo: aviso con botón a la suscripción", async () => {
    apiFetchMock.mockResolvedValue({ business: { id: 1, slug: "gym", name: "Gym", active: false, plan: "none" } });
    render(<NegocioStatusBanner slug="gym" />);
    expect(await screen.findByText("Tu negocio no tiene una suscripción activa")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a la suscripción" })).toHaveAttribute("href", "/entidad/gym/suscripcion");
  });

  it("negocio activo o ajeno: nada", async () => {
    apiFetchMock.mockResolvedValue({ business: { id: 1, slug: "gym", name: "Gym", active: true, plan: "business" } });
    const { container } = render(<NegocioStatusBanner slug="gym" />);
    await vi.waitFor(() => expect(apiFetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
