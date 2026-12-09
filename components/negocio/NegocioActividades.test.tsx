import { beforeEach, describe, expect, it, vi } from "vitest";

import { render } from "@/test-utils/render";

const tableMock = vi.hoisted(() => vi.fn(() => null));
const reviewMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useBusiness", () => ({ useBusinessReview: reviewMock }));
vi.mock("@/components/entidad/ActividadesTable", () => ({ ActividadesTable: tableMock }));

import { NegocioActividades } from "./NegocioActividades";

beforeEach(() => reviewMock.mockReturnValue({ status: "approved", reason: null, suspended: false, loading: false }));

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

  it("un negocio suspendido no ofrece publicar ni editar; la persona titular es quien lo comprueba", () => {
    reviewMock.mockReturnValue({ status: "suspended", reason: null, suspended: true, loading: false });
    tableMock.mockClear();
    render(<NegocioActividades orgId={1} slug="gym" canManage isOwner />);
    expect((tableMock.mock.calls[0] as unknown as [{ canManage: boolean }])[0].canManage).toBe(false);
    expect(reviewMock).toHaveBeenCalledWith(true);
  });

  it("negocio aprobado: gestiona; el resto del equipo no pide la revisión", () => {
    tableMock.mockClear();
    render(<NegocioActividades orgId={1} slug="gym" canManage />);
    expect((tableMock.mock.calls[0] as unknown as [{ canManage: boolean }])[0].canManage).toBe(true);
    expect(reviewMock).toHaveBeenCalledWith(false);
  });
});
