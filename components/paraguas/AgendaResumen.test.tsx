import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";

import { AgendaResumen } from "./AgendaResumen";

afterEach(() => apiFetchMock.mockReset());

function stats(overrides: Record<string, unknown> = {}) {
  return {
    period: { from: "2026-12-01", to: "2026-12-09", group_by: "day" },
    summary: {
      events: 12, cancelled_events: 0, registrations: 80, attended: 60, no_show: 4,
      attendance_rate: 0.9375, average_occupancy: 0.5, waitlist: 0, cancellations: 1,
      followers: null, followers_suppressed: true, views: 640, promoted_views: 0, ...overrides,
    },
    series: [],
    top_events: [],
  };
}

describe("AgendaResumen", () => {
  it("enseña las cifras del mes de la agenda y enlaza al detalle", async () => {
    apiFetchMock.mockResolvedValue(stats());
    const { container } = render(<AgendaResumen orgId={7} slug="irun" />);
    expect(screen.getByText("Cargando las cifras de la agenda…")).toBeInTheDocument();
    expect(await screen.findByText("Actividades")).toBeInTheDocument();
    expect(screen.getByText("Inscripciones").closest("dl")).toHaveTextContent("80");
    expect(screen.getByText("Asistentes").closest("dl")).toHaveTextContent("60");
    expect(screen.getByText("Visualizaciones").closest("dl")).toHaveTextContent("640");
    expect(screen.getByText("Asistencia").closest("dl")).toHaveTextContent("93,8 %");
    expect(String(apiFetchMock.mock.calls[0][0])).toContain("/api/panel/paraguas/7/actividades/stats/?from=");
    expect(screen.getByRole("link", { name: "Ver las cifras de la agenda" })).toHaveAttribute("href", "/paraguas/irun/actividades/cifras");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("un fallo se dice (no se pinta un cero)", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(403, {}));
    render(<AgendaResumen orgId={7} slug="irun" />);
    expect(await screen.findByText("No hemos podido cargar las cifras de la agenda")).toBeInTheDocument();
    expect(screen.getByText("No tienes acceso a las cifras de la agenda.")).toBeInTheDocument();
  });
});
