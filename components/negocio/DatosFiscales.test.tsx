import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { ApiError } from "@/lib/api/client";

import { DatosFiscales } from "./DatosFiscales";

afterEach(() => apiFetchMock.mockReset());

const BUSINESS = {
  id: 5, cif: "B12345674", legal_name: "Gym SL", billing_address: "Calle Mayor 1", billing_postal_code: "20001",
  billing_city: "Donostia", billing_email: "admin@gym.test",
};

describe("DatosFiscales", () => {
  it("enseña los datos fiscales actuales y el CIF sin editar", async () => {
    apiFetchMock.mockResolvedValue(BUSINESS);
    const { container } = render(<DatosFiscales />);
    expect(await screen.findByLabelText("Razón social")).toHaveValue("Gym SL");
    expect(screen.getByLabelText("Dirección de facturación")).toHaveValue("Calle Mayor 1");
    expect(screen.getByLabelText("Código postal")).toHaveValue("20001");
    expect(screen.getByLabelText("Población")).toHaveValue("Donostia");
    expect(screen.getByLabelText("Correo de facturación")).toHaveValue("admin@gym.test");
    expect(screen.getByText("B12345674")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("guarda solo los campos fiscales por PATCH", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockImplementation(async (_path: string, options?: { method?: string }) =>
      options?.method === "PATCH" ? { ...BUSINESS, legal_name: "Gym Sociedad Limitada" } : BUSINESS,
    );
    render(<DatosFiscales />);
    const field = await screen.findByLabelText("Razón social");
    await user.clear(field);
    await user.type(field, " Gym Sociedad Limitada ");
    await user.click(screen.getByRole("button", { name: "Guardar datos fiscales" }));
    expect(await screen.findByText("Datos fiscales guardados.")).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith("/api/businesses/mine/", {
      method: "PATCH",
      body: {
        legal_name: "Gym Sociedad Limitada",
        billing_address: "Calle Mayor 1",
        billing_postal_code: "20001",
        billing_city: "Donostia",
        billing_email: "admin@gym.test",
      },
    });
  });

  it("un error del backend sale literal; sin detalle, el genérico", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockImplementation(async (_path: string, options?: { method?: string }) => {
      if (options?.method === "PATCH") throw new ApiError(400, { billing_email: ["Introduce un correo válido."] });
      return BUSINESS;
    });
    render(<DatosFiscales />);
    await user.click(await screen.findByRole("button", { name: "Guardar datos fiscales" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Introduce un correo válido.");

    apiFetchMock.mockImplementation(async (_path: string, options?: { method?: string }) => {
      if (options?.method === "PATCH") throw new Error("red");
      return BUSINESS;
    });
    await user.click(screen.getByRole("button", { name: "Guardar datos fiscales" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("No hemos podido guardar los datos fiscales."));
  });

  it("carga y fallo de carga", async () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));
    const { unmount } = render(<DatosFiscales />);
    expect(screen.getByText("Cargando…")).toBeInTheDocument();
    unmount();
    apiFetchMock.mockRejectedValue(new ApiError(500, {}));
    render(<DatosFiscales />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No hemos podido cargar los datos fiscales.");
  });
});
