import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";
import { AUTH } from "@/lib/api/endpoints";
import { render, screen, waitFor } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";
import { setSearchParams } from "@/test-utils/nextNavigationMock";

import RegistroPage, { generateMetadata } from "./page";

afterEach(() => apiFetchMock.mockReset());

async function fillForm(user: ReturnType<typeof userEvent.setup>, overrides: { birth?: string; repeat?: string } = {}) {
  await user.type(screen.getByLabelText("Nombre de usuario"), "ana_negocio");
  await user.type(screen.getByLabelText("Correo electrónico"), "ana@example.com");
  await user.type(screen.getByLabelText("Fecha de nacimiento"), overrides.birth ?? "1990-05-04");
  await user.type(screen.getByLabelText("Contraseña"), "una-clave-larga-9");
  await user.type(screen.getByLabelText("Repite la contraseña"), overrides.repeat ?? "una-clave-larga-9");
}

describe("RegistroPage", () => {
  it("expone el título vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Crear cuenta");
  });

  it("no tiene violaciones de accesibilidad (axe)", async () => {
    const { container } = render(<RegistroPage />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("pide lo mismo que el backend (usuario, correo, fecha ≥18, contraseña) y enlaza al login", () => {
    render(<RegistroPage />);
    expect(screen.getByLabelText("Fecha de nacimiento")).toBeRequired();
    expect(screen.getByText("Popyplan es solo para personas mayores de 18 años.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Inicia sesión" })).toHaveAttribute(
      "href",
      "/login?returnTo=%2Fnegocio%2Falta",
    );
  });

  it("el login enlazado respeta un returnTo seguro y descarta uno ajeno", () => {
    setSearchParams({ returnTo: "/cuenta/suscripcion" });
    const { unmount } = render(<RegistroPage />);
    expect(screen.getByRole("link", { name: "Inicia sesión" })).toHaveAttribute(
      "href",
      "/login?returnTo=%2Fcuenta%2Fsuscripcion",
    );
    unmount();
    setSearchParams({ returnTo: "https://otro.sitio" });
    render(<RegistroPage />);
    expect(screen.getByRole("link", { name: "Inicia sesión" })).toHaveAttribute(
      "href",
      "/login?returnTo=%2Fnegocio%2Falta",
    );
  });

  it("un menor de 18 no llega al backend", async () => {
    const user = userEvent.setup();
    render(<RegistroPage />);
    await fillForm(user, { birth: "2999-01-01" });
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

    expect(await screen.findByText("Tienes que ser mayor de 18 años.")).toBeInTheDocument();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("contraseñas distintas no llegan al backend", async () => {
    const user = userEvent.setup();
    render(<RegistroPage />);
    await fillForm(user, { repeat: "otra-distinta-1" });
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

    expect(await screen.findByText("Las contraseñas no coinciden.")).toBeInTheDocument();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("registra, pide el código de verificación, lo confirma y manda a iniciar sesión con vuelta al alta", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockResolvedValue({});
    render(<RegistroPage />);
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

    expect(await screen.findByRole("heading", { name: "Verifica tu correo" })).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith(AUTH.REGISTRATION, {
      method: "POST",
      body: {
        username: "ana_negocio",
        email: "ana@example.com",
        password1: "una-clave-larga-9",
        password2: "una-clave-larga-9",
        birth_date: "1990-05-04",
      },
    });
    expect(screen.getByText(/ana@example.com/)).toBeInTheDocument();

    await user.type(screen.getByLabelText("Código de verificación"), "123456");
    await user.click(screen.getByRole("button", { name: "Verificar correo" }));

    expect(await screen.findByRole("heading", { name: "Correo verificado" })).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith(AUTH.VERIFY_EMAIL, {
      method: "POST",
      body: { email: "ana@example.com", code: "123456" },
    });
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
      "href",
      "/login?returnTo=%2Fnegocio%2Falta",
    );
  });

  it("pinta los errores por campo del backend junto a su campo", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockRejectedValue(
      new ApiError(400, { username: ["Ya existe un usuario con ese nombre."], email: ["Correo ya registrado."] }),
    );
    render(<RegistroPage />);
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

    expect(await screen.findByText("Ya existe un usuario con ese nombre.")).toBeInTheDocument();
    expect(screen.getByText("Correo ya registrado.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre de usuario")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("heading", { name: "Popyplan · Crear cuenta" })).toBeInTheDocument();
  });

  it("un 400 sin campos pinta el detalle; el límite de intentos y un fallo genérico, su texto", async () => {
    const user = userEvent.setup();
    render(<RegistroPage />);
    await fillForm(user);

    apiFetchMock.mockRejectedValueOnce(new ApiError(400, { detail: "Registro cerrado." }));
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Registro cerrado.");

    apiFetchMock.mockRejectedValueOnce(new ApiError(400, {}));
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Revisa los datos: alguno no es válido."));

    apiFetchMock.mockRejectedValueOnce(new ApiError(429, {}));
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Demasiados intentos; espera un minuto."));

    apiFetchMock.mockRejectedValueOnce(new ApiError(500, {}));
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("No se pudo crear la cuenta."));
  });

  it("«ya tengo un código» pide también el correo, y un código malo muestra el mensaje del backend", async () => {
    const user = userEvent.setup();
    render(<RegistroPage />);
    await user.click(screen.getByRole("button", { name: "Ya tengo un código de verificación" }));

    await user.type(screen.getByLabelText("Correo electrónico"), "ana@example.com");
    await user.type(screen.getByLabelText("Código de verificación"), "000000");
    apiFetchMock.mockRejectedValueOnce(new ApiError(400, { success: false, message: "Código inválido." }));
    await user.click(screen.getByRole("button", { name: "Verificar correo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Código inválido.");

    apiFetchMock.mockRejectedValueOnce(new ApiError(400, {}));
    await user.click(screen.getByRole("button", { name: "Verificar correo" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("El código no es válido o ha caducado."));
  });

  it("reenvía el código y avisa sin revelar si el correo existe; un fallo se avisa", async () => {
    const user = userEvent.setup();
    render(<RegistroPage />);
    await user.click(screen.getByRole("button", { name: "Ya tengo un código de verificación" }));
    await user.type(screen.getByLabelText("Correo electrónico"), "ana@example.com");

    apiFetchMock.mockResolvedValueOnce({ success: true });
    await user.click(screen.getByRole("button", { name: "Reenviar el código" }));
    expect(await screen.findByText("Si el correo está registrado, te enviaremos un código nuevo.")).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith(AUTH.RESEND_VERIFICATION, {
      method: "POST",
      body: { email: "ana@example.com" },
    });

    apiFetchMock.mockRejectedValueOnce(new ApiError(500, {}));
    await user.click(screen.getByRole("button", { name: "Reenviar el código" }));
    expect(await screen.findByText("No se pudo reenviar el código. Inténtalo de nuevo.")).toBeInTheDocument();
  });
});
