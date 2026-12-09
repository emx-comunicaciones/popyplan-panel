import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
const downloadMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});
vi.mock("@/hooks/useNegocioStats", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useNegocioStats")>("@/hooks/useNegocioStats");
  return { ...actual, downloadNegocioStats: downloadMock };
});

import { NegocioStatsDashboard } from "./NegocioStatsDashboard";

afterEach(() => {
  apiFetchMock.mockReset();
  downloadMock.mockReset();
});

function stats(overrides: Record<string, unknown> = {}) {
  return {
    period: { from: "2026-12-01", to: "2026-12-09", group_by: "day" },
    summary: {
      events: 4, cancelled_events: 1, registrations: 30, attended: 20, no_show: 5,
      attendance_rate: 0.8, average_occupancy: 0.5, waitlist: 2, cancellations: 3,
      followers: null, followers_suppressed: true, views: 120, promoted_views: 15, ...overrides,
    },
    series: [{ period: "2026-12-01", events: 1, registrations: 5, attended: 3, no_show: 1, views: 10 }],
    top_events: [
      { id: "e1", title: "Yoga al aire libre", starts_at: "2026-12-03T10:00:00Z", registrations: 12, capacity: 15, occupancy: 0.8, attended: 10, views: 40 },
    ],
  };
}

describe("NegocioStatsDashboard", () => {
  it("seguidores ocultos: «—» con su explicación, nunca un cero", async () => {
    apiFetchMock.mockResolvedValue(stats());
    render(<NegocioStatsDashboard orgId={7} canExport />);
    expect(await screen.findByText("Resumen del periodo")).toBeInTheDocument();
    expect(screen.getByText("Seguidores").closest("dl")).toHaveTextContent("—");
    expect(screen.getByText(/mientras haya menos de 5/)).toBeInTheDocument();
    expect(screen.getByText("Yoga al aire libre")).toBeInTheDocument();
    expect(screen.getByText("12 de 15")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /barras de inscripciones/ })).toBeInTheDocument();
  });

  it("con seguidores visibles pinta la cifra y no la explicación", async () => {
    apiFetchMock.mockResolvedValue(stats({ followers: 42, followers_suppressed: false }));
    render(<NegocioStatsDashboard orgId={7} canExport />);
    await screen.findByText("Resumen del periodo");
    expect(screen.getByText("Seguidores").closest("dl")).toHaveTextContent("42");
    expect(screen.queryByText(/mientras haya menos de 5/)).not.toBeInTheDocument();
  });

  it("cambiar la agrupación vuelve a pedir con group_by", async () => {
    apiFetchMock.mockResolvedValue(stats());
    render(<NegocioStatsDashboard orgId={7} canExport />);
    await screen.findByText("Resumen del periodo");
    await userEvent.selectOptions(screen.getByLabelText("Agrupar por"), "month");
    await waitFor(() =>
      expect(apiFetchMock.mock.calls.some(([url]) => String(url).includes("group_by=month"))).toBe(true),
    );
  });

  it("exporta el CSV solo si puede", async () => {
    apiFetchMock.mockResolvedValue(stats());
    downloadMock.mockResolvedValue(undefined);
    const { unmount } = render(<NegocioStatsDashboard orgId={7} canExport />);
    await screen.findByText("Resumen del periodo");
    await userEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(downloadMock).toHaveBeenCalledWith(7, expect.objectContaining({ groupBy: "day" }), "negocio"));
    unmount();
    render(<NegocioStatsDashboard orgId={7} canExport={false} />);
    await screen.findByText("Resumen del periodo");
    expect(screen.queryByRole("button", { name: "Exportar CSV" })).not.toBeInTheDocument();
  });

  it("sin actividad pinta el estado vacío", async () => {
    apiFetchMock.mockResolvedValue({ ...stats({ events: 0, cancelled_events: 0, views: 0 }), series: [], top_events: [] });
    render(<NegocioStatsDashboard orgId={7} canExport />);
    expect(await screen.findByText("Todavía no hay datos en este periodo")).toBeInTheDocument();
  });

  it("un error del backend se dice", async () => {
    const { ApiError } = await import("@/lib/api/client");
    apiFetchMock.mockRejectedValue(new ApiError(403, {}));
    render(<NegocioStatsDashboard orgId={7} canExport />);
    expect(await screen.findByText("No hemos podido cargar las estadísticas")).toBeInTheDocument();
  });

  it("un negocio ve las visualizaciones de los días destacados, con su nota", async () => {
    apiFetchMock.mockResolvedValue(stats());
    render(<NegocioStatsDashboard orgId={7} canExport />);
    await screen.findByText("Resumen del periodo");
    expect(screen.getByText("Visualizaciones en días destacados").closest("dl")).toHaveTextContent("15");
    expect(screen.getByText(/también cuentan en «Visualizaciones»/)).toBeInTheDocument();
    expect(screen.getByText(/Cifras de las actividades de tu negocio/)).toBeInTheDocument();
  });

  it("con scope agenda pide las cifras de la agenda, con sus textos y sin días destacados", async () => {
    apiFetchMock.mockResolvedValue(stats());
    downloadMock.mockResolvedValue(undefined);
    render(<NegocioStatsDashboard orgId={7} canExport scope="agenda" />);
    await screen.findByText("Resumen del periodo");
    expect(String(apiFetchMock.mock.calls[0][0])).toContain("/api/panel/paraguas/7/actividades/stats/");
    expect(screen.getByText(/actividades de la agenda de tu ayuntamiento/)).toBeInTheDocument();
    expect(screen.queryByText("Visualizaciones en días destacados")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(downloadMock).toHaveBeenCalledWith(7, expect.anything(), "agenda"));
  });

  it("con scope agenda el vacío y el error hablan de la agenda", async () => {
    const { ApiError } = await import("@/lib/api/client");
    apiFetchMock.mockResolvedValueOnce({ ...stats({ events: 0, cancelled_events: 0, views: 0 }), series: [], top_events: [] });
    const first = render(<NegocioStatsDashboard orgId={7} canExport scope="agenda" />);
    expect(await screen.findByText(/Publica actividades en la agenda/)).toBeInTheDocument();
    first.unmount();
    apiFetchMock.mockRejectedValue(new ApiError(403, {}));
    render(<NegocioStatsDashboard orgId={8} canExport scope="agenda" />);
    expect(await screen.findByText("No tienes acceso a las cifras de la agenda.")).toBeInTheDocument();
  });
});
