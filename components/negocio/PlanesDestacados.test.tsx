import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";

import { PlanesDestacados } from "./PlanesDestacados";

afterEach(() => apiFetchMock.mockReset());

function promotion(overrides: Record<string, unknown>) {
  return {
    id: 1, event: "e1", event_title: "Yoga al aire libre", status: "active",
    starts_at: "2026-12-09T10:00:00Z", ends_at: "2026-12-16T10:00:00Z",
    amount_cents: 1000, order: "2612AAAA0001", charge_status: "paid", created_at: "2026-12-09T09:00:00Z",
    ...overrides,
  };
}

describe("PlanesDestacados", () => {
  it("lista cada promoción con su estado, fechas, importe y pedido", async () => {
    apiFetchMock.mockResolvedValue([
      promotion({}),
      promotion({ id: 2, event_title: "Pilates", status: "scheduled", order: "2612AAAA0002" }),
      promotion({ id: 3, event_title: "Zumba", status: "ended", order: "2612AAAA0003" }),
      promotion({ id: 4, event_title: "Boxeo", status: "pending", starts_at: null, ends_at: null, order: "2612AAAA0004", charge_status: "pending" }),
    ]);
    const { container } = render(<PlanesDestacados orgId={7} />);
    expect(await screen.findByText("Yoga al aire libre")).toBeInTheDocument();
    expect(screen.getByText("Destacado ahora")).toBeInTheDocument();
    expect(screen.getByText("Programado")).toBeInTheDocument();
    expect(screen.getByText("Terminado")).toBeInTheDocument();
    expect(screen.getByText("Pago sin confirmar")).toBeInTheDocument();
    expect(screen.getByText(/Pago sin confirmar: se activará cuando el banco lo confirme/)).toBeInTheDocument();
    expect(screen.getAllByText(/10 € · pedido 2612AAAA000/)).toHaveLength(4);
    expect(screen.getAllByText(/^Del /).length).toBe(3);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("la introducción cita los días que manda /memberships/me/", async () => {
    apiFetchMock.mockImplementation(async (path: string) =>
      path === "/api/memberships/me/" ? { promotion_days: 10 } : [],
    );
    render(<PlanesDestacados orgId={7} />);
    expect(await screen.findByText(/durante 10 días/)).toBeInTheDocument();
  });

  it("sin promociones, cargando y con error", async () => {
    apiFetchMock.mockResolvedValue([]);
    const first = render(<PlanesDestacados orgId={7} />);
    expect(screen.getByText("Cargando tus planes destacados…")).toBeInTheDocument();
    expect(await screen.findByText("Todavía no has destacado ningún plan.")).toBeInTheDocument();
    first.unmount();
    apiFetchMock.mockRejectedValue(new ApiError(500, {}));
    render(<PlanesDestacados orgId={7} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No hemos podido cargar tus planes destacados.");
  });

  it("tras volver del banco con el pago ya confirmado lo dice", async () => {
    apiFetchMock.mockResolvedValue([promotion({})]);
    render(<PlanesDestacados orgId={7} returnedOrder="2612AAAA0001" />);
    expect(await screen.findByText("Pago confirmado: tu plan ya está destacado.")).toBeInTheDocument();
  });

  it("tras volver del banco con el pago aún sin confirmar avisa de que la notificación del banco lo activa", async () => {
    apiFetchMock.mockResolvedValue([promotion({ status: "pending", starts_at: null, ends_at: null })]);
    render(<PlanesDestacados orgId={7} returnedOrder="2612AAAA0001" />);
    expect(await screen.findByRole("status")).toHaveTextContent(/en cuanto el banco confirme el pago/);
  });

  it("sin pedido de vuelta no enseña ningún aviso", async () => {
    apiFetchMock.mockResolvedValue([promotion({})]);
    render(<PlanesDestacados orgId={7} />);
    await screen.findByText("Yoga al aire libre");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
