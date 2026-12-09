import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));

vi.mock("@/components/entidad/ConfiguracionPanel", () => ({
  Equipo: ({ business }: { business?: boolean }) => <div>{business ? "equipo-lista-negocio" : "equipo-lista"}</div>,
}));
vi.mock("@/components/negocio/TransferirTitularidad", () => ({ TransferirTitularidad: () => <div>traspaso</div> }));
vi.mock("@/components/negocio/InvitarEquipo", () => ({ InvitarEquipo: () => <div>invitar-equipo</div> }));

import NegocioEquipoPage, { generateMetadata } from "./page";

afterEach(() => getServerSessionMock.mockReset());

function mockSession(role: string, type = "negocio") {
  getServerSessionMock.mockResolvedValue({
    token: "t",
    me: buildMe({
      org_memberships: [
        buildOrgMembership({ role, organization_slug: "gym", organization_id: 7, organization_type: type }),
      ],
    }),
    platformRole: { role: null },
  });
}

const params = { params: Promise.resolve({ slug: "gym" }) };

describe("NegocioEquipoPage", () => {
  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Equipo del negocio");
  });

  it("el titular ve el equipo y la invitación", async () => {
    mockSession("titular");
    render(await NegocioEquipoPage(params));
    expect(screen.getByRole("heading", { name: "Equipo" })).toBeInTheDocument();
    expect(screen.getByText("invitar-equipo")).toBeInTheDocument();
    expect(screen.getByText("equipo-lista-negocio")).toBeInTheDocument();
    expect(screen.getByText("traspaso")).toBeInTheDocument();
  });

  it("un moderador ve «Sin acceso»", async () => {
    mockSession("moderador");
    render(await NegocioEquipoPage(params));
    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
    expect(screen.queryByText("equipo-lista-negocio")).not.toBeInTheDocument();
    expect(screen.queryByText("traspaso")).not.toBeInTheDocument();
  });

  it("sin sesión redirige a /login", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(NegocioEquipoPage(params)).rejects.toEqual(
      expect.objectContaining({ url: "/login" } satisfies Partial<NextRedirectSignal>),
    );
  });

  it("sin membresía en ese slug redirige a /", async () => {
    mockSession("titular");
    await expect(NegocioEquipoPage({ ...params, params: Promise.resolve({ slug: "otro" }) })).rejects.toEqual(
      expect.objectContaining({ url: "/" } satisfies Partial<NextRedirectSignal>),
    );
  });

  it("una entidad que no es negocio da 404", async () => {
    mockSession("titular", "ong");
    await expect(NegocioEquipoPage(params)).rejects.toThrow();
  });
});
