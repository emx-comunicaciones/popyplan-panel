import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { axe } from "@/test-utils/axe";
import { act, render, screen, within } from "@/test-utils/render";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe, buildOrgMembership } from "@/test-utils/fixtures/me";
import { buildOrganization } from "@/test-utils/fixtures/organization";
import { buildOrgMembershipFull } from "@/test-utils/fixtures/orgMembershipFull";
import type { Reference } from "@/lib/api/types";

const getServerSessionMock = vi.hoisted(() => vi.fn());
const useOrganizationMock = vi.hoisted(() => vi.fn());
const useUpdateOrganizationMock = vi.hoisted(() => vi.fn());
const useOrgMembersMock = vi.hoisted(() => vi.fn());
const useAddOrgMemberMock = vi.hoisted(() => vi.fn());
const useRemoveOrgMemberMock = vi.hoisted(() => vi.fn());
const useOrgReferencesMock = vi.hoisted(() => vi.fn());
const useCreateOrgReferenceMock = vi.hoisted(() => vi.fn());
const useRemoveOrgReferenceMock = vi.hoisted(() => vi.fn());
const useOrgScopeMock = vi.hoisted(() => vi.fn());
const usePeopleMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));
vi.mock("@/hooks/useOrganization", () => ({ useOrganization: useOrganizationMock }));
vi.mock("@/hooks/useUpdateOrganization", () => ({ useUpdateOrganization: useUpdateOrganizationMock }));
vi.mock("@/hooks/useOrgMembers", () => ({
  useOrgMembers: useOrgMembersMock,
  // `?role=referente` en el backend: lo mismo que el equipo, solo referentes.
  useOrgReferents: (...args: Parameters<typeof useOrgMembersMock>) => {
    // La implementación, no el mock: así `useOrgMembersMock` solo cuenta
    // las lecturas del equipo completo.
    const result = useOrgMembersMock.getMockImplementation()?.(...args);
    return { ...result, data: result?.data?.filter((m: { role: string }) => m.role === "referente") };
  },
  useAddOrgMember: useAddOrgMemberMock,
  useRemoveOrgMember: useRemoveOrgMemberMock,
}));
vi.mock("@/hooks/useOrgReferences", () => ({
  useOrgReferences: useOrgReferencesMock,
  useCreateOrgReference: useCreateOrgReferenceMock,
  useRemoveOrgReference: useRemoveOrgReferenceMock,
}));
vi.mock("@/hooks/useOrgScope", () => ({ useOrgScope: useOrgScopeMock }));
vi.mock("@/hooks/usePeople", () => ({ usePeople: usePeopleMock }));

import EntidadConfiguracionPage, { generateMetadata } from "./page";

const REFERENCE = {
  id: 1,
  organization: 7,
  referent: 9,
  user: 42,
  created_at: "2026-01-05T09:00:00Z",
  public_name: "Bea",
  photo: "",
} as Reference;

/** Tarjeta «Referencias»: «Persona» también sale en el formulario del equipo. */
function referenciasCard(): HTMLElement {
  return screen.getByRole("heading", { name: "Referencias" }).closest("div") as HTMLElement;
}

function equipoCard(): HTMLElement {
  return screen.getByRole("heading", { name: "Equipo" }).closest("div") as HTMLElement;
}

function withReferenteRosa() {
  useOrgMembersMock.mockReturnValue({
    data: [buildOrgMembershipFull(), buildOrgMembershipFull({ id: 2, user: 9, role: "referente", public_name: "Rosa" })],
    isError: false,
    error: null,
  });
}

function idleMutation() {
  return {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null,
    reset: vi.fn(),
  };
}

afterEach(() => {
  getServerSessionMock.mockReset();
  useOrganizationMock.mockReset();
  useUpdateOrganizationMock.mockReset();
  useOrgMembersMock.mockReset();
  useAddOrgMemberMock.mockReset();
  useRemoveOrgMemberMock.mockReset();
  useOrgReferencesMock.mockReset();
  useCreateOrgReferenceMock.mockReset();
  useRemoveOrgReferenceMock.mockReset();
  useOrgScopeMock.mockReset();
  usePeopleMock.mockReset();
});

function setDefaultMocks() {
  useOrganizationMock.mockReturnValue({ data: buildOrganization(), isError: false, error: null });
  useUpdateOrganizationMock.mockReturnValue(idleMutation());
  useOrgMembersMock.mockReturnValue({ data: [buildOrgMembershipFull()], isError: false, error: null });
  useAddOrgMemberMock.mockReturnValue(idleMutation());
  useRemoveOrgMemberMock.mockReturnValue(idleMutation());
  useOrgReferencesMock.mockReturnValue({ data: [], isError: false, error: null });
  useCreateOrgReferenceMock.mockReturnValue(idleMutation());
  useRemoveOrgReferenceMock.mockReturnValue(idleMutation());
  useOrgScopeMock.mockReturnValue(idleMutation());
  usePeopleMock.mockReturnValue({
    data: { count: 1, next: null, previous: null, results: [{ user_id: 55, public_name: "Lucía" }] },
    isFetching: false,
    isError: false,
  });
}

async function renderPage(role = "titular", slug = "alfaville") {
  getServerSessionMock.mockResolvedValue({
    token: "t",
    me: buildMe({
      org_memberships: [buildOrgMembership({ role, organization_slug: slug, organization_id: 7 })],
    }),
    platformRole: { role: null },
  });

  const element = await EntidadConfiguracionPage({ params: Promise.resolve({ slug }) });
  return render(element);
}

describe("EntidadConfiguracionPage", () => {
  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Configuración de la entidad");
  });

  it("no tiene violaciones de accesibilidad (axe)", async () => {
    setDefaultMocks();
    useOrgMembersMock.mockReturnValue({
      data: [buildOrgMembershipFull({ user: 88, public_name: "Carla" })],
      isError: false,
      error: null,
    });
    useOrgReferencesMock.mockReturnValue({
      data: [
        {
          id: 1,
          organization: 7,
          referent: 88,
          user: 42,
          created_at: "2026-01-05T09:00:00Z",
          public_name: "Bea",
          photo: "",
        } as Reference,
      ],
      isError: false,
      error: null,
    });

    const { container } = await renderPage();

    expect(await axe(container)).toHaveNoViolations();
  });

  it("guarda los datos de la entidad", async () => {
    setDefaultMocks();
    const updateMutate = vi.fn();
    useUpdateOrganizationMock.mockReturnValue({
      mutate: updateMutate,
      isPending: false,
      isError: false,
      isSuccess: false,
    });
    const user = userEvent.setup();

    await renderPage();

    expect(screen.getByRole("heading", { name: "Configuración" })).toBeInTheDocument();
    const description = screen.getByLabelText("Descripción");
    await user.clear(description);
    await user.type(description, "Nueva descripción");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(updateMutate).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Nueva descripción" }),
      expect.anything(),
    );
  });

  it("un teléfono de contacto que no lo es se avisa y no se guarda (error 40)", async () => {
    setDefaultMocks();
    const updateMutate = vi.fn();
    useUpdateOrganizationMock.mockReturnValue({
      mutate: updateMutate,
      isPending: false,
      isError: false,
      isSuccess: false,
    });
    const user = userEvent.setup();

    await renderPage();
    const phone = screen.getByLabelText("Teléfono de contacto");
    await user.clear(phone);
    await user.type(phone, "hola");

    expect(screen.getByRole("alert")).toHaveTextContent("Introduce un teléfono válido");
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(updateMutate).not.toHaveBeenCalled();

    await user.clear(phone);
    await user.type(phone, "+34 943 123 456");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
  });

  it("elegir un logo válido lo manda junto al resto de la ficha al guardar", async () => {
    setDefaultMocks();
    const updateMutate = vi.fn();
    useUpdateOrganizationMock.mockReturnValue({ ...idleMutation(), mutate: updateMutate });
    const user = userEvent.setup();

    await renderPage();

    const logo = new File(["png"], "logo.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Logo"), logo);
    expect(screen.getByText("Fichero elegido: logo.png")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(updateMutate).toHaveBeenCalledWith(
      expect.objectContaining({ logo, primary_color: expect.any(String) }),
      expect.anything(),
    );
  });

  it("un logo en un formato no admitido se rechaza en el cliente y no se manda", async () => {
    setDefaultMocks();
    const updateMutate = vi.fn();
    useUpdateOrganizationMock.mockReturnValue({ ...idleMutation(), mutate: updateMutate });
    // `applyAccept: false`: el `accept` del control filtra en el navegador,
    // pero la validación del cliente tiene que aguantar igual un fichero
    // que llegue por otro camino (arrastrar, un navegador sin filtro).
    const user = userEvent.setup({ applyAccept: false });

    await renderPage();

    const svg = new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" });
    await user.upload(screen.getByLabelText("Logo"), svg);
    expect(screen.getByRole("alert")).toHaveTextContent("Formato no admitido");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(updateMutate).toHaveBeenCalledTimes(1);
    expect(updateMutate.mock.calls[0][0]).not.toHaveProperty("logo");
  });

  it("el titular puede cambiar la sede de su entidad", async () => {
    setDefaultMocks();
    useOrganizationMock.mockReturnValue({
      data: buildOrganization({ place: "20069" }),
      isError: false,
      error: null,
    });

    await renderPage("titular");

    expect(screen.getByLabelText("Municipio de la sede")).toBeInTheDocument();
    expect(screen.getByLabelText("Municipio de la sede")).toHaveValue("20069");
  });

  /**
   * I5 de la revisión final de rama: la sede es obligatoria también en
   * edición (spec §2.1) — una entidad antigua sin sede no puede guardar
   * el resto de sus datos hasta elegir un municipio, con el motivo
   * explicado junto al selector.
   */
  it("sin sede, «Guardar» queda deshabilitado con el motivo explicado (I5)", async () => {
    setDefaultMocks();
    useOrganizationMock.mockReturnValue({
      data: buildOrganization({ place: null }),
      isError: false,
      error: null,
    });

    await renderPage("titular");

    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    expect(
      screen.getByText("La sede es obligatoria: elige un municipio para poder guardar."),
    ).toBeInTheDocument();
  });

  it("guardar la sede manda `place` junto al resto de la lista blanca", async () => {
    setDefaultMocks();
    useOrganizationMock.mockReturnValue({
      data: buildOrganization({ place: "20069" }),
      isError: false,
      error: null,
    });
    const updateMutate = vi.fn();
    useUpdateOrganizationMock.mockReturnValue({
      mutate: updateMutate,
      isPending: false,
      isError: false,
      isSuccess: false,
    });
    const user = userEvent.setup();

    await renderPage("titular");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(updateMutate).toHaveBeenCalledWith(expect.objectContaining({ place: "20069" }), expect.anything());
  });

  it("añadir miembro al equipo llama a la mutación con user y role", async () => {
    setDefaultMocks();
    const addMutate = vi.fn();
    useAddOrgMemberMock.mockReturnValue({ ...idleMutation(), mutate: addMutate });
    const user = userEvent.setup();

    await renderPage();

    await user.click(within(equipoCard()).getByRole("button", { name: "Lucía" }));
    await user.selectOptions(screen.getByLabelText("Rol"), "analista");
    await user.click(screen.getByRole("button", { name: "Añadir" }));

    expect(addMutate).toHaveBeenCalledWith({ user: 55, role: "analista" }, expect.anything());
  });

  it("quitar del equipo pide confirmación antes de llamar a la mutación", async () => {
    setDefaultMocks();
    useOrgMembersMock.mockReturnValue({
      data: [buildOrgMembershipFull({ user: 88, public_name: "Carla" })],
      isError: false,
      error: null,
    });
    const removeMutate = vi.fn();
    useRemoveOrgMemberMock.mockReturnValue({
      ...idleMutation(),
      mutate: removeMutate,
    });
    const user = userEvent.setup();

    await renderPage();

    const equipoSection = screen.getByText("Carla").closest("table") as HTMLElement;
    await user.click(within(equipoSection).getByRole("button", { name: "Quitar" }));

    expect(removeMutate).not.toHaveBeenCalled();
    const dialog = screen.getByRole("alertdialog", { name: "Quitar del equipo" });
    expect(within(dialog).getByText(/Carla/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Quitar" }));

    expect(removeMutate).toHaveBeenCalledWith(88, expect.anything());
  });

  it("quitarse a uno mismo del equipo avisa de que se pierde el acceso al panel", async () => {
    setDefaultMocks();
    // `buildMe` da id 42, el mismo `user` que `buildOrgMembershipFull`.
    useOrgMembersMock.mockReturnValue({
      data: [buildOrgMembershipFull({ user: 42, public_name: "Ana" })],
      isError: false,
      error: null,
    });
    useRemoveOrgMemberMock.mockReturnValue(idleMutation());
    const user = userEvent.setup();

    await renderPage();

    const equipoSection = screen.getByText("Ana").closest("table") as HTMLElement;
    await user.click(within(equipoSection).getByRole("button", { name: "Quitar" }));

    const dialog = screen.getByRole("alertdialog", { name: "Quitar del equipo" });
    expect(
      within(dialog).getByText("Vas a quitarte a ti mismo del equipo y perderás el acceso al panel."),
    ).toBeInTheDocument();
  });

  it("quitar a otra persona del equipo no avisa de pérdida de acceso propia", async () => {
    setDefaultMocks();
    useOrgMembersMock.mockReturnValue({
      data: [buildOrgMembershipFull({ user: 88, public_name: "Carla" })],
      isError: false,
      error: null,
    });
    useRemoveOrgMemberMock.mockReturnValue(idleMutation());
    const user = userEvent.setup();

    await renderPage();

    const equipoSection = screen.getByText("Carla").closest("table") as HTMLElement;
    await user.click(within(equipoSection).getByRole("button", { name: "Quitar" }));

    expect(
      screen.queryByText("Vas a quitarte a ti mismo del equipo y perderás el acceso al panel."),
    ).not.toBeInTheDocument();
  });

  it("si quitar del equipo falla, el error se lee dentro del diálogo, que sigue abierto", async () => {
    setDefaultMocks();
    useOrgMembersMock.mockReturnValue({
      data: [buildOrgMembershipFull({ user: 88, public_name: "Carla" })],
      isError: false,
      error: null,
    });
    useRemoveOrgMemberMock.mockReturnValue({
      ...idleMutation(),
      isError: true,
      error: {
        message: "Solo el titular puede quitar del equipo.",
        kind: "sin_acceso",
        detail: "Solo el titular puede quitar del equipo.",
      },
    });
    const user = userEvent.setup();

    await renderPage();

    const equipoSection = screen.getByText("Carla").closest("table") as HTMLElement;
    await user.click(within(equipoSection).getByRole("button", { name: "Quitar" }));

    const dialog = screen.getByRole("alertdialog", { name: "Quitar del equipo" });
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Solo el titular puede quitar del equipo.",
    );
  });

  it("añadir miembro: los campos solo se limpian cuando el alta sale bien", async () => {
    setDefaultMocks();
    const addMutate = vi.fn();
    useAddOrgMemberMock.mockReturnValue({ ...idleMutation(), mutate: addMutate });
    const user = userEvent.setup();

    await renderPage();

    await user.click(within(equipoCard()).getByRole("button", { name: "Lucía" }));
    await user.click(screen.getByRole("button", { name: "Añadir" }));

    // El backend responde 400: la mutación no llama a `onSuccess` y la
    // persona elegida sigue ahí para corregirlo.
    expect(within(equipoCard()).getByRole("group", { name: "Persona" })).toHaveTextContent("Lucía");

    const options = addMutate.mock.calls.at(-1)?.[1] as { onSuccess: () => void };
    await act(async () => options.onSuccess());

    expect(within(equipoCard()).queryByRole("group", { name: "Persona" })).not.toBeInTheDocument();
    expect(within(equipoCard()).getByRole("button", { name: "Lucía" })).toBeInTheDocument();
  });

  it("asignar referencia: los campos solo se limpian cuando el alta sale bien", async () => {
    setDefaultMocks();
    const createMutate = vi.fn();
    useCreateOrgReferenceMock.mockReturnValue({ ...idleMutation(), mutate: createMutate });
    withReferenteRosa();
    const user = userEvent.setup();

    await renderPage();

    await user.click(within(referenciasCard()).getByRole("button", { name: "Lucía" }));
    await user.selectOptions(screen.getByLabelText("Referente"), "9");
    await user.click(screen.getByRole("button", { name: "Asignar" }));

    expect(within(referenciasCard()).getByRole("group", { name: "Persona" })).toHaveTextContent("Lucía");
    expect(screen.getByLabelText("Referente")).toHaveValue("9");

    const options = createMutate.mock.calls.at(-1)?.[1] as { onSuccess: () => void };
    await act(async () => options.onSuccess());

    expect(within(referenciasCard()).queryByRole("group", { name: "Persona" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Referente")).toHaveValue("");
  });

  it("asignar referencia llama a la mutación con user y referent_user", async () => {
    setDefaultMocks();
    const createMutate = vi.fn();
    useCreateOrgReferenceMock.mockReturnValue({ ...idleMutation(), mutate: createMutate });
    withReferenteRosa();
    const user = userEvent.setup();

    await renderPage();

    await user.click(within(referenciasCard()).getByRole("button", { name: "Lucía" }));
    await user.selectOptions(screen.getByLabelText("Referente"), "9");
    await user.click(screen.getByRole("button", { name: "Asignar" }));

    expect(createMutate).toHaveBeenCalledWith({ user: 55, referent_user: 9 }, expect.anything());
  });

  it("lista referencias existentes y quitar llama a la mutación", async () => {
    setDefaultMocks();
    const reference = {
      id: 1,
      organization: 7,
      referent: 9,
      user: 42,
      created_at: "2026-01-05T09:00:00Z",
      public_name: "Bea",
      photo: "",
    } as Reference;
    useOrgReferencesMock.mockReturnValue({ data: [reference], isError: false, error: null });
    useOrgMembersMock.mockReturnValue({
      // `Reference.referent` es el id de la MEMBRESÍA (`id: 9`), no el de
      // la cuenta (`user: 11`): A-I4.
      data: [buildOrgMembershipFull({ id: 9, user: 11, role: "referente", public_name: "Ana" })],
      isError: false,
      error: null,
    });
    const removeMutate = vi.fn();
    useRemoveOrgReferenceMock.mockReturnValue({ ...idleMutation(), mutate: removeMutate });
    const user = userEvent.setup();

    await renderPage();

    // El nombre del referente no viene en `Reference` (solo su id): se
    // resuelve contra el equipo ya cargado en esta misma pestaña.
    expect(screen.getByText("Bea — Referente: Ana")).toBeInTheDocument();
    const referenciasCard = screen.getByText("Referencias").parentElement as HTMLElement;
    await user.click(within(referenciasCard).getByRole("button", { name: "Quitar" }));

    expect(removeMutate).not.toHaveBeenCalled();
    const dialog = screen.getByRole("alertdialog", { name: "Quitar referencia" });
    await user.click(within(dialog).getByRole("button", { name: "Quitar" }));

    expect(removeMutate).toHaveBeenCalledWith(42, expect.anything());
  });

  it("resuelve el referente por el id de su MEMBRESÍA, no por el de su cuenta (A-I4)", async () => {
    // Caso de colisión real: la membresía 9 (cuenta 11, «Ana») es la
    // referente de la referencia; la membresía 3 es de la cuenta 9
    // («Carlos»). Comparando contra `OrgMembership.user` —lo que hacía
    // el panel— salía «Carlos», el nombre de otra persona.
    setDefaultMocks();
    useOrgReferencesMock.mockReturnValue({ data: [REFERENCE], isError: false, error: null });
    useOrgMembersMock.mockReturnValue({
      data: [
        buildOrgMembershipFull({ id: 3, user: 9, role: "moderador", public_name: "Carlos" }),
        buildOrgMembershipFull({ id: 9, user: 11, role: "referente", public_name: "Ana" }),
      ],
      isError: false,
      error: null,
    });

    await renderPage();

    expect(screen.getByText("Bea — Referente: Ana")).toBeInTheDocument();
    // «Carlos» sí aparece en la tabla de Equipo de la misma pestaña; lo
    // que no puede es figurar como referente de Bea.
    expect(screen.queryByText("Bea — Referente: Carlos")).not.toBeInTheDocument();
  });

  it("mientras carga el equipo, el nombre del referente no se da por perdido", async () => {
    setDefaultMocks();
    useOrgMembersMock.mockReturnValue({ data: undefined, isError: false, error: null });
    useOrgReferencesMock.mockReturnValue({ data: [REFERENCE], isError: false, error: null });

    await renderPage();

    expect(screen.getByText("Bea — Referente…")).toBeInTheDocument();
    expect(screen.queryByText(/sin nombre/)).not.toBeInTheDocument();
  });

  it("si el equipo falla, la referencia lo dice en vez de fingir que no hay nombre", async () => {
    setDefaultMocks();
    useOrgMembersMock.mockReturnValue({
      data: undefined,
      isError: true,
      error: new Error("Solo el titular puede ver el equipo de la entidad."),
    });
    useOrgReferencesMock.mockReturnValue({ data: [REFERENCE], isError: false, error: null });

    await renderPage();

    expect(screen.getByText("Bea — Referente no disponible")).toBeInTheDocument();
  });

  it("una referencia cuyo referente no está en el equipo cargado no enseña su id", async () => {
    setDefaultMocks();
    useOrgMembersMock.mockReturnValue({ data: [], isError: false, error: null });
    useOrgReferencesMock.mockReturnValue({
      data: [
        {
          id: 1,
          organization: 7,
          referent: 9,
          user: 42,
          created_at: "2026-01-05T09:00:00Z",
          public_name: "Bea",
          photo: "",
        } as Reference,
      ],
      isError: false,
      error: null,
    });

    await renderPage();

    expect(screen.getByText("Bea — Referente sin nombre")).toBeInTheDocument();
    expect(screen.queryByText(/referente #9/)).not.toBeInTheDocument();
  });

  it("ampliar ámbito por municipios llama a la mutación con places", async () => {
    setDefaultMocks();
    const scopeMutate = vi.fn();
    useOrgScopeMock.mockReturnValue({ mutate: scopeMutate, isPending: false, isError: false, isSuccess: false });
    const user = userEvent.setup();

    await renderPage();

    await user.type(screen.getByLabelText("Códigos INE, separados por coma"), "30001, 30002");
    await user.click(screen.getByRole("button", { name: "Ampliar ámbito" }));

    expect(scopeMutate).toHaveBeenCalledWith({ places: ["30001", "30002"] });
  });

  it("el aviso del ámbito concuerda en singular y en plural (pasada del 01-10)", async () => {
    setDefaultMocks();
    useOrgScopeMock.mockReturnValue({
      mutate: vi.fn(), isPending: false, isError: false, isSuccess: true, data: { added: 1, total: 1 },
    });
    const { unmount } = await renderPage();
    expect(screen.getByText("Añadido 1 municipio (ámbito total: 1).")).toBeInTheDocument();
    unmount();

    useOrgScopeMock.mockReturnValue({
      mutate: vi.fn(), isPending: false, isError: false, isSuccess: true, data: { added: 3, total: 5 },
    });
    await renderPage();
    expect(screen.getByText("Añadidos 3 municipios (ámbito total: 5).")).toBeInTheDocument();
  });

  it("ampliar ámbito por comarca llama a la mutación con comarca", async () => {
    setDefaultMocks();
    const scopeMutate = vi.fn();
    useOrgScopeMock.mockReturnValue({ mutate: scopeMutate, isPending: false, isError: false, isSuccess: false });
    const user = userEvent.setup();

    await renderPage();

    await user.selectOptions(screen.getByLabelText("Tipo"), "comarca");
    await user.type(screen.getByLabelText("Código"), "vega-alta");
    await user.click(screen.getByRole("button", { name: "Ampliar ámbito" }));

    expect(scopeMutate).toHaveBeenCalledWith({ comarca: "vega-alta" });
  });

  it("moderador no ve la sección Equipo (GET de equipo solo titular) pero sí el resto, referentes incluidos", async () => {
    setDefaultMocks();

    await renderPage("moderador");

    expect(screen.queryByRole("button", { name: "Añadir" })).not.toBeInTheDocument();
    expect(useOrgMembersMock).not.toHaveBeenCalled();
    expect(screen.getAllByLabelText("Persona").length).toBeGreaterThan(0);
    // Los referentes salen de `?role=referente`, que el moderador sí lee.
    expect(screen.getByLabelText("Referente")).toBeInTheDocument();
    expect(screen.queryByText(/Solo el titular puede ver el equipo/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Códigos INE, separados por coma")).toBeInTheDocument();
  });

  it("dinamizador no ve Configuración: «Sin acceso»", async () => {
    setDefaultMocks();

    await renderPage("dinamizador");

    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
  });

  it("analista no ve Configuración: «Sin acceso»", async () => {
    setDefaultMocks();

    await renderPage("analista");

    expect(screen.getByText("Sin acceso")).toBeInTheDocument();
  });

  it("sin sesión redirige a /login", async () => {
    getServerSessionMock.mockResolvedValue(null);

    await expect(
      EntidadConfiguracionPage({ params: Promise.resolve({ slug: "alfaville" }) }),
    ).rejects.toEqual(expect.objectContaining({ url: "/login" } satisfies Partial<NextRedirectSignal>));
  });

  it("sin membresía en esa entidad redirige a /", async () => {
    getServerSessionMock.mockResolvedValue({
      token: "t",
      me: buildMe({
        org_memberships: [buildOrgMembership({ role: "titular", organization_slug: "alfaville" })],
      }),
      platformRole: { role: null },
    });

    await expect(
      EntidadConfiguracionPage({ params: Promise.resolve({ slug: "otra-entidad" }) }),
    ).rejects.toEqual(expect.objectContaining({ url: "/" } satisfies Partial<NextRedirectSignal>));
  });

  describe("Directorio del municipio", () => {
    function setAdminMocks() {
      setDefaultMocks();
      useOrganizationMock.mockReturnValue({
        data: buildOrganization({ org_type: "administracion", listed_in_directory: false }),
        isError: false,
        error: null,
      });
    }

    function directorioCard(): HTMLElement {
      return screen.getByRole("heading", { name: "Directorio del municipio" }).closest("div") as HTMLElement;
    }

    it("explica qué se muestra y qué nunca, y arranca apagado para una administración sin listar", async () => {
      setAdminMocks();

      await renderPage();

      const card = directorioCard();
      expect(within(card).getByRole("switch", { name: "Aparecer en el directorio del municipio" })).not.toBeChecked();
      expect(within(card).getByText("el nombre de la entidad")).toBeInTheDocument();
      expect(within(card).getByText("vuestras actividades abiertas a cualquiera")).toBeInTheDocument();
      expect(within(card).getByText("personas, comunidades ni cifras de ningún tipo.")).toBeInTheDocument();
      expect(within(card).getByText("El teléfono de la entidad, nunca el de una persona.")).toBeInTheDocument();
    });

    it("encenderlo pide confirmación y solo entonces manda listed_in_directory: true", async () => {
      setAdminMocks();
      const mutate = vi.fn();
      useUpdateOrganizationMock.mockReturnValue({ ...idleMutation(), mutate });
      const user = userEvent.setup();

      await renderPage();
      await user.click(screen.getByRole("switch", { name: "Aparecer en el directorio del municipio" }));

      expect(mutate).not.toHaveBeenCalled();
      const dialog = screen.getByRole("alertdialog", { name: "¿Aparecer en el directorio?" });
      await user.click(within(dialog).getByRole("button", { name: "Aparecer en el directorio" }));

      expect(mutate).toHaveBeenCalledWith({ listed_in_directory: true }, expect.anything());
    });

    it("cancelar la confirmación no manda nada", async () => {
      setAdminMocks();
      const mutate = vi.fn();
      useUpdateOrganizationMock.mockReturnValue({ ...idleMutation(), mutate });
      const user = userEvent.setup();

      await renderPage();
      await user.click(screen.getByRole("switch", { name: "Aparecer en el directorio del municipio" }));
      const dialog = screen.getByRole("alertdialog", { name: "¿Aparecer en el directorio?" });
      await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

      expect(mutate).not.toHaveBeenCalled();
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    it("si encenderlo falla, el error se lee dentro del diálogo", async () => {
      setAdminMocks();
      useUpdateOrganizationMock.mockReturnValue({
        ...idleMutation(),
        isError: true,
        error: { kind: "invalido", message: "x", detail: "La entidad no está verificada." },
      });
      const user = userEvent.setup();

      await renderPage();
      await user.click(screen.getByRole("switch", { name: "Aparecer en el directorio del municipio" }));

      const dialog = screen.getByRole("alertdialog");
      expect(within(dialog).getByRole("alert")).toHaveTextContent("La entidad no está verificada.");
    });

    it("una administración ya listada puede apagarlo sin confirmación", async () => {
      setAdminMocks();
      useOrganizationMock.mockReturnValue({
        data: buildOrganization({ org_type: "administracion", listed_in_directory: true }),
        isError: false,
        error: null,
      });
      const mutate = vi.fn();
      useUpdateOrganizationMock.mockReturnValue({ ...idleMutation(), mutate });
      const user = userEvent.setup();

      await renderPage();
      const toggle = screen.getByRole("switch", { name: "Aparecer en el directorio del municipio" });
      expect(toggle).toBeChecked();
      await user.click(toggle);

      expect(mutate).toHaveBeenCalledWith({ listed_in_directory: false });
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    it("guarda la ficha pública con los cuatro campos", async () => {
      setAdminMocks();
      useOrganizationMock.mockReturnValue({
        data: buildOrganization({ org_type: "administracion", public_description: "Hola" }),
        isError: false,
        error: null,
      });
      const mutate = vi.fn();
      useUpdateOrganizationMock.mockReturnValue({ ...idleMutation(), mutate });
      const user = userEvent.setup();

      await renderPage();
      const card = directorioCard();
      expect(within(card).getByText("4 de 1000 caracteres")).toBeInTheDocument();
      await user.type(within(card).getByLabelText("Web pública (https)"), "https://alfaville.test/quienes");
      await user.type(within(card).getByLabelText("Correo público"), "info@alfaville.test");
      await user.type(within(card).getByLabelText("Teléfono público de la entidad"), "943 123 456");
      await user.click(within(card).getByRole("button", { name: "Guardar directorio" }));

      expect(mutate).toHaveBeenCalledWith({
        public_description: "Hola",
        public_website: "https://alfaville.test/quienes",
        public_email: "info@alfaville.test",
        public_phone: "943 123 456",
      });
    });

    it("una web que no es https y un teléfono inválido se avisan y no se guardan", async () => {
      setAdminMocks();
      const mutate = vi.fn();
      useUpdateOrganizationMock.mockReturnValue({ ...idleMutation(), mutate });
      const user = userEvent.setup();

      await renderPage();
      const card = directorioCard();
      await user.type(within(card).getByLabelText("Web pública (https)"), "http://x.es");
      await user.type(within(card).getByLabelText("Teléfono público de la entidad"), "abc");

      expect(within(card).getByText("La web tiene que empezar por https://.")).toBeInTheDocument();
      expect(within(card).getByRole("button", { name: "Guardar directorio" })).toBeDisabled();
      expect(mutate).not.toHaveBeenCalled();
    });

    it.each(["asociacion", "ong"] as const)("una entidad de tipo %s no ve la tarjeta del directorio", async (orgType) => {
      setDefaultMocks();
      useOrganizationMock.mockReturnValue({
        data: buildOrganization({ org_type: orgType }),
        isError: false,
        error: null,
      });

      await renderPage();

      expect(screen.queryByRole("heading", { name: "Directorio del municipio" })).not.toBeInTheDocument();
      expect(screen.queryByRole("switch", { name: "Aparecer en el directorio del municipio" })).not.toBeInTheDocument();
    });

    it("moderador no ve la tarjeta (el PATCH de la ficha es solo del titular)", async () => {
      setAdminMocks();

      await renderPage("moderador");

      expect(screen.queryByRole("heading", { name: "Directorio del municipio" })).not.toBeInTheDocument();
    });

    it("si la ficha no carga, lo dice", async () => {
      setAdminMocks();
      useOrganizationMock.mockReturnValue({ data: undefined, isError: true, error: new Error("x") });

      await renderPage();

      expect(screen.getByText("No se pudieron cargar los ajustes del directorio.")).toBeInTheDocument();
    });
  });
});
