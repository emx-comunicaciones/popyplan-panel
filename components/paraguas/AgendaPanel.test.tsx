import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { AgendaPanel } from "./AgendaPanel";

afterEach(() => apiFetchMock.mockReset());

const ROW = {
  id: "e1", title: "Feria del libro", starts_at: "2027-01-10T10:00:00+01:00", status: "scheduled",
  registration_mode: "info", capacity: null, seats_taken: 0, place: { name: "Tolosa" },
};
const SIGNUP = { ...ROW, id: "e2", title: "Taller", registration_mode: "signup", capacity: 20, seats_taken: 5 };

function page(results: unknown[], next: string | null = null) {
  return { count: results.length, next, previous: null, results };
}

describe("AgendaPanel", () => {
  it("lista con tipo informativa / con inscripción y enlace a importar", async () => {
    apiFetchMock.mockResolvedValue(page([ROW, SIGNUP]));
    render(<AgendaPanel orgId={9} slug="ayto" />);
    expect(await screen.findByText("Feria del libro")).toBeInTheDocument();
    expect(screen.getByText("Informativa")).toBeInTheDocument();
    expect(screen.getByText("Con inscripción: 5 de 20")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Importar agenda" })).toHaveAttribute("href", "/paraguas/ayto/actividades/importar");
    expect(screen.getByRole("link", { name: "Cifras" })).toHaveAttribute("href", "/paraguas/ayto/actividades/cifras");
    expect(screen.getByText("2 actividades")).toBeInTheDocument();
  });

  it("filtrar por estado vuelve a pedir con status", async () => {
    apiFetchMock.mockResolvedValue(page([ROW]));
    render(<AgendaPanel orgId={9} slug="ayto" />);
    await screen.findByText("Feria del libro");
    await userEvent.selectOptions(screen.getByLabelText("Estado"), "cancelled");
    await waitFor(() => expect(apiFetchMock.mock.calls.some(([u]) => String(u).includes("status=cancelled"))).toBe(true));
  });

  it("cancelar pide confirmación y usa DELETE", async () => {
    apiFetchMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (options?.method === "DELETE") return undefined;
      return page([ROW]);
    });
    render(<AgendaPanel orgId={9} slug="ayto" />);
    await screen.findByText("Feria del libro");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByText("¿Cancelar la actividad?")).toBeInTheDocument();
    const confirm = screen.getAllByRole("button", { name: "Cancelar" }).at(-1) as HTMLElement;
    await userEvent.click(confirm);
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith("/api/panel/paraguas/9/actividades/e1/", { method: "DELETE" }),
    );
  });

  it("vacío y error se dicen", async () => {
    apiFetchMock.mockResolvedValueOnce(page([]));
    const { unmount } = render(<AgendaPanel orgId={9} slug="ayto" />);
    expect(await screen.findByText("No hay actividades con estos filtros")).toBeInTheDocument();
    unmount();
    const { ApiError } = await import("@/lib/api/client");
    apiFetchMock.mockRejectedValueOnce(new ApiError(403, { detail: "Solo administraciones." }));
    render(<AgendaPanel orgId={9} slug="ayto" />);
    expect(await screen.findByText("No hemos podido cargar la agenda")).toBeInTheDocument();
    expect(screen.getByText("Solo administraciones.")).toBeInTheDocument();
  });
});
