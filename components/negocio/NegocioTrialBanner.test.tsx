import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { NegocioTrialBanner } from "./NegocioTrialBanner";

afterEach(() => apiFetchMock.mockReset());

const inDays = (days: number) => new Date(Date.now() + days * 86400000 - 60000).toISOString();

describe("NegocioTrialBanner", () => {
  it("con prueba en curso: cuenta atrás con los días que dice el backend y botón a la suscripción", async () => {
    apiFetchMock.mockResolvedValue({ status: "trialing", plan: "business_plus", trial_ends_at: inDays(12) });
    const { container } = render(<NegocioTrialBanner slug="gym" />);
    expect(await screen.findByText("Estás en tu periodo de prueba gratuito")).toBeInTheDocument();
    expect(screen.getByText(/Te quedan 12 días/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Elegir tarifa" })).toHaveAttribute("href", "/entidad/gym/suscripcion");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("singular con un día y aviso específico el último día", async () => {
    apiFetchMock.mockResolvedValue({ status: "trialing", trial_ends_at: inDays(1) });
    const { unmount } = render(<NegocioTrialBanner slug="gym" />);
    expect(await screen.findByText(/Te queda 1 día/)).toBeInTheDocument();
    unmount();

    apiFetchMock.mockResolvedValue({ status: "trialing", trial_ends_at: new Date(Date.now() - 1000).toISOString() });
    render(<NegocioTrialBanner slug="gym" />);
    expect(await screen.findByText(/Tu prueba termina hoy/)).toBeInTheDocument();
  });

  it("sin prueba en curso no pinta nada", async () => {
    apiFetchMock.mockResolvedValue({ status: "active", trial_ends_at: null });
    const { container } = render(<NegocioTrialBanner slug="gym" />);
    await vi.waitFor(() => expect(apiFetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
