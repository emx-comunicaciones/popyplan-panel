import { describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";

const pathnameMock = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async () => {
  const actual = await vi.importActual<typeof import("next/navigation")>("next/navigation");
  return { ...actual, usePathname: pathnameMock };
});

import { NegocioRouteGuard } from "./NegocioRouteGuard";

const ALLOWED = ["inicio", "actividades"];

describe("NegocioRouteGuard", () => {
  it("deja pasar el inicio y las secciones del menú", () => {
    pathnameMock.mockReturnValue("/entidad/gym");
    const { unmount } = render(<NegocioRouteGuard allowed={ALLOWED} slug="gym"><p>contenido</p></NegocioRouteGuard>);
    expect(screen.getByText("contenido")).toBeInTheDocument();
    unmount();
    pathnameMock.mockReturnValue("/entidad/gym/actividades");
    render(<NegocioRouteGuard allowed={ALLOWED} slug="gym"><p>contenido</p></NegocioRouteGuard>);
    expect(screen.getByText("contenido")).toBeInTheDocument();
  });

  it.each(["guardia", "familias", "programas", "reportes"])("/%s es «Sin acceso» en un negocio", (section) => {
    pathnameMock.mockReturnValue(`/entidad/gym/${section}`);
    render(<NegocioRouteGuard allowed={ALLOWED} slug="gym"><p>contenido</p></NegocioRouteGuard>);
    expect(screen.queryByText("contenido")).not.toBeInTheDocument();
    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
  });
});
