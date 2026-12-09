import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor, within } from "@/test-utils/render";
import { buildEntityInvitation } from "@/test-utils/fixtures/invitation";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";

import { InvitarEquipo } from "./InvitarEquipo";

afterEach(() => apiFetchMock.mockReset());

const TEAM = buildEntityInvitation({ id: 11, email: "ana@example.com", display_name: "Ana", team_role: "moderador" });
const NORMAL = buildEntityInvitation({ id: 12, email: "persona@example.com", display_name: "Persona" });
const TRANSFER = buildEntityInvitation({ id: 13, email: "nuevo@example.com", display_name: "Nuevo", team_role: "titular" });

function mockApi(extra: (path: string, options?: { method?: string; body?: unknown }) => unknown = () => undefined) {
  apiFetchMock.mockImplementation(async (path: string, options?: { method?: string; body?: unknown }) => {
    const custom = extra(path, options);
    if (custom instanceof Error) throw custom;
    if (custom !== undefined) return custom;
    if (path.includes("/invitations/?status=pending")) return [TEAM, NORMAL, TRANSFER];
    throw new Error(`inesperado ${path}`);
  });
}

describe("InvitarEquipo", () => {
  it("lista solo las invitaciones de equipo pendientes, con su rol", async () => {
    mockApi();
    render(<InvitarEquipo orgId={5} />);
    expect(await screen.findByText("Ana")).toBeInTheDocument();
    expect(within(screen.getByRole("list")).getByText("Administrador")).toBeInTheDocument();
    expect(screen.queryByText("Persona")).not.toBeInTheDocument();
    // El traspaso de titularidad tiene su propia tarjeta.
    expect(screen.queryByText("Nuevo")).not.toBeInTheDocument();
  });

  it("solo ofrece los tres roles de un negocio, con sus etiquetas", async () => {
    mockApi();
    render(<InvitarEquipo orgId={5} />);
    await screen.findByText("Ana");
    const options = within(screen.getByLabelText("Rol")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Administrador", "Publicador", "Solo estadísticas"]);
  });

  it("explica el rol elegido y manda email, nombre y team_role", async () => {
    mockApi((path, options) => (options?.method === "POST" ? TEAM : undefined));
    render(<InvitarEquipo orgId={5} />);
    await screen.findByText("Ana");
    await userEvent.selectOptions(screen.getByLabelText("Rol"), "analista");
    expect(screen.getByText("Solo ve las estadísticas del negocio.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Email"), "luis@example.com");
    await userEvent.type(screen.getByLabelText("Nombre (opcional)"), "Luis");
    await userEvent.click(screen.getByRole("button", { name: "Enviar invitación" }));
    await waitFor(() => expect(screen.getByText("Invitación enviada a luis@example.com.")).toBeInTheDocument());
    const post = apiFetchMock.mock.calls.find(([, o]) => o?.method === "POST");
    expect(post?.[0]).toBe("/api/organizations/5/invitations/");
    expect(post?.[1].body).toMatchObject({ email: "luis@example.com", display_name: "Luis", team_role: "analista" });
  });

  it("un 409 o 400 del backend se pinta literal", async () => {
    mockApi((path, options) =>
      options?.method === "POST" ? new ApiError(400, { detail: "Ya hay una invitación pendiente con otro rol." }) : undefined,
    );
    render(<InvitarEquipo orgId={5} />);
    await userEvent.type(await screen.findByLabelText("Email"), "ana@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Enviar invitación" }));
    expect(await screen.findByText("Ya hay una invitación pendiente con otro rol.")).toBeInTheDocument();
  });

  it("reenviar llama a /resend/ y revocar pide confirmación y usa DELETE", async () => {
    mockApi((path, options) => {
      if (path.endsWith("/resend/")) return TEAM;
      if (options?.method === "DELETE") return null;
      return undefined;
    });
    render(<InvitarEquipo orgId={5} />);
    await userEvent.click(await screen.findByRole("button", { name: "Reenviar la invitación a ana@example.com" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/api/organizations/5/invitations/11/resend/", { method: "POST" }));
    expect(await screen.findByText("Invitación reenviada.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Revocar la invitación a ana@example.com" }));
    expect(screen.getByText("¿Revocar la invitación?")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Revocar" }).at(-1) as HTMLElement);
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/api/organizations/5/invitations/11/", { method: "DELETE" }));
  });

  it("para un ayuntamiento cambia la introducción y la ayuda de cada rol, con los mismos tres roles", async () => {
    mockApi();
    render(<InvitarEquipo orgId={5} variant="administracion" />);
    await screen.findByText("Ana");
    expect(screen.getByText(/ayude con la agenda y el área del ayuntamiento/)).toBeInTheDocument();
    expect(screen.getByText(/Publica actividades en la agenda, las importa y sincroniza el calendario/)).toBeInTheDocument();
    const options = within(screen.getByLabelText("Rol")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Administrador", "Publicador", "Solo estadísticas"]);
    await userEvent.selectOptions(screen.getByLabelText("Rol"), "analista");
    expect(screen.getByText("Solo ve las cifras y los informes del área.")).toBeInTheDocument();
  });
});
