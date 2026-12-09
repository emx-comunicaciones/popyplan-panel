import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";
import { routerMock, setSearchParams } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";
import { buildPlatformRole } from "@/test-utils/fixtures/platformRole";
import { ApiError } from "@/lib/api/client";
import { notifySessionExpired, resetSessionEventsForTests } from "@/lib/auth/sessionEvents";

const loginMock = vi.hoisted(() => vi.fn());
// `applyAccountLanguage` (tarea 6 de i18n): por defecto resuelve `false`
// (sin idioma de cuenta que sincronizar), como el `buildMe()` por
// defecto trae `preferred_language: ""` — así el grueso de estos tests
// no tiene que preocuparse por ella; el test dedicado más abajo la
// hace resolver `true` para comprobar el `router.refresh()` de
// `LoginForm.tsx`.
const applyAccountLanguageMock = vi.hoisted(() => vi.fn().mockResolvedValue(false));
// Navegación de documento completa tras entrar (fix 2026-09-23): evita la
// carrera entre fijar el idioma de la cuenta y navegar. Ver
// `lib/navigation/hardNavigate.ts`.
const hardNavigateMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/navigation/hardNavigate", () => ({ hardNavigate: hardNavigateMock }));
vi.mock("@/hooks/useAuth", () => ({
  login: loginMock,
  applyAccountLanguage: applyAccountLanguageMock,
}));

import LoginPage, { generateMetadata } from "./page";

afterEach(() => {
  loginMock.mockReset();
  hardNavigateMock.mockReset();
  applyAccountLanguageMock.mockReset();
  applyAccountLanguageMock.mockResolvedValue(false);
  resetSessionEventsForTests();
});

describe("LoginPage", () => {
  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Iniciar sesión");
  });

  it("no tiene violaciones de accesibilidad (axe)", async () => {
    const { container } = render(<LoginPage />);

    expect(await axe(container)).toHaveNoViolations();
  });

  it("lleva el selector de idioma como <select> sobre el formulario", () => {
    // Desde la pasada de densidad (2026-09-20) el selector es un
    // `<select>` con etiqueta solo para lectores de pantalla, no tres
    // botones: sigue siendo el primer control tabulable de la pantalla
    // (ver `e2e/accesibilidad.spec.ts`).
    render(<LoginPage />);

    expect(screen.getByLabelText("Idioma").tagName).toBe("SELECT");
  });

  it("enlaza a crear una cuenta, sin destino si no lo hay", () => {
    render(<LoginPage />);

    expect(screen.getByRole("link", { name: "Crea una cuenta" })).toHaveAttribute("href", "/registro");
  });

  it("el enlace de crear cuenta recuerda el destino guardado (p. ej. el alta de negocio)", () => {
    setSearchParams({ returnTo: "/negocio/alta" });
    render(<LoginPage />);

    expect(screen.getByRole("link", { name: "Crea una cuenta" })).toHaveAttribute(
      "href",
      "/registro?returnTo=%2Fnegocio%2Falta",
    );
  });

  it("envía usuario y contraseña y redirige según el área tras el éxito", async () => {
    const user = userEvent.setup();
    loginMock.mockResolvedValue({
      accessToken: "token-1",
      user: buildMe({ org_memberships: [buildOrgMembership({ role: "titular", organization_slug: "alfaville" })] }),
      platformRole: buildPlatformRole(null),
    });

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "titular@alfaville.test");
    await user.type(screen.getByLabelText("Contraseña"), "correcta-1234");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(loginMock).toHaveBeenCalledWith("titular@alfaville.test", "correcta-1234");
    expect(applyAccountLanguageMock).toHaveBeenCalledWith(expect.objectContaining({ id: 42 }));
    expect(routerMock.refresh).not.toHaveBeenCalled();
    expect(hardNavigateMock).toHaveBeenCalledWith("/entidad/alfaville");
  });

  it("el idioma de la cuenta se aplica antes de navegar, sin refrescar (la navegación es completa)", async () => {
    const user = userEvent.setup();
    applyAccountLanguageMock.mockResolvedValueOnce(true);
    loginMock.mockResolvedValue({
      accessToken: "token-1",
      user: buildMe({
        preferred_language: "eu",
        org_memberships: [buildOrgMembership({ role: "titular", organization_slug: "alfaville" })],
      }),
      platformRole: buildPlatformRole(null),
    });

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "titular@alfaville.test");
    await user.type(screen.getByLabelText("Contraseña"), "correcta-1234");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(routerMock.refresh).not.toHaveBeenCalled();
    expect(hardNavigateMock).toHaveBeenCalledWith("/entidad/alfaville");
  });

  it("redirige a /plataforma cuando el área es plataforma", async () => {
    const user = userEvent.setup();
    loginMock.mockResolvedValue({
      accessToken: "token-1",
      user: buildMe({ org_memberships: [] }),
      platformRole: buildPlatformRole("superadmin"),
    });

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "admin@popyplan.test");
    await user.type(screen.getByLabelText("Contraseña"), "correcta-1234");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(hardNavigateMock).toHaveBeenCalledWith("/plataforma");
  });

  it("redirige a /paraguas/{slug} cuando el área es una entidad paraguas", async () => {
    const user = userEvent.setup();
    loginMock.mockResolvedValue({
      accessToken: "token-1",
      user: buildMe({
        org_memberships: [
          buildOrgMembership({
            role: "analista",
            organization_slug: "diputacion-demo",
            org_type: "administracion",
          }),
        ],
      }),
      platformRole: buildPlatformRole(null),
    });

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "analista@diputacion.test");
    await user.type(screen.getByLabelText("Contraseña"), "correcta-1234");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(hardNavigateMock).toHaveBeenCalledWith("/paraguas/diputacion-demo");
  });

  it("redirige a /elegir-entidad con varias entidades", async () => {
    const user = userEvent.setup();
    loginMock.mockResolvedValue({
      accessToken: "token-1",
      user: buildMe({
        org_memberships: [
          buildOrgMembership({ role: "titular", organization_slug: "alfaville" }),
          buildOrgMembership({ role: "moderador", organization_slug: "betaville" }),
        ],
      }),
      platformRole: buildPlatformRole(null),
    });

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "titular@varias.test");
    await user.type(screen.getByLabelText("Contraseña"), "correcta-1234");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(hardNavigateMock).toHaveBeenCalledWith("/elegir-entidad");
  });

  it("con returnTo válido vuelve al destino que pidió el middleware", async () => {
    const user = userEvent.setup();
    setSearchParams({ returnTo: "/entidad/alfaville/personas?page=3" });
    loginMock.mockResolvedValue({
      accessToken: "token-1",
      user: buildMe({
        org_memberships: [buildOrgMembership({ role: "titular", organization_slug: "alfaville" })],
      }),
      platformRole: buildPlatformRole(null),
    });

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "titular@alfaville.test");
    await user.type(screen.getByLabelText("Contraseña"), "correcta-1234");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(hardNavigateMock).toHaveBeenCalledWith("/entidad/alfaville/personas?page=3");
  });

  it("con un returnTo que apunta fuera del panel, ignora el destino y va al área", async () => {
    const user = userEvent.setup();
    setSearchParams({ returnTo: "//evil.example/entidad/alfaville" });
    loginMock.mockResolvedValue({
      accessToken: "token-1",
      user: buildMe({
        org_memberships: [buildOrgMembership({ role: "titular", organization_slug: "alfaville" })],
      }),
      platformRole: buildPlatformRole(null),
    });

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "titular@alfaville.test");
    await user.type(screen.getByLabelText("Contraseña"), "correcta-1234");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(hardNavigateMock).toHaveBeenCalledWith("/entidad/alfaville");
  });

  it("un error de servidor (500) muestra el mensaje genérico", async () => {
    const user = userEvent.setup();
    loginMock.mockRejectedValue(new ApiError(500, { detail: "boom" }));

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "titular@alfaville.test");
    await user.type(screen.getByLabelText("Contraseña"), "algo");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo iniciar sesión. Inténtalo de nuevo.",
    );
  });

  it("un error que no es de la API también muestra el mensaje genérico", async () => {
    const user = userEvent.setup();
    loginMock.mockRejectedValue(new Error("fallo de red"));

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "titular@alfaville.test");
    await user.type(screen.getByLabelText("Contraseña"), "algo");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo iniciar sesión. Inténtalo de nuevo.",
    );
  });

  it("credenciales incorrectas (400) muestran un error y no redirige", async () => {
    const user = userEvent.setup();
    loginMock.mockRejectedValue(new ApiError(400, { detail: "Credenciales inválidas" }));

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "titular@alfaville.test");
    await user.type(screen.getByLabelText("Contraseña"), "mala");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Usuario o contraseña incorrectos.");
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("demasiados intentos (429) muestra el mensaje de espera y no redirige", async () => {
    const user = userEvent.setup();
    loginMock.mockRejectedValue(new ApiError(429, { detail: "throttled" }));

    render(<LoginPage />);

    await user.type(screen.getByLabelText("Usuario o email"), "titular@alfaville.test");
    await user.type(screen.getByLabelText("Contraseña"), "correcta-1234");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Demasiados intentos; espera un minuto.",
    );
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("con un aviso de sesión caducada pendiente, lo pinta de entrada", async () => {
    notifySessionExpired();

    render(<LoginPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Tu sesión ha caducado.");
  });
});
