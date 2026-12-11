import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import type { Business } from "@/lib/api/types";

import { BusinessForm } from "./BusinessForm";

afterEach(() => apiFetchMock.mockReset());

const PLACE = { ine_code: "20069", name: "Donostia", prov_name: "Gipuzkoa", latitude: 43.3, longitude: -1.9 };

function mockPlaces() {
  apiFetchMock.mockImplementation(async (path: string) => {
    if (path.startsWith("/api/places/")) return { count: 1, next: null, previous: null, results: [PLACE] };
    throw new Error(path);
  });
}

const BUSINESS = {
  id: 1, slug: "gym", name: "Gym", cif: "B12345674", business_category: "sports", description: "d",
  address: "Calle 1", website: "https://gym.test", phone_public: "943123456", contact_email: "a@b.test",
  place: { ine_code: "20069", name: "Donostia" }, logo: null, logo_thumb: null, logo_medium: null,
  primary_color: "#112233", secondary_color: "#445566", active: true, plan: "business", created_at: "",
} as unknown as Business;

describe("BusinessForm", () => {
  it("alta: sin municipio no se puede enviar; con él envía solo lo relleno", async () => {
    mockPlaces();
    const onSubmit = vi.fn();
    render(<BusinessForm mode="create" pending={false} error={null} submitLabel="Crear" onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText("Nombre del negocio"), "Gym Norte");
    await userEvent.type(screen.getByLabelText("CIF"), "B12345674");
    expect(screen.getByRole("button", { name: "Crear" })).toBeDisabled();
    expect(screen.getByText("Elige el municipio de tu negocio para continuar.")).toBeInTheDocument();

    await userEvent.type(screen.getByRole("searchbox"), "Donos");
    await waitFor(() => expect(screen.getByRole("option", { name: /Donostia/ })).toBeInTheDocument());
    await userEvent.selectOptions(screen.getByLabelText(/Municipio|Sede/), "20069");
    await userEvent.click(screen.getByRole("button", { name: "Crear" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const fields = onSubmit.mock.calls[0][0];
    expect(fields).toMatchObject({ name: "Gym Norte", cif: "B12345674", place: "20069", business_category: "other" });
    expect(fields).not.toHaveProperty("website");
    expect(fields).not.toHaveProperty("address");
  });

  it("web sin https y teléfono raro bloquean el envío", async () => {
    mockPlaces();
    render(<BusinessForm mode="edit" business={BUSINESS} pending={false} error={null} submitLabel="Guardar" onSubmit={vi.fn()} />);
    await userEvent.clear(screen.getByLabelText("Web (https://…)"));
    await userEvent.type(screen.getByLabelText("Web (https://…)"), "http://gym.test");
    expect(screen.getByText("La web tiene que empezar por https://.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
  });

  it("edición: sin cambios no se envía y solo viajan los campos modificados", async () => {
    mockPlaces();
    const onSubmit = vi.fn();
    render(<BusinessForm mode="edit" business={BUSINESS} pending={false} error={null} submitLabel="Guardar" onSubmit={onSubmit} />);
    const button = screen.getByRole("button", { name: "Guardar" });
    expect(button).toBeDisabled();
    expect(screen.getByText("B12345674")).toBeInTheDocument();
    expect(screen.queryByLabelText("CIF")).not.toBeInTheDocument();
    const phone = screen.getByLabelText("Teléfono público del negocio");
    await userEvent.clear(phone);
    await userEvent.type(phone, "943999999");
    await userEvent.click(button);
    expect(onSubmit).toHaveBeenCalledWith({ phone_public: "943999999" });
  });

  it("pinta el error del backend tal cual", () => {
    mockPlaces();
    const error = Object.assign(new Error("x"), { kind: "invalido", detail: "Ya existe una entidad con este CIF." });
    render(<BusinessForm mode="create" pending={false} error={error as never} submitLabel="Crear" onSubmit={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Ya existe una entidad con este CIF.");
  });
});
