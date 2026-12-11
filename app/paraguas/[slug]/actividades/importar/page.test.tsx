import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));
vi.mock("@/components/paraguas/AgendaImport", () => ({ AgendaImport: () => <p>agenda-import</p> }));
vi.mock("@/components/paraguas/AgendaCalendarioSync", () => ({
  AgendaCalendarioSync: ({ orgId }: { orgId: number }) => <p>calendario-sync {orgId}</p>,
}));

import ParaguasImportarPage, { generateMetadata } from "./page";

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

describe("ParaguasImportarPage", () => {
  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Importar agenda");
  });

  it("quien publica ve la importación y la sincronización del calendario", async () => {
    mockSession("dinamizador");
    render(await ParaguasImportarPage(params));
    expect(screen.getByRole("heading", { name: "Importar agenda" })).toBeInTheDocument();
    expect(screen.getByText("agenda-import")).toBeInTheDocument();
    expect(screen.getByText("calendario-sync 7")).toBeInTheDocument();
  });

  it("un analista no publica: «Sin acceso»", async () => {
    mockSession("analista");
    render(await ParaguasImportarPage(params));
    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
    expect(screen.queryByText("calendario-sync 7")).not.toBeInTheDocument();
  });

  it("sin sesión va al login y sin membresía a la raíz", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(ParaguasImportarPage(params)).rejects.toMatchObject({ url: "/login" } satisfies Partial<NextRedirectSignal>);
    mockSession(null);
    await expect(ParaguasImportarPage(params)).rejects.toMatchObject({ url: "/" } satisfies Partial<NextRedirectSignal>);
  });
});
