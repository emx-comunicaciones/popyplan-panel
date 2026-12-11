import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor, within } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";
import { buildEntityInvitation } from "@/test-utils/fixtures/invitation";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";

import { TransferirTitularidad } from "./TransferirTitularidad";

afterEach(() => apiFetchMock.mockReset());

const PENDING = buildEntityInvitation({ id: 9, email: "nuevo@example.com", display_name: "Nuevo", team_role: "titular" });

function mockTransfer(initial: unknown, onMutate?: (options?: { method?: string }) => unknown) {
  apiFetchMock.mockImplementation(async (_path: string, options?: { method?: string }) => {
    if (options?.method) {
      const result = onMutate?.(options);
      if (result instanceof Error) throw result;
      return result ?? null;
    }
    if (initial instanceof Error) throw initial;
    return initial;
  });
}

describe("TransferirTitularidad", () => {
  it("no tiene violaciones de accesibilidad (axe)", async () => {
    mockTransfer(new ApiError(404, {}));
    const { container } = render(<TransferirTitularidad />);
    await screen.findByRole("button", { name: "Traspasar el negocio" });
    expect(await axe(container)).toHaveNoViolations();
  });

  it("explica las consecuencias antes de pedir nada", async () => {
    mockTransfer(new ApiError(404, {}));
    render(<TransferirTitularidad />);
    expect(await screen.findByText("Qué pasa cuando acepte")).toBeInTheDocument();
    expect(screen.getByText(/pasas a ser Administrador del negocio/i)).toBeInTheDocument();
    expect(screen.getByText(/Tu suscripción se da de baja al final del periodo/)).toBeInTheDocument();
    expect(screen.getByText(/nueva persona titular debe suscribirse/)).toBeInTheDocument();
  });

  it("exige la casilla de confirmación y el diálogo antes de enviar", async () => {
    const user = userEvent.setup();
    mockTransfer(new ApiError(404, {}), () => PENDING);
    render(<TransferirTitularidad />);
    const submit = await screen.findByRole("button", { name: "Traspasar el negocio" });
    await user.type(screen.getByLabelText("Correo de la nueva persona titular"), "nuevo@example.com");
    await user.type(screen.getByLabelText("Nombre (opcional)"), "Nuevo");
    expect(submit).toBeDisabled();

    await user.click(screen.getByLabelText("He entendido las consecuencias del traspaso."));
    await user.click(submit);
    // Aún no ha viajado: falta confirmar en el diálogo.
    expect(apiFetchMock.mock.calls.some(([, o]) => o?.method === "POST")).toBe(false);
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("¿Traspasar el negocio a nuevo@example.com?")).toBeInTheDocument();
    expect(within(dialog).getByText(/Tu suscripción se da de baja/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Sí, traspasar" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledWith("/api/businesses/mine/transfer/", {
      method: "POST",
      body: { email: "nuevo@example.com", display_name: "Nuevo" },
    }));
    // Pasa a estado pendiente.
    expect(await screen.findByText("Traspaso pendiente a Nuevo")).toBeInTheDocument();
  });

  it("cancelar el diálogo no envía nada", async () => {
    const user = userEvent.setup();
    mockTransfer(new ApiError(404, {}));
    render(<TransferirTitularidad />);
    await user.type(await screen.findByLabelText("Correo de la nueva persona titular"), "nuevo@example.com");
    await user.click(screen.getByLabelText("He entendido las consecuencias del traspaso."));
    await user.click(screen.getByRole("button", { name: "Traspasar el negocio" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(apiFetchMock.mock.calls.some(([, o]) => o?.method === "POST")).toBe(false);
  });

  it("un error del backend se pinta literal dentro del diálogo, que sigue abierto", async () => {
    const user = userEvent.setup();
    mockTransfer(new ApiError(404, {}), () => new ApiError(400, { detail: "Ese correo es el tuyo." }));
    render(<TransferirTitularidad />);
    await user.type(await screen.findByLabelText("Correo de la nueva persona titular"), "yo@example.com");
    await user.click(screen.getByLabelText("He entendido las consecuencias del traspaso."));
    await user.click(screen.getByRole("button", { name: "Traspasar el negocio" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Sí, traspasar" }));
    expect(await within(screen.getByRole("alertdialog")).findByText("Ese correo es el tuyo.")).toBeInTheDocument();

    mockTransfer(new ApiError(404, {}), () => new ApiError(500, {}));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Sí, traspasar" }));
    expect(await within(screen.getByRole("alertdialog")).findByText(/No hemos podido iniciar el traspaso/)).toBeInTheDocument();
  });

  it("con un traspaso pendiente enseña su estado y se puede revocar con confirmación", async () => {
    const user = userEvent.setup();
    mockTransfer(PENDING, () => null);
    render(<TransferirTitularidad />);
    expect(await screen.findByText("Traspaso pendiente a Nuevo")).toBeInTheDocument();
    expect(screen.getByText("nuevo@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Traspasar el negocio" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancelar el traspaso" }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar el traspaso" }));
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith("/api/businesses/mine/transfer/", { method: "DELETE" }),
    );
    // Vuelve el formulario.
    expect(await screen.findByRole("button", { name: "Traspasar el negocio" })).toBeInTheDocument();
  });

  it("sin nombre se enseña el correo; un fallo al revocar se lee en el diálogo", async () => {
    const user = userEvent.setup();
    mockTransfer(buildEntityInvitation({ email: "solo@example.com", display_name: "", team_role: "titular" }), () =>
      new ApiError(500, {}),
    );
    render(<TransferirTitularidad />);
    expect(await screen.findByText("Traspaso pendiente a solo@example.com")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar el traspaso" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancelar el traspaso" }));
    expect(await within(screen.getByRole("alertdialog")).findByText("No hemos podido cancelar el traspaso.")).toBeInTheDocument();
    // «Cancelar» del diálogo cierra sin revocar.
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("un fallo al cargar se avisa", async () => {
    mockTransfer(new ApiError(500, {}));
    render(<TransferirTitularidad />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No hemos podido cargar el estado del traspaso.");
  });
});
