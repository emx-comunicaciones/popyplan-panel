import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";

import { AgendaCalendarioSync } from "./AgendaCalendarioSync";

afterEach(() => apiFetchMock.mockReset());

const FEED = {
  url: "https://ayto.test/agenda.ics",
  active: true,
  last_run_at: "2026-12-09T06:00:00Z",
  last_status: "ok",
  last_summary: { created: 3, updated: 1, unchanged: 10, invalid: 0, ignored: 9, nota: "x" },
  consecutive_failures: 0,
};

function mockFeed(feed: unknown, others?: (path: string, options?: { method?: string; body?: unknown }) => unknown) {
  apiFetchMock.mockImplementation(async (path: string, options?: { method?: string; body?: unknown }) => {
    const handled = others?.(path, options);
    if (handled !== undefined) return handled;
    if (feed === null) throw new ApiError(404, {});
    return feed;
  });
}

describe("AgendaCalendarioSync", () => {
  it("sin calendario: solo el formulario de la dirección, accesible", async () => {
    mockFeed(null);
    const { container } = render(<AgendaCalendarioSync orgId={7} />);
    expect(await screen.findByRole("button", { name: "Guardar calendario" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Sincronizar ahora" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("guarda la dirección con PUT activa por defecto", async () => {
    const user = userEvent.setup();
    mockFeed(null, (_path, options) => (options?.method === "PUT" ? FEED : undefined));
    render(<AgendaCalendarioSync orgId={7} />);
    await user.type(await screen.findByLabelText("Dirección del calendario (https://…)"), "https://ayto.test/agenda.ics");
    await user.click(screen.getByRole("button", { name: "Guardar calendario" }));
    expect(await screen.findByRole("button", { name: "Sincronizar ahora" })).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith("/api/panel/paraguas/7/actividades/feed/", {
      method: "PUT",
      body: { url: "https://ayto.test/agenda.ics", active: true },
    });
  });

  it("una dirección sin https no se guarda y lo dice", async () => {
    const user = userEvent.setup();
    mockFeed(null);
    render(<AgendaCalendarioSync orgId={7} />);
    await user.type(await screen.findByLabelText("Dirección del calendario (https://…)"), "http://ayto.test/a.ics");
    expect(screen.getByRole("alert")).toHaveTextContent("https://");
    expect(screen.getByRole("button", { name: "Guardar calendario" })).toBeDisabled();
  });

  it("un 400 del backend (red privada) sale literal", async () => {
    const user = userEvent.setup();
    mockFeed(null, (_path, options) => {
      if (options?.method === "PUT") throw new ApiError(400, { url: ["La dirección apunta a una red privada."] });
    });
    render(<AgendaCalendarioSync orgId={7} />);
    await user.type(await screen.findByLabelText("Dirección del calendario (https://…)"), "https://10.0.0.1/a.ics");
    await user.click(screen.getByRole("button", { name: "Guardar calendario" }));
    expect(await screen.findByText("La dirección apunta a una red privada.")).toBeInTheDocument();
  });

  it("con calendario: último resultado con fecha, recuentos conocidos y activo", async () => {
    mockFeed(FEED);
    render(<AgendaCalendarioSync orgId={7} />);
    expect(await screen.findByDisplayValue(FEED.url)).toBeInTheDocument();
    expect(screen.getByText("Correcta")).toBeInTheDocument();
    expect(screen.getByText(/Última vez:/)).toBeInTheDocument();
    expect(screen.getByText(/Creadas:/)).toHaveTextContent("3");
    expect(screen.getByText(/Actualizadas:/)).toHaveTextContent("1");
    expect(screen.queryByText(/nota/)).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Sincronizar cada día" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar la nueva dirección" })).toBeDisabled();
  });

  it("cambiar la dirección guarda con el estado actual", async () => {
    const user = userEvent.setup();
    mockFeed(FEED, (_path, options) => (options?.method === "PUT" ? { ...FEED, url: "https://ayto.test/otra.ics" } : undefined));
    render(<AgendaCalendarioSync orgId={7} />);
    const field = await screen.findByDisplayValue(FEED.url);
    await user.clear(field);
    await user.type(field, "https://ayto.test/otra.ics");
    await user.click(screen.getByRole("button", { name: "Guardar la nueva dirección" }));
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith("/api/panel/paraguas/7/actividades/feed/", {
        method: "PUT",
        body: { url: "https://ayto.test/otra.ics", active: true },
      }),
    );
    expect(await screen.findByDisplayValue("https://ayto.test/otra.ics")).toBeInTheDocument();
  });

  it("desactivar y reactivar guarda al momento con la dirección guardada", async () => {
    const user = userEvent.setup();
    mockFeed(FEED, (_path, options) =>
      options?.method === "PUT" ? { ...FEED, active: (options.body as { active: boolean }).active } : undefined,
    );
    render(<AgendaCalendarioSync orgId={7} />);
    await user.click(await screen.findByRole("switch", { name: "Sincronizar cada día" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Sincronizar cada día" })).not.toBeChecked());
    expect(apiFetchMock).toHaveBeenCalledWith("/api/panel/paraguas/7/actividades/feed/", {
      method: "PUT",
      body: { url: FEED.url, active: false },
    });
    expect(screen.getByText(/desactivada/)).toBeInTheDocument();
  });

  it("un fallo al activar se dice", async () => {
    const user = userEvent.setup();
    mockFeed(FEED, (_path, options) => {
      if (options?.method === "PUT") throw new ApiError(500, {});
    });
    render(<AgendaCalendarioSync orgId={7} />);
    await user.click(await screen.findByRole("switch", { name: "Sincronizar cada día" }));
    expect(await screen.findByText("No hemos podido guardar el calendario.")).toBeInTheDocument();
  });

  it("sincroniza ahora y refleja el nuevo resultado", async () => {
    const user = userEvent.setup();
    const after = { ...FEED, last_summary: { created: 9 }, last_run_at: "2026-12-09T12:00:00Z" };
    mockFeed(FEED, (path, options) =>
      options?.method === "POST" && path.endsWith("/feed/sync/") ? { status: "ok", summary: { created: 9 }, feed: after } : undefined,
    );
    render(<AgendaCalendarioSync orgId={7} />);
    await user.click(await screen.findByRole("button", { name: "Sincronizar ahora" }));
    expect(await screen.findByText(/Sincronización terminada/)).toBeInTheDocument();
    expect(screen.getByText(/Creadas:/)).toHaveTextContent("9");
  });

  it("una sincronización con error del calendario (200 con status error) enseña el motivo literal", async () => {
    const user = userEvent.setup();
    const failed = { ...FEED, last_status: "error", last_summary: { error: "El calendario devolvió un 404." }, consecutive_failures: 1 };
    mockFeed(FEED, (_path, options) =>
      options?.method === "POST" ? { status: "error", summary: { error: "El calendario devolvió un 404." }, feed: failed } : undefined,
    );
    render(<AgendaCalendarioSync orgId={7} />);
    await user.click(await screen.findByRole("button", { name: "Sincronizar ahora" }));
    expect(await screen.findByText(/El calendario no se ha podido leer/)).toBeInTheDocument();
    expect(screen.getByText("El calendario devolvió un 404.")).toBeInTheDocument();
    expect(screen.getByText("Con error")).toBeInTheDocument();
    expect(screen.getByText(/1 fallo seguido de 3/)).toBeInTheDocument();
  });

  it("un fallo de la petición de sincronizar se dice", async () => {
    const user = userEvent.setup();
    mockFeed(FEED, (_path, options) => {
      if (options?.method === "POST") throw new ApiError(500, {});
    });
    render(<AgendaCalendarioSync orgId={7} />);
    await user.click(await screen.findByRole("button", { name: "Sincronizar ahora" }));
    expect(await screen.findByText("No hemos podido sincronizar el calendario.")).toBeInTheDocument();
  });

  it("tras 3 fallos seguidos avisa de que se desactivó", async () => {
    mockFeed({ ...FEED, active: false, last_status: "error", last_summary: null, consecutive_failures: 3 });
    render(<AgendaCalendarioSync orgId={7} />);
    expect(await screen.findByText(/se desactivó tras 3 fallos seguidos/)).toBeInTheDocument();
    expect(screen.getByText("Con error")).toBeInTheDocument();
  });

  it("sin ninguna ejecución dice que todavía no se ha sincronizado", async () => {
    mockFeed({ ...FEED, last_run_at: null, last_status: "", last_summary: null });
    render(<AgendaCalendarioSync orgId={7} />);
    expect(await screen.findByText("Todavía no se ha sincronizado.")).toBeInTheDocument();
  });

  it("borrar pide confirmación y deja el formulario vacío", async () => {
    const user = userEvent.setup();
    let deleted = false;
    apiFetchMock.mockImplementation(async (_path: string, options?: { method?: string }) => {
      if (options?.method === "DELETE") {
        deleted = true;
        return undefined;
      }
      if (deleted) throw new ApiError(404, {});
      return FEED;
    });
    render(<AgendaCalendarioSync orgId={7} />);
    await user.click(await screen.findByRole("button", { name: "Borrar calendario" }));
    expect(screen.getByText("¿Borrar el calendario?")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Borrar calendario" }).at(-1)!);
    await waitFor(() => expect(screen.queryByText("¿Borrar el calendario?")).not.toBeInTheDocument());
    expect(await screen.findByLabelText("Dirección del calendario (https://…)")).toHaveValue("");
  });

  it("un fallo al borrar se dice dentro del diálogo y cancelar lo cierra", async () => {
    const user = userEvent.setup();
    mockFeed(FEED, (_path, options) => {
      if (options?.method === "DELETE") throw new ApiError(500, {});
    });
    render(<AgendaCalendarioSync orgId={7} />);
    await user.click(await screen.findByRole("button", { name: "Borrar calendario" }));
    await user.click(screen.getAllByRole("button", { name: "Borrar calendario" }).at(-1)!);
    expect(await screen.findByText("No hemos podido borrar el calendario.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByText("¿Borrar el calendario?")).not.toBeInTheDocument();
  });

  it("un error de carga ofrece reintentar", async () => {
    apiFetchMock.mockRejectedValueOnce(new ApiError(403, {}));
    apiFetchMock.mockResolvedValue(FEED);
    render(<AgendaCalendarioSync orgId={7} />);
    expect(await screen.findByText("No hemos podido cargar el calendario")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByDisplayValue(FEED.url)).toBeInTheDocument();
  });

  it("un error de carga desconocido usa el texto de reserva", async () => {
    apiFetchMock.mockRejectedValue(new Error("red"));
    render(<AgendaCalendarioSync orgId={7} />);
    expect(await screen.findByText(/No se pudo cargar el calendario/)).toBeInTheDocument();
  });
});
