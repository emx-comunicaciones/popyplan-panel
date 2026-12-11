import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));

vi.mock("@/components/negocio/NegocioMarca", () => ({ NegocioMarca: () => <div>form-marca</div> }));

import NegocioMarcaPage, { generateMetadata } from "./page";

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

describe("NegocioMarcaPage", () => {
  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Marca y datos del negocio");
  });

  it("el titular ve el formulario de marca", async () => {
    mockSession("titular");
    render(await NegocioMarcaPage(params));
    expect(screen.getByRole("heading", { name: "Marca y datos" })).toBeInTheDocument();
    expect(screen.getByText("form-marca")).toBeInTheDocument();
  });

  it("un moderador ve «Sin acceso»", async () => {
    mockSession("moderador");
    render(await NegocioMarcaPage(params));
    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
    expect(screen.queryByText("form-marca")).not.toBeInTheDocument();
  });

  it("sin sesión redirige a /login", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(NegocioMarcaPage(params)).rejects.toEqual(
      expect.objectContaining({ url: "/login" } satisfies Partial<NextRedirectSignal>),
    );
  });

  it("sin membresía en ese slug redirige a /", async () => {
    mockSession("titular");
    await expect(NegocioMarcaPage({ ...params, params: Promise.resolve({ slug: "otro" }) })).rejects.toEqual(
      expect.objectContaining({ url: "/" } satisfies Partial<NextRedirectSignal>),
    );
  });

  it("una entidad que no es negocio da 404", async () => {
    mockSession("titular", "ong");
    await expect(NegocioMarcaPage(params)).rejects.toThrow();
  });
});
