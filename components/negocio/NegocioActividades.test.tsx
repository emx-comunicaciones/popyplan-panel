import { describe, expect, it, vi } from "vitest";

import { render } from "@/test-utils/render";

const tableMock = vi.hoisted(() => vi.fn(() => null));
vi.mock("@/components/entidad/ActividadesTable", () => ({ ActividadesTable: tableMock }));

import { NegocioActividades } from "./NegocioActividades";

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
});
