import userEvent from "@testing-library/user-event";
import { fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";

import { PerfilPublico } from "./PerfilPublico";

afterEach(() => apiFetchMock.mockReset());

const PROFILE = {
  id: 7,
  name: "Ayuntamiento de Irun",
  slug: "irun",
  description: "Agenda de Irun",
  logo: null,
  primary_color: "#112233",
  secondary_color: "#445566",
  website: "https://irun.test",
  contact_email: "info@irun.test",
  listed_in_directory: true,
  public_description: "Todo Irun",
  public_website: "https://irun.test/agenda",
  public_email: "agenda@irun.test",
  public_phone: "943000000",
};

function mockBackend(patch?: (body: unknown) => unknown) {
  apiFetchMock.mockImplementation(async (_path: string, options?: { method?: string; body?: unknown }) =>
    options?.method === "PATCH" ? (patch ? patch(options.body) : PROFILE) : PROFILE,
  );
}

describe("PerfilPublico", () => {
  it("enseña el perfil actual en dos bloques y es accesible", async () => {
    mockBackend();
    const { container } = render(<PerfilPublico orgId={7} />);
    expect(await screen.findByLabelText("Descripción")).toHaveValue("Agenda de Irun");
    expect(screen.getByLabelText("Web")).toHaveValue("https://irun.test");
    expect(screen.getByLabelText("Correo de contacto")).toHaveValue("info@irun.test");
    expect(screen.getByRole("switch", { name: "Aparecer en el directorio del municipio" })).toBeChecked();
    expect(screen.getByLabelText("Descripción pública")).toHaveValue("Todo Irun");
    expect(screen.getByLabelText("Teléfono público")).toHaveValue("943000000");
    expect(screen.getByRole("button", { name: "Guardar perfil" })).toBeDisabled();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("guarda solo los campos que cambiaron", async () => {
    const user = userEvent.setup();
    mockBackend((body) => ({ ...PROFILE, ...(body as object) }));
    render(<PerfilPublico orgId={7} />);
    const field = await screen.findByLabelText("Descripción pública");
    await user.clear(field);
    await user.type(field, " Nueva ");
    await user.click(screen.getByRole("switch", { name: "Aparecer en el directorio del municipio" }));
    await user.click(screen.getByRole("button", { name: "Guardar perfil" }));
    expect(await screen.findByText("Perfil guardado.")).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith("/api/panel/paraguas/7/perfil/", {
      method: "PATCH",
      body: { public_description: "Nueva", listed_in_directory: false },
    });
    expect(screen.getByRole("button", { name: "Guardar perfil" })).toBeDisabled();
  });

  it("cambia los colores y los otros campos de texto", async () => {
    mockBackend();
    render(<PerfilPublico orgId={7} />);
    fireEvent.change(await screen.findByLabelText(/Color primario/), { target: { value: "#aa00bb" } });
    fireEvent.change(screen.getByLabelText(/Color secundario/), { target: { value: "#00ccdd" } });
    fireEvent.change(screen.getByLabelText("Descripción"), { target: { value: "D" } });
    fireEvent.change(screen.getByLabelText("Correo de contacto"), { target: { value: "a@b.test" } });
    fireEvent.change(screen.getByLabelText("Correo público"), { target: { value: "c@d.test" } });
    fireEvent.change(screen.getByLabelText("Teléfono público"), { target: { value: "943111111" } });
    fireEvent.change(screen.getByLabelText("Web"), { target: { value: "https://nueva.test" } });
    fireEvent.change(screen.getByLabelText("Web pública"), { target: { value: "https://nueva.test/p" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar perfil" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/api/panel/paraguas/7/perfil/", expect.objectContaining({ method: "PATCH" })));
    const body = apiFetchMock.mock.calls.find(([, o]) => o?.method === "PATCH")![1].body;
    expect(body).toEqual({
      primary_color: "#aa00bb",
      secondary_color: "#00ccdd",
      description: "D",
      contact_email: "a@b.test",
      public_email: "c@d.test",
      public_phone: "943111111",
      website: "https://nueva.test",
      public_website: "https://nueva.test/p",
    });
  });

  it("una web sin https o un teléfono raro bloquean el guardado y lo dicen", async () => {
    const user = userEvent.setup();
    mockBackend();
    render(<PerfilPublico orgId={7} />);
    await user.clear(await screen.findByLabelText("Web"));
    await user.type(screen.getByLabelText("Web"), "http://irun.test");
    await user.clear(screen.getByLabelText("Web pública"));
    await user.type(screen.getByLabelText("Web pública"), "http://irun.test/a");
    await user.clear(screen.getByLabelText("Teléfono público"));
    await user.type(screen.getByLabelText("Teléfono público"), "abc");
    expect(screen.getAllByText("La dirección tiene que empezar por https://.")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Guardar perfil" })).toBeDisabled();
  });

  it("sube un logo nuevo por multipart y rechaza un tipo no permitido", async () => {
    const user = userEvent.setup({ applyAccept: false });
    mockBackend();
    render(<PerfilPublico orgId={7} />);
    const input = await screen.findByLabelText("Logo");
    await user.upload(input, new File(["x"], "logo.gif", { type: "image/gif" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/png, jpg, jpeg, webp/);
    expect(screen.getByRole("button", { name: "Guardar perfil" })).toBeDisabled();
    await user.upload(input, new File(["x"], "logo.png", { type: "image/png" }));
    await user.click(screen.getByRole("button", { name: "Guardar perfil" }));
    await waitFor(() => expect(apiFetchMock.mock.calls.some(([, o]) => o?.method === "PATCH")).toBe(true));
    const body = apiFetchMock.mock.calls.find(([, o]) => o?.method === "PATCH")![1].body as FormData;
    expect(body.get("logo")).toBeInstanceOf(File);
  });

  it("un 400 del backend sale literal junto al botón", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockImplementation(async (_path: string, options?: { method?: string }) => {
      if (options?.method === "PATCH") throw new ApiError(400, { primary_color: ["Color hexadecimal no válido."] });
      return PROFILE;
    });
    render(<PerfilPublico orgId={7} />);
    const field = await screen.findByLabelText("Descripción");
    await user.type(field, "x");
    await user.click(screen.getByRole("button", { name: "Guardar perfil" }));
    expect(await screen.findByText("Color hexadecimal no válido.")).toBeInTheDocument();
  });

  it("un fallo sin detalle usa el texto genérico", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockImplementation(async (_path: string, options?: { method?: string }) => {
      if (options?.method === "PATCH") throw new Error("red");
      return PROFILE;
    });
    render(<PerfilPublico orgId={7} />);
    await user.type(await screen.findByLabelText("Descripción"), "x");
    await user.click(screen.getByRole("button", { name: "Guardar perfil" }));
    expect(await screen.findByText(/No hemos podido guardar el perfil/)).toBeInTheDocument();
  });

  it("un 403 al guardar dice que no se puede editar", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockImplementation(async (_path: string, options?: { method?: string }) => {
      if (options?.method === "PATCH") throw new ApiError(403, {});
      return PROFILE;
    });
    render(<PerfilPublico orgId={7} />);
    await user.type(await screen.findByLabelText("Descripción"), "x");
    await user.click(screen.getByRole("button", { name: "Guardar perfil" }));
    expect(await screen.findByText("No puedes editar el perfil de este ayuntamiento.")).toBeInTheDocument();
  });

  it("enseña el logo actual y cae a un cargando mientras llega", async () => {
    apiFetchMock.mockResolvedValue({ ...PROFILE, logo: "https://media.test/logo.png", primary_color: "", secondary_color: "" });
    render(<PerfilPublico orgId={7} />);
    expect(screen.getByText("Cargando el perfil…")).toBeInTheDocument();
    expect(await screen.findByRole("img")).toHaveAttribute("src", "https://media.test/logo.png");
  });

  it("un error de carga ofrece reintentar", async () => {
    apiFetchMock.mockRejectedValueOnce(new ApiError(403, {}));
    apiFetchMock.mockResolvedValue(PROFILE);
    render(<PerfilPublico orgId={7} />);
    expect(await screen.findByText("No hemos podido cargar el perfil")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByLabelText("Descripción")).toBeInTheDocument();
  });

  it("un fallo genérico de carga usa el texto de reserva", async () => {
    apiFetchMock.mockRejectedValue(new Error("red"));
    render(<PerfilPublico orgId={7} />);
    expect(await screen.findByText("Inténtalo de nuevo en unos minutos.")).toBeInTheDocument();
  });
});
