import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { NextNotFoundSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));
vi.mock("@/components/negocio/NegocioMarca", () => ({ NegocioMarca: () => <p>form marca</p> }));
vi.mock("@/components/negocio/NegocioStatsDashboard", () => ({
  NegocioStatsDashboard: ({ canExport }: { canExport: boolean }) => <p>stats export={String(canExport)}</p>,
}));
vi.mock("@/components/cuenta/SubscriptionPanel", () => ({ SubscriptionPanel: () => <p>panel suscripcion</p> }));
vi.mock("@/components/negocio/InvitarEquipo", () => ({ InvitarEquipo: () => <p>invitar equipo</p> }));
vi.mock("@/components/entidad/ConfiguracionPanel", () => ({ Equipo: () => <p>equipo</p> }));

import EquipoPage from "./equipo/page";
import MarcaPage from "./marca/page";
import InicioPage from "./page";
import SuscripcionPage from "./suscripcion/page";

afterEach(() => getServerSessionMock.mockReset());

function session(type: string, role = "titular") {
  getServerSessionMock.mockResolvedValue({
    token: "t",
    me: buildMe({
      org_memberships: [
        buildOrgMembership({ role, organization_slug: "gym", organization_id: 3, organization_type: type, business_active: type === "negocio" ? true : null, business_plan: type === "negocio" ? "business" : null } as never),
      ],
    }),
    platformRole: { role: null },
  });
}

const params = { params: Promise.resolve({ slug: "gym" }) };

describe("páginas del área de negocio", () => {
  it("el titular de un negocio ve equipo, marca y suscripción", async () => {
    session("negocio");
    render(await EquipoPage(params));
    expect(screen.getByText("equipo")).toBeInTheDocument();
    expect(screen.getByText("invitar equipo")).toBeInTheDocument();
    render(await MarcaPage(params));
    expect(screen.getByText("form marca")).toBeInTheDocument();
    render(await SuscripcionPage({ ...params, searchParams: Promise.resolve({}) }));
    expect(screen.getByText("panel suscripcion")).toBeInTheDocument();
  });

  it("un moderador no gestiona equipo, marca ni suscripción: Sin acceso", async () => {
    session("negocio", "moderador");
    render(await EquipoPage(params));
    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
    expect(screen.queryByText("invitar equipo")).not.toBeInTheDocument();
  });

  it("en una asociación estas rutas no existen (404)", async () => {
    session("asociacion");
    await expect(EquipoPage(params)).rejects.toBeInstanceOf(NextNotFoundSignal);
    await expect(MarcaPage(params)).rejects.toBeInstanceOf(NextNotFoundSignal);
  });

  it("el inicio de un negocio son sus estadísticas; exporta el analista pero no el dinamizador", async () => {
    session("negocio", "analista");
    render(await InicioPage(params));
    expect(screen.getByText("stats export=true")).toBeInTheDocument();
    session("negocio", "dinamizador");
    render(await InicioPage(params));
    expect(screen.getByText("stats export=false")).toBeInTheDocument();
  });
});
