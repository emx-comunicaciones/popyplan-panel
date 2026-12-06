import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";
import { buildPlatformRole } from "@/test-utils/fixtures/platformRole";

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));

import CuentaLayout from "./layout";

afterEach(() => getServerSessionMock.mockReset());

describe("CuentaLayout", () => {
  it("sin sesión redirige al login", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(CuentaLayout({ children: <p>x</p> })).rejects.toEqual(new NextRedirectSignal("/login"));
  });

  it("una cuenta sin ningún rol entra y no ve «Volver al panel»", async () => {
    getServerSessionMock.mockResolvedValue({ token: "t", me: buildMe({ org_memberships: [] }), platformRole: buildPlatformRole(null) });
    render(await CuentaLayout({ children: <p>contenido</p> }));
    expect(screen.getByText("contenido")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Volver al panel" })).not.toBeInTheDocument();
  });

  it("una cuenta con rol de panel ve «Volver al panel»", async () => {
    getServerSessionMock.mockResolvedValue({
      token: "t",
      me: buildMe({ org_memberships: [buildOrgMembership({ role: "titular" })] }),
      platformRole: buildPlatformRole(null),
    });
    render(await CuentaLayout({ children: <p>contenido</p> }));
    expect(screen.getByRole("link", { name: "Volver al panel" })).toHaveAttribute("href", "/");
  });
});
