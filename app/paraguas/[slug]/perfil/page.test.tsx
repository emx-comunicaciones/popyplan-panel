import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));
vi.mock("@/components/paraguas/PerfilPublico", () => ({
  PerfilPublico: ({ orgId }: { orgId: number }) => <p>perfil-publico {orgId}</p>,
}));

import ParaguasPerfilPage, { generateMetadata } from "./page";

afterEach(() => getServerSessionMock.mockReset());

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

describe("ParaguasPerfilPage", () => {
  it("no tiene violaciones de accesibilidad (axe)", async () => {
    mockSession("titular");
    const { container } = render(await ParaguasPerfilPage(params));
    expect(await axe(container)).toHaveNoViolations();
  });

  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Perfil público del ayuntamiento");
  });

  it("el titular ve el perfil de su organización", async () => {
    mockSession("titular");
    render(await ParaguasPerfilPage(params));
    expect(screen.getByRole("heading", { name: "Perfil público" })).toBeInTheDocument();
    expect(screen.getByText("perfil-publico 7")).toBeInTheDocument();
  });

  it("un moderador ve «Sin acceso»: el permiso es del titular", async () => {
    mockSession("moderador");
    render(await ParaguasPerfilPage(params));
    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
    expect(screen.queryByText(/perfil-publico/)).not.toBeInTheDocument();
  });

  it("sin sesión va al login y sin membresía a la raíz", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(ParaguasPerfilPage(params)).rejects.toMatchObject({ url: "/login" } satisfies Partial<NextRedirectSignal>);
    mockSession(null);
    await expect(ParaguasPerfilPage(params)).rejects.toMatchObject({ url: "/" } satisfies Partial<NextRedirectSignal>);
  });
});
