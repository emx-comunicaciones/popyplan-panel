import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));

import { ApiError } from "@/lib/api/client";
import { act, fireEvent, render, screen, waitFor, within } from "@/test-utils/render";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test-utils/axe";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe } from "@/test-utils/fixtures/me";
import { buildPlatformRole } from "@/test-utils/fixtures/platformRole";
import { buildPlatformBusiness } from "@/test-utils/fixtures/platformBusiness";

import PlataformaNegociosPage, { generateMetadata } from "./page";

afterEach(() => {
  vi.useRealTimers();
  getServerSessionMock.mockReset();
  apiFetchMock.mockReset();
});

const PENDING = buildPlatformBusiness({ id: 11, name: "Gym Norte", business_review: "pending" });
const APPROVED = buildPlatformBusiness({ id: 12, name: "Café Sur", slug: "cafe-sur", business_review: "approved", business_category: "food", plan: "business", titular: null, place: null });
const SUSPENDED = buildPlatformBusiness({ id: 13, name: "Falso SL", slug: "falso", business_review: "suspended", active: false, plan: "none" });

function mockList(results = [PENDING, APPROVED, SUSPENDED], extra: (path: string, options?: { method?: string; body?: unknown }) => unknown = () => undefined) {
  apiFetchMock.mockImplementation(async (path: string, options?: { method?: string; body?: unknown }) => {
    const custom = extra(path, options);
    if (custom instanceof Error) throw custom;
    if (custom !== undefined) return custom;
    return { count: results.length, next: null, previous: null, results };
  });
}

async function renderPage(role: string | null = "moderator") {
  getServerSessionMock.mockResolvedValue({
    token: "t",
    me: buildMe({ org_memberships: [] }),
    platformRole: buildPlatformRole(role),
  });
  return render(await PlataformaNegociosPage());
}

describe("PlataformaNegociosPage", () => {
  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Negocios");
  });

  it("no tiene violaciones de accesibilidad (axe), tampoco con el diálogo de suspender abierto", async () => {
    mockList();
    const { container } = await renderPage();
    await screen.findByText("Gym Norte");
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole("button", { name: "Suspender el negocio Gym Norte" }));
    expect(await axe(container)).toHaveNoViolations();
  });

  it("lista los negocios con su revisión, y solo ofrece las acciones que cambian algo", async () => {
    mockList();
    await renderPage();
    const rows = (await screen.findAllByRole("row")).slice(1);
    expect(within(rows[0]).getByText("Por revisar")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Deportivos")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Ana")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Activa: Negocio con comunidades")).toBeInTheDocument();
    expect(within(rows[0]).getByRole("button", { name: "Aprobar el negocio Gym Norte" })).toBeInTheDocument();
    expect(within(rows[0]).getByRole("button", { name: "Suspender el negocio Gym Norte" })).toBeInTheDocument();
    // Aprobado: solo suspender. Suspendido: solo aprobar, e inactivo.
    expect(within(rows[1]).queryByRole("button", { name: /Aprobar/ })).not.toBeInTheDocument();
    expect(within(rows[1]).getByRole("button", { name: /Suspender/ })).toBeInTheDocument();
    expect(within(rows[2]).getByText("Suspendido")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Inactiva")).toBeInTheDocument();
    expect(within(rows[2]).queryByRole("button", { name: /Suspender/ })).not.toBeInTheDocument();
    expect(screen.getByText("3 negocios")).toBeInTheDocument();
  });

  it("aprueba con confirmación y sin motivo", async () => {
    const user = userEvent.setup();
    mockList([PENDING], (_path, options) => (options?.method === "POST" ? { ...PENDING, business_review: "approved" } : undefined));
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Aprobar el negocio Gym Norte" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("¿Aprobar Gym Norte?")).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Motivo/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Aprobar" }));
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith("/api/panel/plataforma/negocios/11/review/", {
        method: "POST",
        body: { status: "approved" },
      }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("suspender exige el motivo: sin él no viaja nada; con él, sí", async () => {
    const user = userEvent.setup();
    mockList([PENDING], (_path, options) => (options?.method === "POST" ? { ...PENDING, business_review: "suspended" } : undefined));
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Suspender el negocio Gym Norte" }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Suspender" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Escribe el motivo de la suspensión.");
    expect(apiFetchMock.mock.calls.some(([, o]) => o?.method === "POST")).toBe(false);

    await user.type(within(dialog).getByLabelText("Motivo (obligatorio)"), "  Se hace pasar por otra marca ");
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Suspender" }));
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith("/api/panel/plataforma/negocios/11/review/", {
        method: "POST",
        body: { status: "suspended", reason: "Se hace pasar por otra marca" },
      }),
    );
  });

  it("el error del backend sale literal dentro del diálogo, que sigue abierto; cancelar lo cierra", async () => {
    const user = userEvent.setup();
    mockList([PENDING], (_path, options) => (options?.method === "POST" ? new ApiError(400, { detail: "Estado no válido." }) : undefined));
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Aprobar el negocio Gym Norte" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Aprobar" }));
    expect(await within(screen.getByRole("alertdialog")).findByText("Estado no válido.")).toBeInTheDocument();

    mockList([PENDING], (_path, options) => (options?.method === "POST" ? new ApiError(500, {}) : undefined));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Aprobar" }));
    expect(await within(screen.getByRole("alertdialog")).findByText("No se pudo cambiar la revisión del negocio.")).toBeInTheDocument();

    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("filtra por revisión desde la página 1", async () => {
    mockList();
    await renderPage();
    await screen.findByText("Gym Norte");
    await userEvent.selectOptions(screen.getByLabelText("Revisión"), "suspended");
    await waitFor(() => expect(apiFetchMock).toHaveBeenLastCalledWith("/api/panel/plataforma/negocios/?review=suspended"));
  });

  it("la búsqueda va con retardo y vuelve a la página 1; la paginación avanza y retrocede", async () => {
    apiFetchMock.mockImplementation(async (path: string) => ({
      count: 120,
      next: path.includes("page=2") ? null : "http://x/?page=2",
      previous: path.includes("page=2") ? "http://x/" : null,
      results: [PENDING],
    }));
    await renderPage();
    await waitFor(() => expect(screen.getByText("Gym Norte")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenLastCalledWith("/api/panel/plataforma/negocios/?page=2"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Anterior" })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: "Anterior" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenLastCalledWith("/api/panel/plataforma/negocios/"));
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenLastCalledWith("/api/panel/plataforma/negocios/?page=2"));

    vi.useFakeTimers();
    fireEvent.change(screen.getByLabelText("Buscar por nombre o CIF"), { target: { value: "gym" } });
    expect(apiFetchMock.mock.calls.at(-1)?.[0]).toBe("/api/panel/plataforma/negocios/?page=2");
    act(() => {
      vi.advanceTimersByTime(300);
    });
    vi.useRealTimers();
    await waitFor(() => expect(apiFetchMock).toHaveBeenLastCalledWith("/api/panel/plataforma/negocios/?q=gym"));
  });

  it("estados: cargando, vacío y error", async () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));
    const first = await renderPage();
    expect(screen.getByText("Cargando negocios…")).toBeInTheDocument();
    first.unmount();

    mockList([]);
    const second = await renderPage();
    expect(await screen.findByText("No hay negocios con ese filtro")).toBeInTheDocument();
    second.unmount();

    apiFetchMock.mockRejectedValue(new ApiError(500, {}));
    await renderPage();
    expect(await screen.findByText("No se pudieron cargar los negocios")).toBeInTheDocument();
  });

  it("verificación y moderación entran; soporte y comerciales ven «Sin acceso»", async () => {
    mockList();
    await renderPage("verifier");
    expect(await screen.findByText("Gym Norte")).toBeInTheDocument();
    for (const role of ["support", "sales"]) {
      apiFetchMock.mockClear();
      const { unmount } = await renderPage(role);
      expect(screen.getByText("Sin acceso")).toBeInTheDocument();
      expect(apiFetchMock).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("sin sesión redirige a /login; sin rol de plataforma, a /", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(PlataformaNegociosPage()).rejects.toEqual(
      expect.objectContaining({ url: "/login" } satisfies Partial<NextRedirectSignal>),
    );
    getServerSessionMock.mockResolvedValue({ token: "t", me: buildMe({ org_memberships: [] }), platformRole: buildPlatformRole(null) });
    await expect(PlataformaNegociosPage()).rejects.toEqual(
      expect.objectContaining({ url: "/" } satisfies Partial<NextRedirectSignal>),
    );
  });
});
