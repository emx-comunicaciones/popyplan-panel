import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));

const panelMock = vi.hoisted(() => vi.fn());
vi.mock("@/components/cuenta/SubscriptionPanel", () => ({
  SubscriptionPanel: (props: { initialPlan: string | null }) => {
    panelMock(props);
    return <div>panel-suscripcion</div>;
  },
}));

vi.mock("@/components/negocio/DatosFiscales", () => ({ DatosFiscales: () => <div>datos-fiscales</div> }));
vi.mock("@/components/negocio/CobrosYFacturas", () => ({ CobrosYFacturas: () => <div>cobros-y-facturas</div> }));

import NegocioSuscripcionPage, { generateMetadata } from "./page";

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

const params = { params: Promise.resolve({ slug: "gym" }), searchParams: Promise.resolve({ plan: "business_plus" }) };

describe("NegocioSuscripcionPage", () => {
  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Suscripción del negocio");
  });

  it("el titular ve el panel con el plan de la URL", async () => {
    mockSession("titular");
    render(await NegocioSuscripcionPage(params));
    expect(screen.getByRole("heading", { name: "Suscripción" })).toBeInTheDocument();
    expect(screen.getByText("panel-suscripcion")).toBeInTheDocument();
    expect(panelMock).toHaveBeenLastCalledWith({ initialPlan: "business_plus" });
    expect(screen.getByText("datos-fiscales")).toBeInTheDocument();
    expect(screen.getByText("cobros-y-facturas")).toBeInTheDocument();
  });

  it("un moderador ve «Sin acceso»", async () => {
    mockSession("moderador");
    render(await NegocioSuscripcionPage(params));
    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
    expect(screen.queryByText("panel-suscripcion")).not.toBeInTheDocument();
    expect(screen.queryByText("datos-fiscales")).not.toBeInTheDocument();
    expect(screen.queryByText("cobros-y-facturas")).not.toBeInTheDocument();
  });

  it("sin sesión redirige a /login", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(NegocioSuscripcionPage(params)).rejects.toEqual(
      expect.objectContaining({ url: "/login" } satisfies Partial<NextRedirectSignal>),
    );
  });

  it("sin membresía en ese slug redirige a /", async () => {
    mockSession("titular");
    await expect(NegocioSuscripcionPage({ ...params, params: Promise.resolve({ slug: "otro" }) })).rejects.toEqual(
      expect.objectContaining({ url: "/" } satisfies Partial<NextRedirectSignal>),
    );
  });

  it("una entidad que no es negocio da 404", async () => {
    mockSession("titular", "ong");
    await expect(NegocioSuscripcionPage(params)).rejects.toThrow();
  });
});
