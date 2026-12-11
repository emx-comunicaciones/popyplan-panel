import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));
vi.mock("@/components/negocio/InvitarEquipo", () => ({
  InvitarEquipo: ({ orgId, variant }: { orgId: number; variant: string }) => <p>invitar-equipo {orgId} {variant}</p>,
}));
const equipoMock = vi.hoisted(() => vi.fn());
vi.mock("@/components/entidad/ConfiguracionPanel", () => ({
  Equipo: (props: object) => {
    equipoMock(props);
    return <p>equipo-lista</p>;
  },
}));

import ParaguasEquipoPage, { generateMetadata } from "./page";

afterEach(() => {
  getServerSessionMock.mockReset();
  equipoMock.mockReset();
});

function mockSession(role: string | null) {
  getServerSessionMock.mockResolvedValue({
    token: "t",
    me: buildMe({
      org_memberships:
        role === null
          ? []
          : [buildOrgMembership({ role, organization_slug: "irun", organization_id: 7, organization_type: "administracion" })],
    }),
    platformRole: { role: null },
  });
}

const params = { params: Promise.resolve({ slug: "irun" }) };

describe("ParaguasEquipoPage", () => {
  it("no tiene violaciones de accesibilidad (axe)", async () => {
    mockSession("titular");
    const { container } = render(await ParaguasEquipoPage(params));
    expect(await axe(container)).toHaveNoViolations();
  });

  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Equipo del ayuntamiento");
  });

  it("el titular invita con los roles del ayuntamiento y ve el equipo solo por invitación", async () => {
    mockSession("titular");
    render(await ParaguasEquipoPage(params));
    expect(screen.getByRole("heading", { name: "Equipo" })).toBeInTheDocument();
    expect(screen.getByText("invitar-equipo 7 administracion")).toBeInTheDocument();
    expect(equipoMock).toHaveBeenCalledWith(expect.objectContaining({ orgId: 7, inviteOnly: true }));
  });

  it("un moderador ve «Sin acceso»: el permiso es del titular", async () => {
    mockSession("moderador");
    render(await ParaguasEquipoPage(params));
    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
    expect(screen.queryByText("equipo-lista")).not.toBeInTheDocument();
  });

  it("sin sesión va al login y sin membresía a la raíz", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(ParaguasEquipoPage(params)).rejects.toMatchObject({ url: "/login" } satisfies Partial<NextRedirectSignal>);
    mockSession(null);
    await expect(ParaguasEquipoPage(params)).rejects.toMatchObject({ url: "/" } satisfies Partial<NextRedirectSignal>);
  });
});
