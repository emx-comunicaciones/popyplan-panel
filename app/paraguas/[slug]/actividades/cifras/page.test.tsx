import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));
const dashboardMock = vi.hoisted(() => vi.fn());
vi.mock("@/components/negocio/NegocioStatsDashboard", () => ({
  NegocioStatsDashboard: (props: object) => {
    dashboardMock(props);
    return <p>cifras-agenda</p>;
  },
}));

import ParaguasCifrasPage, { generateMetadata } from "./page";

afterEach(() => {
  getServerSessionMock.mockReset();
  dashboardMock.mockReset();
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

describe("ParaguasCifrasPage", () => {
  it("no tiene violaciones de accesibilidad (axe)", async () => {
    mockSession("titular");
    const { container } = render(await ParaguasCifrasPage(params));
    expect(await axe(container)).toHaveNoViolations();
  });

  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Cifras de la agenda municipal");
  });

  it("monta las cifras de la agenda y deja exportar a quien tiene exportar_informes", async () => {
    mockSession("titular");
    render(await ParaguasCifrasPage(params));
    expect(screen.getByRole("heading", { name: "Cifras de la agenda" })).toBeInTheDocument();
    expect(dashboardMock).toHaveBeenCalledWith({ orgId: 7, canExport: true, scope: "agenda" });
    expect(screen.getByRole("link", { name: "Volver a la agenda" })).toHaveAttribute("href", "/paraguas/irun/actividades");
  });

  it("un analista ve las cifras y exporta, pero sin enlace a una agenda que no ve", async () => {
    mockSession("analista");
    render(await ParaguasCifrasPage(params));
    expect(dashboardMock).toHaveBeenCalledWith({ orgId: 7, canExport: true, scope: "agenda" });
    expect(screen.getByText("cifras-agenda")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Volver a la agenda" })).not.toBeInTheDocument();
  });

  it("un dinamizador no exporta (no tiene exportar_informes)", async () => {
    mockSession("dinamizador");
    render(await ParaguasCifrasPage(params));
    expect(dashboardMock).toHaveBeenCalledWith({ orgId: 7, canExport: false, scope: "agenda" });
  });

  it("sin sesión va al login y sin membresía a la raíz", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(ParaguasCifrasPage(params)).rejects.toMatchObject({ url: "/login" } satisfies Partial<NextRedirectSignal>);
    mockSession(null);
    await expect(ParaguasCifrasPage(params)).rejects.toMatchObject({ url: "/" } satisfies Partial<NextRedirectSignal>);
  });
});
