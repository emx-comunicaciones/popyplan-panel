import userEvent from "@testing-library/user-event";
import { act, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));
const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { CrmMailboxView } from "@/components/crm/CrmMailboxView";
import { ApiError } from "@/lib/api/client";
import type { CrmMailboxStatus, CrmMailMessage } from "@/lib/api/crmTypes";
import { axe } from "@/test-utils/axe";
import { requestedPaths } from "@/test-utils/fixtures/crm-c";
import { buildMe } from "@/test-utils/fixtures/me";
import { buildPlatformRole } from "@/test-utils/fixtures/platformRole";
import { render, screen, waitFor, within } from "@/test-utils/render";

import PlataformaComercialBuzonPage, { generateMetadata } from "./page";

const STATUS: CrmMailboxStatus = {
  configured: true,
  running: false,
  last_run_at: "2026-12-10T06:00:00Z",
  last_status: "ok",
  last_error: "",
  last_trigger: "schedule",
  counters: { fetched: 12, new: 5, matched: 3, unmatched: 2, bounces: 1, tasks: 2 },
  unmatched_count: 2,
};

function msg(overrides: Partial<CrmMailMessage> = {}): CrmMailMessage {
  return {
    id: 1,
    direction: "in",
    folder: "INBOX",
    from_email: "maria@donostia.eus",
    to_emails: "info@popyplan.com",
    subject: "Duda sobre la propuesta",
    sent_at: "2026-12-09T10:00:00Z",
    account: null,
    account_name: "",
    contact: null,
    contact_name: "",
    activity: null,
    summary: "",
    category: "reply",
    needs_reply: false,
    status: "unmatched",
    created_at: "2026-12-09T10:05:00Z",
    ...overrides,
  };
}

const IN_MSG = msg({ id: 1, needs_reply: true });
const OUT_MSG = msg({ id: 2, direction: "out", from_email: "info@popyplan.com", to_emails: "Ayuntamiento de Irun <irun@irun.eus>", subject: "Presentación de Popyplan", category: "outgoing" });
const MATCHED = msg({ id: 3, status: "matched", account: 7, account_name: "Ayuntamiento de Donostia", contact: 4, contact_name: "María Etxeberria", summary: "Quiere una demo.", category: "auto_reply" });

let status: CrmMailboxStatus;
let lists: Record<string, CrmMailMessage[]>;
let handler: (path: string, init?: { method?: string; body?: unknown }) => unknown;

function page(results: CrmMailMessage[], count = results.length) {
  return { count, next: null, previous: null, results };
}

beforeEach(() => {
  status = STATUS;
  lists = { unmatched: [IN_MSG, OUT_MSG], matched: [MATCHED], ignored: [] };
  handler = () => undefined;
  apiFetchMock.mockImplementation(async (path: string, init?: { method?: string; body?: unknown }) => {
    const custom = handler(path, init);
    if (custom !== undefined) return custom;
    if (path === "/api/crm/mailbox/") return status;
    if (path.startsWith("/api/crm/mailbox/messages/?")) {
      const st = new URL(path, "http://x").searchParams.get("status") ?? "";
      return page(lists[st] ?? []);
    }
    if (path.startsWith("/api/crm/accounts/")) {
      return page([{ id: 7, name: "Ayuntamiento de Donostia", place: null }] as never);
    }
    return {};
  });
});

afterEach(() => {
  getServerSessionMock.mockReset();
  apiFetchMock.mockReset();
  vi.useRealTimers();
});

function session(role: string | null) {
  return { token: "t", me: buildMe({ org_memberships: [] }), platformRole: buildPlatformRole(role as never) };
}

async function renderPage(role = "sales_lead") {
  getServerSessionMock.mockResolvedValue(session(role));
  return render(await PlataformaComercialBuzonPage());
}

const posts = () => apiFetchMock.mock.calls.filter((c) => c[1]?.method === "POST");

describe("Buzón comercial", () => {
  it("no tiene violaciones de accesibilidad (axe)", async () => {
    const { container } = await renderPage();
    await screen.findByText("Duda sobre la propuesta");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("tiene su título y sin sesión manda al login", async () => {
    expect((await generateMetadata()).title).toBe("Buzón");
    getServerSessionMock.mockResolvedValue(null);
    await expect(PlataformaComercialBuzonPage()).rejects.toThrow();
  });

  it("un rol sin CRM no entra", async () => {
    await renderPage("moderator");
    expect(screen.getByText(/El CRM comercial es solo para/)).toBeInTheDocument();
  });

  it("cabecera: última lectura, resultado y contadores en llano", async () => {
    await renderPage();
    expect(await screen.findByText(/Última lectura: .* \(automática\)\./)).toBeInTheDocument();
    expect(screen.getByText("Resultado: correcta.")).toBeInTheDocument();
    expect(screen.getByText("Correos revisados").nextSibling).toHaveTextContent("12");
    expect(screen.getByText("Ya conocidos").nextSibling).toHaveTextContent("0");
    expect(screen.getByText("Tareas creadas").nextSibling).toHaveTextContent("2");
  });

  it("arranca en «Sin asignar» con la cola, con aviso de «Pide respuesta» y categoría", async () => {
    await renderPage();
    expect(await screen.findByRole("button", { name: "Sin asignar (2)" })).toHaveAttribute("aria-pressed", "true");
    const list = await screen.findByRole("list", { name: "Correos del buzón" });
    expect(within(list).getByText("Pide respuesta")).toBeInTheDocument();
    expect(within(list).getByText("De maria@donostia.eus")).toBeInTheDocument();
    expect(within(list).getByText("Para Ayuntamiento de Irun <irun@irun.eus>")).toBeInTheDocument();
    expect(within(list).getByText("Enviado")).toBeInTheDocument();
    expect(requestedPaths(apiFetchMock)).toContain("/api/crm/mailbox/messages/?status=unmatched&page=1&page_size=25");
  });

  it("sin cola arranca en «En seguimiento»: enlaza a la ficha, resume y muestra el contacto", async () => {
    status = { ...STATUS, unmatched_count: 0 };
    await renderPage();
    const link = await screen.findByRole("link", { name: "Ayuntamiento de Donostia" });
    expect(link).toHaveAttribute("href", "/plataforma/comercial/entidades/7");
    expect(screen.getByText("Quiere una demo.")).toBeInTheDocument();
    expect(screen.getByText(/Contacto: María Etxeberria/)).toBeInTheDocument();
    expect(screen.getByText("Respuesta automática")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sin asignar" })).toHaveAttribute("aria-pressed", "false");
  });

  it("cambia de pestaña, filtra por dirección y enseña el vacío", async () => {
    const user = userEvent.setup();
    await renderPage();
    await screen.findByText("Duda sobre la propuesta");
    await user.click(screen.getByRole("button", { name: "Ignorados" }));
    expect(await screen.findByText("No hay correos ignorados.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "En seguimiento" }));
    await screen.findByText("Quiere una demo.");
    await user.selectOptions(screen.getByLabelText("Mostrar"), "out");
    await waitFor(() => expect(requestedPaths(apiFetchMock)).toContain("/api/crm/mailbox/messages/?status=matched&direction=out&page=1&page_size=25"));
    lists.unmatched = [];
    await user.click(screen.getByRole("button", { name: /Sin asignar/ }));
    expect(await screen.findByText("No hay correos sin asignar.")).toBeInTheDocument();
  });

  it("pagina la lista", async () => {
    status = { ...STATUS, unmatched_count: 0 };
    handler = (path) => (path.includes("status=matched") ? page([MATCHED], 60) : undefined);
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Siguiente" }));
    expect(requestedPaths(apiFetchMock).some((p) => p.includes("page=2"))).toBe(true);
    expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();
  });

  it("error al cargar la lista y el estado", async () => {
    handler = (path) => {
      if (path.startsWith("/api/crm/mailbox/messages/")) throw new ApiError(500, null);
      return undefined;
    };
    await renderPage();
    expect(await screen.findByText(/no se pudieron cargar los correos/)).toBeInTheDocument();
  });

  it("error al cargar el estado del buzón", async () => {
    handler = (path) => {
      if (path === "/api/crm/mailbox/") throw new ApiError(500, null);
      return undefined;
    };
    await renderPage();
    expect(await screen.findByText(/no se pudo cargar el estado del buzón/)).toBeInTheDocument();
  });

  it("sin conectar: estado vacío sobrio y ninguna lista ni botón", async () => {
    status = { ...STATUS, configured: false, last_run_at: null, last_status: null, last_trigger: null, counters: {}, unmatched_count: 0 };
    await renderPage();
    expect(await screen.findByText("El buzón no está conectado")).toBeInTheDocument();
    expect(screen.getByText(/Lo conecta el equipo técnico/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Leer ahora" })).not.toBeInTheDocument();
    expect(requestedPaths(apiFetchMock).some((p) => p.includes("/messages/"))).toBe(false);
    expect(document.body.textContent).not.toMatch(/próximamente|demo|pendiente/i);
  });

  it("nunca leído y con un error en la última pasada", async () => {
    status = { ...STATUS, last_run_at: null, last_status: null, last_trigger: null, unmatched_count: 0 };
    const { unmount } = await renderPage();
    expect(await screen.findByText("Todavía no se ha leído el buzón.")).toBeInTheDocument();
    unmount();
    status = { ...STATUS, last_status: "error", last_trigger: "manual", unmatched_count: 0 };
    await renderPage();
    expect(await screen.findByText(/Resultado: con un error/)).toBeInTheDocument();
    expect(screen.getByText(/\(a mano\)/)).toBeInTheDocument();
  });

  it("una pasada en marcha desactiva «Leer ahora»", async () => {
    status = { ...STATUS, running: true };
    await renderPage();
    expect(await screen.findByText("Leyendo el buzón ahora mismo…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leyendo…" })).toBeDisabled();
  });

  it("«Leer ahora» lanza la pasada y sondea hasta que acaba", async () => {
    let running = false;
    let last = STATUS.last_run_at;
    handler = (path, init) => {
      if (path === "/api/crm/mailbox/sync/" && init?.method === "POST") {
        running = true;
        return { queued: true };
      }
      if (path === "/api/crm/mailbox/") {
        const current = { ...STATUS, running, last_run_at: last };
        if (running) {
          running = false;
          last = "2026-12-10T09:00:00Z";
        }
        return current;
      }
      return undefined;
    };
    const user = userEvent.setup();
    getServerSessionMock.mockResolvedValue(session("sales_lead"));
    render(<CrmMailboxView canAct pollMs={15} />);
    await user.click(await screen.findByRole("button", { name: "Leer ahora" }));
    expect(await screen.findByText(/Lectura lanzada/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Última lectura: .*\(automática\)/)).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Leer ahora" })).toBeEnabled());
    expect(posts().map((c) => c[0])).toContain("/api/crm/mailbox/sync/");
  });

  it.each([
    [409, /Ahora no se puede/],
    [429, /Ya se lanzó una lectura a mano hace poco/],
    [403, /No tienes permiso/],
  ])("«Leer ahora» con un %i avisa con un mensaje claro", async (code, text) => {
    handler = (path, init) => {
      if (path === "/api/crm/mailbox/sync/" && init?.method === "POST") throw new ApiError(code, null);
      return undefined;
    };
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Leer ahora" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("un comercial lee, pero no ve «Sin asignar», «Leer ahora» ni acciones", async () => {
    await renderPage("sales");
    await screen.findByText("Quiere una demo.");
    expect(screen.queryByRole("button", { name: /Sin asignar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Leer ahora" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ignorar" })).not.toBeInTheDocument();
  });

  it("asigna un correo a una entidad recordando al remitente", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Asignar a una entidad: Duda sobre la propuesta" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Asignar" })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Entidad"), { target: { value: "Dono" } });
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Ayuntamiento de Donostia" })).toBeInTheDocument(), { timeout: 2000 });
    await user.click(within(dialog).getByRole("button", { name: "Ayuntamiento de Donostia" }));
    await user.click(within(dialog).getByLabelText("Recordar este remitente como contacto"));
    await user.click(within(dialog).getByRole("button", { name: "Asignar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const call = posts().find((c) => c[0] === "/api/crm/mailbox/messages/1/assign/");
    expect(call?.[1].body).toEqual({ account: 7, remember: true });
  });

  it("en un enviado la casilla habla del destinatario y un error se lee dentro del diálogo", async () => {
    handler = (path, init) => {
      if (path.endsWith("/assign/") && init?.method === "POST") throw new ApiError(409, { detail: "El correo ya estaba asignado." });
      return undefined;
    };
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Asignar a una entidad: Presentación de Popyplan" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Recordar al destinatario como contacto")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Entidad"), { target: { value: "Dono" } });
    await user.click(await within(dialog).findByRole("button", { name: "Ayuntamiento de Donostia" }, { timeout: 2000 }));
    await user.click(within(dialog).getByRole("button", { name: "Asignar" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("El correo ya estaba asignado.");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("ignora un correo tras confirmar; un fallo se lee en el diálogo", async () => {
    let fail = true;
    handler = (path, init) => {
      if (path.endsWith("/1/ignore/") && init?.method === "POST") {
        if (fail) throw new ApiError(403, null);
        return msg({ status: "ignored" });
      }
      return undefined;
    };
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Ignorar: Duda sobre la propuesta" }));
    let dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Ignorar" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("No tienes permiso");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    fail = false;
    await user.click(screen.getByRole("button", { name: "Ignorar: Duda sobre la propuesta" }));
    dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Ignorar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(posts().filter((c) => c[0].endsWith("/1/ignore/"))).toHaveLength(2);
  });

  it("crea entidades desde los enviados: solo los salientes se seleccionan, confirma y cuenta lo saltado", async () => {
    handler = (path, init) => {
      if (path === "/api/crm/mailbox/messages/create-accounts/" && init?.method === "POST") {
        return { created: [11], processed: 1, skipped: [{ id: 2, reason: "Sin destinatario válido" }, { id: 99, reason: "Ya tratado" }] };
      }
      return undefined;
    };
    const user = userEvent.setup();
    await renderPage();
    await screen.findByText("Presentación de Popyplan");
    expect(screen.queryByLabelText("Seleccionar el correo «Duda sobre la propuesta»")).not.toBeInTheDocument();
    const create = screen.getByRole("button", { name: "Crear entidades desde los enviados (0)" });
    expect(create).toBeDisabled();
    const box = screen.getByLabelText("Seleccionar el correo «Presentación de Popyplan»");
    await user.click(box);
    await user.click(box);
    await user.click(box);
    await user.click(screen.getByRole("button", { name: "Crear entidades desde los enviados (1)" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Se creará una entidad de ayuntamiento para el destinatario");
    await user.click(within(dialog).getByRole("button", { name: "Crear entidades" }));
    expect(await screen.findByText("Se ha creado 1 entidad.")).toBeInTheDocument();
    expect(screen.getByText("Se ha tratado 1 correo.")).toBeInTheDocument();
    expect(screen.getByText("Se han saltado 2 correos:")).toBeInTheDocument();
    expect(screen.getByText("Presentación de Popyplan: Sin destinatario válido")).toBeInTheDocument();
    expect(screen.getByText("(sin asunto): Ya tratado")).toBeInTheDocument();
    const call = posts().find((c) => c[0] === "/api/crm/mailbox/messages/create-accounts/");
    expect(call?.[1].body).toEqual({ ids: [2] });
    await user.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByText("Se ha creado 1 entidad.")).not.toBeInTheDocument();
  });

  it("crear entidades: un 403 se lee en el diálogo y cancelar no manda nada", async () => {
    handler = (path, init) => {
      if (path.endsWith("/create-accounts/") && init?.method === "POST") throw new ApiError(403, null);
      return undefined;
    };
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByLabelText("Seleccionar el correo «Presentación de Popyplan»"));
    await user.click(screen.getByRole("button", { name: "Crear entidades desde los enviados (1)" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Crear entidades" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("No tienes permiso");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("al cambiar de pestaña se olvida la selección", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByLabelText("Seleccionar el correo «Presentación de Popyplan»"));
    await user.click(screen.getByRole("button", { name: "En seguimiento" }));
    await screen.findByText("Quiere una demo.");
    await user.click(screen.getByRole("button", { name: /Sin asignar/ }));
    expect(await screen.findByRole("button", { name: "Crear entidades desde los enviados (0)" })).toBeDisabled();
    expect(screen.getByText("Marca correos enviados para crear sus entidades.")).toBeInTheDocument();
    await act(async () => {});
  });
});
