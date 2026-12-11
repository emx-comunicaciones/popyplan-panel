import type { ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import type { EntityEventRow } from "@/lib/api/types";

const tableMock = vi.hoisted(() => vi.fn<(props: unknown) => ReactNode>(() => null));
const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/components/entidad/ActividadesTable", () => ({ ActividadesTable: tableMock }));
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});
vi.mock("@/components/negocio/PlanesDestacados", () => ({
  PlanesDestacados: ({ returnedOrder }: { returnedOrder?: string | null }) => <p>planes-destacados {returnedOrder ?? "-"}</p>,
}));
vi.mock("@/components/negocio/DestacarDialog", () => ({
  DestacarDialog: ({ event }: { event: { title: string } | null }) => (event ? <p>destacar-dialogo {event.title}</p> : null),
}));

import { NegocioActividades } from "./NegocioActividades";

afterEach(() => {
  tableMock.mockReset();
  tableMock.mockImplementation(() => null);
  apiFetchMock.mockReset();
});

function audiencesFor(plan: string | null | undefined) {
  tableMock.mockClear();
  render(<NegocioActividades orgId={1} slug="gym" canManage plan={plan} />);
  return (tableMock.mock.calls[0] as unknown as [{ audiences: string[] }])[0].audiences;
}

describe("NegocioActividades", () => {
  it("solo el plan básico quita la comunidad", () => {
    expect(audiencesFor("business")).toEqual(["anyone"]);
  });

  it.each(["none", "business_plus", null, undefined])("plan %s ofrece la comunidad", (plan) => {
    expect(audiencesFor(plan)).toEqual(["anyone", "community"]);
  });

  it("un negocio suspendido (lo sabe todo el equipo) no ofrece publicar ni editar", () => {
    tableMock.mockClear();
    render(<NegocioActividades orgId={1} slug="gym" canManage suspended />);
    expect((tableMock.mock.calls[0] as unknown as [{ canManage: boolean }])[0].canManage).toBe(false);
  });

  it("negocio aprobado: gestiona", () => {
    tableMock.mockClear();
    render(<NegocioActividades orgId={1} slug="gym" canManage />);
    expect((tableMock.mock.calls[0] as unknown as [{ canManage: boolean }])[0].canManage).toBe(true);
  });

  describe("plan destacado", () => {
    const FUTURE = new Date(Date.now() + 7 * 86400000).toISOString();
    const PAST = new Date(Date.now() - 86400000).toISOString();
    const rows = [
      { id: "futuro", title: "Plan futuro", starts_at: FUTURE, status: "scheduled", audience: "anyone" },
      { id: "pasado", title: "Plan pasado", starts_at: PAST, status: "scheduled", audience: "anyone" },
      { id: "cancelado", title: "Plan cancelado", starts_at: FUTURE, status: "cancelled", audience: "anyone" },
      { id: "comunidad", title: "Plan de comunidad", starts_at: FUTURE, status: "scheduled", audience: "community" },
      { id: "ya", title: "Plan ya destacado", starts_at: FUTURE, status: "scheduled", audience: "anyone" },
      { id: "pendiente", title: "Plan con pago pendiente", starts_at: FUTURE, status: "scheduled", audience: "anyone" },
    ] as EntityEventRow[];

    function mockTableWithRows() {
      tableMock.mockImplementation((props: unknown) => (
        <ul>
          {rows.map((row) => (
            <li key={row.id}>{(props as { renderRowAction?: (event: EntityEventRow) => ReactNode }).renderRowAction?.(row)}</li>
          ))}
        </ul>
      ));
    }

    it("la persona titular de un negocio aprobado ve «Destacar» solo en planes futuros, programados y abiertos que no lo están ya", async () => {
      apiFetchMock.mockResolvedValue([
        { id: 1, event: "ya", status: "active" },
        { id: 2, event: "pendiente", status: "pending" },
      ]);
      mockTableWithRows();
      render(<NegocioActividades orgId={7} slug="gym" canManage canPromote />);
      expect(await screen.findByText("Destacado")).toBeInTheDocument();
      const buttons = screen.getAllByRole("button", { name: /^Destacar el plan/ });
      expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
        "Destacar el plan «Plan futuro»",
        "Destacar el plan «Plan con pago pendiente»",
      ]);
      expect(screen.getByText("planes-destacados -")).toBeInTheDocument();
    });

    it("pulsar «Destacar» abre el diálogo con ese plan", async () => {
      apiFetchMock.mockResolvedValue([]);
      mockTableWithRows();
      render(<NegocioActividades orgId={7} slug="gym" canManage canPromote />);
      await userEvent.click((await screen.findAllByRole("button", { name: "Destacar el plan «Plan futuro»" }))[0]);
      expect(screen.getByText("destacar-dialogo Plan futuro")).toBeInTheDocument();
    });

    it("pasa el pedido de vuelta del banco a la lista de planes destacados", async () => {
      apiFetchMock.mockResolvedValue([]);
      render(<NegocioActividades orgId={7} slug="gym" canManage canPromote returnedOrder="2612AAAA0001" />);
      expect(await screen.findByText("planes-destacados 2612AAAA0001")).toBeInTheDocument();
    });

    it("sin ser titular de un negocio aprobado no hay «Destacar» ni lista ni petición", () => {
      mockTableWithRows();
      render(<NegocioActividades orgId={7} slug="gym" canManage />);
      expect(screen.queryByRole("button", { name: /Destacar/ })).not.toBeInTheDocument();
      expect(screen.queryByText(/planes-destacados/)).not.toBeInTheDocument();
      expect((tableMock.mock.calls[0] as unknown as [{ renderRowAction?: unknown }])[0].renderRowAction).toBeUndefined();
      expect(apiFetchMock).not.toHaveBeenCalled();
    });

    it("con el negocio pendiente de aprobar explica por qué no puede destacar", () => {
      render(<NegocioActividades orgId={7} slug="gym" canManage awaitingApproval />);
      expect(screen.getByRole("status")).toHaveTextContent("Podrás destacar planes cuando la plataforma apruebe tu negocio.");
    });
  });
});
