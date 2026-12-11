import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { axe } from "@/test-utils/axe";
import { waitFor } from "@testing-library/react";

import { render, screen, within } from "@/test-utils/render";

const useEntityEventsMock = vi.hoisted(() => vi.fn());
const useCreateEventMock = vi.hoisted(() => vi.fn());
const useUpdateEventMock = vi.hoisted(() => vi.fn());
const useCancelEventMock = vi.hoisted(() => vi.fn());
const useEntityCommunitiesMock = vi.hoisted(() => vi.fn());
const useSearchPlacesMock = vi.hoisted(() => vi.fn());
const useEventMock = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/useEntityEvents", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useEntityEvents")>(
    "@/hooks/useEntityEvents",
  );
  return { ...actual, useEntityEvents: useEntityEventsMock };
});
vi.mock("@/hooks/useEventMutations", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useEventMutations")>(
    "@/hooks/useEventMutations",
  );
  return {
    ...actual,
    useCreateEvent: useCreateEventMock,
    useUpdateEvent: useUpdateEventMock,
    useCancelEvent: useCancelEventMock,
  };
});
vi.mock("@/hooks/useEntityCommunities", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useEntityCommunities")>(
    "@/hooks/useEntityCommunities",
  );
  return { ...actual, useEntityCommunities: useEntityCommunitiesMock };
});
vi.mock("@/hooks/usePlaces", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/usePlaces")>("@/hooks/usePlaces");
  return { ...actual, useSearchPlaces: useSearchPlacesMock };
});
vi.mock("@/hooks/useEvent", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useEvent")>("@/hooks/useEvent");
  return { ...actual, useEvent: useEventMock };
});

import { ActividadesTable } from "./ActividadesTable";

const EVENT_ROW = {
  id: "e1",
  title: "Salida al monte",
  starts_at: "2026-01-08T18:00:00Z",
  status: "scheduled",
  audience: "anyone",
  community: null,
  organizer: { user_id: 1, public_name: "Titular" },
  capacity: null,
  registered: 1,
  attended: 0,
  no_show: 0,
  suppressed: false,
};

const EVENT_DETAIL = {
  id: "e1",
  title: "Salida al monte",
  description: "Una ruta guiada",
  starts_at: "2026-01-08T18:00:00.000Z",
  ends_at: null,
  audience: "anyone",
  status: "scheduled",
  latitude: null,
  longitude: null,
  place: null,
  capacity: null,
  community: null,
};

function mutationDefaults(overrides: Record<string, unknown> = {}) {
  return { mutate: vi.fn(), isPending: false, isError: false, error: null, reset: vi.fn(), ...overrides };
}

afterEach(() => {
  useEntityEventsMock.mockReset();
  useCreateEventMock.mockReset();
  useUpdateEventMock.mockReset();
  useCancelEventMock.mockReset();
  useEntityCommunitiesMock.mockReset();
  useSearchPlacesMock.mockReset();
  useEventMock.mockReset();
});

function setDefaults() {
  useEntityEventsMock.mockReturnValue({ data: [EVENT_ROW], isError: false, error: null });
  useCreateEventMock.mockReturnValue(mutationDefaults());
  useUpdateEventMock.mockReturnValue(mutationDefaults());
  useCancelEventMock.mockReturnValue(mutationDefaults());
  useEntityCommunitiesMock.mockReturnValue({ data: [], isError: false, error: null });
  useSearchPlacesMock.mockReturnValue({ data: [], isError: false, error: null });
  useEventMock.mockReturnValue({ data: EVENT_DETAIL, isError: false, error: null });
}

describe("ActividadesTable — gestión de actividades", () => {
  it("canManage=false: no muestra «Nueva actividad» ni acciones por fila", () => {
    setDefaults();
    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage={false} />);

    expect(screen.queryByRole("button", { name: "Nueva actividad" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar actividad" })).not.toBeInTheDocument();
  });

  it("canManage=true: muestra «Nueva actividad» y, por fila, «Editar»/«Cancelar actividad»", () => {
    setDefaults();
    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);

    expect(screen.getByRole("button", { name: "Nueva actividad" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar actividad" })).toBeInTheDocument();
  });

  it("renderRowAction añade una acción por fila junto a «Editar», solo con canManage", () => {
    setDefaults();
    const action = vi.fn((event: { title: string }) => <button type="button">Extra {event.title}</button>);
    const { unmount } = render(
      <ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage renderRowAction={action} />,
    );
    expect(screen.getByRole("button", { name: "Extra Salida al monte" })).toBeInTheDocument();
    unmount();
    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage={false} renderRowAction={action} />);
    expect(screen.queryByRole("button", { name: /Extra/ })).not.toBeInTheDocument();
  });

  it("sin lista nominal, los contadores por debajo del umbral salen «<5», nunca vacíos (S-07)", () => {
    setDefaults();
    useEntityEventsMock.mockReturnValue({
      data: [{ ...EVENT_ROW, registered: null, attended: null, no_show: null, suppressed: true }],
      isError: false,
      error: null,
    });

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance={false} canManage={false} />);

    const fila = screen.getByText("Salida al monte").closest("tr");
    expect(fila).not.toBeNull();
    expect(within(fila as HTMLElement).getAllByText("<5")).toHaveLength(3);
  });

  it("con lista nominal, los contadores salen tal cual, también los ceros", () => {
    setDefaults();
    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage={false} />);

    const fila = screen.getByText("Salida al monte").closest("tr");
    const celdas = within(fila as HTMLElement).getAllByRole("cell").map((c) => c.textContent);
    expect(celdas).toEqual(expect.arrayContaining(["1", "0", "0"]));
    expect(within(fila as HTMLElement).queryByText("<5")).not.toBeInTheDocument();
  });

  it("una actividad ya cancelada no ofrece «Cancelar actividad»", () => {
    setDefaults();
    useEntityEventsMock.mockReturnValue({
      data: [{ ...EVENT_ROW, status: "cancelled" }],
      isError: false,
      error: null,
    });

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);

    expect(screen.queryByRole("button", { name: "Cancelar actividad" })).not.toBeInTheDocument();
    // Sí se puede seguir editando (p. ej. corregir el título).
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
  });

  it("«Nueva actividad» abre el diálogo y crear manda el payload esperado", async () => {
    setDefaults();
    const createMutate = vi.fn();
    useCreateEventMock.mockReturnValue(mutationDefaults({ mutate: createMutate }));
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Nueva actividad" }));

    const dialog = screen.getByRole("dialog", { name: "Nueva actividad" });
    await user.type(within(dialog).getByLabelText("Título"), "Ruta en bici");
    await user.type(within(dialog).getByLabelText("Empieza"), "2027-01-01T10:00");
    await user.click(within(dialog).getByRole("button", { name: "Guardar" }));

    expect(createMutate).toHaveBeenCalledTimes(1);
    const [fields] = createMutate.mock.calls[0];
    expect(fields.title).toBe("Ruta en bici");
    expect(fields.audience).toBe("anyone");
    expect(fields.community).toBeNull();
  });

  it("tras crear una actividad futura, el periodo se amplía para que se vea", async () => {
    // Una actividad nueva es **siempre** futura (el backend exige
    // `starts_at` en el futuro) y el periodo arranca en «Este mes», que
    // llega hasta hoy: sin ampliarlo, la actividad se creaba y
    // desaparecía de esta misma pantalla. Auditoría del panel, 2026-09-24.
    setDefaults();
    const createMutate = vi.fn((_fields, opciones) => opciones?.onSuccess?.());
    useCreateEventMock.mockReturnValue(mutationDefaults({ mutate: createMutate }));
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Nueva actividad" }));
    const dialog = screen.getByRole("dialog", { name: "Nueva actividad" });
    await user.type(within(dialog).getByLabelText("Título"), "Ruta en bici");
    await user.type(within(dialog).getByLabelText("Empieza"), "2027-01-01T10:00");
    await user.click(within(dialog).getByRole("button", { name: "Guardar" }));

    // La última llamada al hook de listado ya pide un periodo que llega a
    // 2027-01-01: es lo que hace visible la fila recién creada.
    await waitFor(() => {
      const [, periodo] = useEntityEventsMock.mock.calls.at(-1)!;
      expect(periodo.until >= "2027-01-01").toBe(true);
    });
  });

  it("«Editar» carga el detalle real y precarga el formulario", async () => {
    setDefaults();
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Editar" }));

    const dialog = screen.getByRole("dialog", { name: "Editar actividad" });
    expect(within(dialog).getByLabelText("Título")).toHaveValue("Salida al monte");
    // Al editar, audiencia/comunidad se pintan de solo lectura (el backend
    // no admite cambiarlas en un PATCH).
    expect(within(dialog).queryByLabelText("Quién se puede apuntar")).not.toBeInTheDocument();
  });

  it("crear: el nivel es opcional y arranca en «Todos los niveles»", async () => {
    setDefaults();
    const createMutate = vi.fn();
    useCreateEventMock.mockReturnValue(mutationDefaults({ mutate: createMutate }));
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Nueva actividad" }));
    const dialog = screen.getByRole("dialog", { name: "Nueva actividad" });
    const level = within(dialog).getByLabelText("Nivel");
    expect(level).toHaveValue("");
    expect(within(level).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Todos los niveles",
      "Principiante",
      "Intermedio",
      "Avanzado",
    ]);

    await user.type(within(dialog).getByLabelText("Título"), "Iniciación al pádel");
    await user.type(within(dialog).getByLabelText("Empieza"), "2027-01-01T10:00");
    await user.selectOptions(level, "beginner");
    await user.click(within(dialog).getByRole("button", { name: "Guardar" }));

    expect(createMutate.mock.calls[0][0].level).toBe("beginner");
  });

  it("editar: precarga el nivel y solo lo manda si cambia", async () => {
    setDefaults();
    useEventMock.mockReturnValue({ data: { ...EVENT_DETAIL, level: "advanced" }, isError: false, error: null });
    const updateMutate = vi.fn();
    useUpdateEventMock.mockReturnValue(mutationDefaults({ mutate: updateMutate }));
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Editar" }));
    const dialog = screen.getByRole("dialog", { name: "Editar actividad" });
    expect(within(dialog).getByLabelText("Nivel")).toHaveValue("advanced");

    await user.click(within(dialog).getByRole("button", { name: "Guardar" }));
    expect(updateMutate.mock.calls[0][0]).not.toHaveProperty("level");

    await user.selectOptions(within(dialog).getByLabelText("Nivel"), "");
    await user.click(within(dialog).getByRole("button", { name: "Guardar" }));
    expect(updateMutate.mock.calls[1][0].level).toBe("");
  });

  it("crear: por defecto «Para apuntarse», con aforo y enlace externo opcional", async () => {
    setDefaults();
    const createMutate = vi.fn();
    useCreateEventMock.mockReturnValue(mutationDefaults({ mutate: createMutate }));
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Nueva actividad" }));
    const dialog = screen.getByRole("dialog", { name: "Nueva actividad" });
    expect(within(dialog).getByRole("radio", { name: "Para apuntarse" })).toBeChecked();
    expect(within(dialog).getByLabelText("Aforo")).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText("Título"), "Ruta");
    await user.type(within(dialog).getByLabelText("Empieza"), "2027-01-01T10:00");
    await user.type(within(dialog).getByLabelText("Aforo"), "12");
    await user.type(within(dialog).getByLabelText("Enlace externo (opcional)"), "https://club.test/ruta");
    await user.click(within(dialog).getByRole("button", { name: "Guardar" }));

    const [fields] = createMutate.mock.calls[0];
    expect(fields).toMatchObject({
      capacity: 12,
      registration_mode: "signup",
      external_url: "https://club.test/ruta",
    });
  });

  it("crear informativa: oculta el aforo y no lo manda aunque se hubiera escrito", async () => {
    setDefaults();
    const createMutate = vi.fn();
    useCreateEventMock.mockReturnValue(mutationDefaults({ mutate: createMutate }));
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Nueva actividad" }));
    const dialog = screen.getByRole("dialog", { name: "Nueva actividad" });
    await user.type(within(dialog).getByLabelText("Título"), "Charla");
    await user.type(within(dialog).getByLabelText("Empieza"), "2027-01-01T10:00");
    await user.type(within(dialog).getByLabelText("Aforo"), "12");
    await user.click(within(dialog).getByRole("radio", { name: "Solo informativa" }));

    expect(within(dialog).queryByLabelText("Aforo")).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Sin inscripción, aforo, lista de espera ni acompañantes/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Guardar" }));

    const [fields] = createMutate.mock.calls[0];
    expect(fields.registration_mode).toBe("info");
    expect(fields.capacity).toBeNull();
  });

  it("el enlace externo solo admite https: avisa y bloquea «Guardar»", async () => {
    setDefaults();
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Nueva actividad" }));
    const dialog = screen.getByRole("dialog", { name: "Nueva actividad" });
    await user.type(within(dialog).getByLabelText("Título"), "Charla");
    await user.type(within(dialog).getByLabelText("Empieza"), "2027-01-01T10:00");
    await user.type(within(dialog).getByLabelText("Enlace externo (opcional)"), "http://club.test");

    expect(within(dialog).getByText("El enlace tiene que empezar por https://.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Guardar" })).toBeDisabled();
  });

  it("editar: modo y enlace solo viajan si cambian; a informativa va con aforo vacío", async () => {
    setDefaults();
    useEventMock.mockReturnValue({
      data: { ...EVENT_DETAIL, capacity: 20, registration_mode: "signup", external_url: "" },
      isError: false,
      error: null,
    });
    const updateMutate = vi.fn();
    useUpdateEventMock.mockReturnValue(mutationDefaults({ mutate: updateMutate }));
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Editar" }));
    const dialog = screen.getByRole("dialog", { name: "Editar actividad" });
    expect(within(dialog).getByRole("radio", { name: "Para apuntarse" })).toBeChecked();

    await user.click(within(dialog).getByRole("button", { name: "Guardar" }));
    expect(updateMutate.mock.calls[0][0]).not.toHaveProperty("registration_mode");
    expect(updateMutate.mock.calls[0][0]).not.toHaveProperty("external_url");

    await user.click(within(dialog).getByRole("radio", { name: "Solo informativa" }));
    await user.type(within(dialog).getByLabelText("Enlace externo (opcional)"), "https://club.test/info");
    await user.click(within(dialog).getByRole("button", { name: "Guardar" }));
    expect(updateMutate.mock.calls[1][0]).toMatchObject({
      registration_mode: "info",
      external_url: "https://club.test/info",
      capacity: null,
    });
  });

  it("editar una informativa: arranca en «Solo informativa», sin aforo", async () => {
    setDefaults();
    useEventMock.mockReturnValue({
      data: { ...EVENT_DETAIL, registration_mode: "info", external_url: "https://club.test/info" },
      isError: false,
      error: null,
    });
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Editar" }));
    const dialog = screen.getByRole("dialog", { name: "Editar actividad" });

    expect(within(dialog).getByRole("radio", { name: "Solo informativa" })).toBeChecked();
    expect(within(dialog).queryByLabelText("Aforo")).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("Enlace externo (opcional)")).toHaveValue("https://club.test/info");
  });

  it("si el backend rechaza el paso a informativa (ya hay gente), su detail sale literal", async () => {
    setDefaults();
    useUpdateEventMock.mockReturnValue(
      mutationDefaults({
        isError: true,
        error: {
          kind: "invalido",
          message: "Revisa los datos",
          detail: "Ya hay gente apuntada: no puede pasar a ser solo informativa.",
        },
      }),
    );
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Editar" }));
    const dialog = screen.getByRole("dialog", { name: "Editar actividad" });

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Ya hay gente apuntada: no puede pasar a ser solo informativa.",
    );
  });

  it("«Cancelar actividad» pide confirmación antes de llamar a la mutación", async () => {
    setDefaults();
    const cancelMutate = vi.fn();
    useCancelEventMock.mockReturnValue(mutationDefaults({ mutate: cancelMutate }));
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Cancelar actividad" }));

    expect(cancelMutate).not.toHaveBeenCalled();
    const confirmDialog = screen.getByRole("alertdialog");
    expect(within(confirmDialog).getByText(/Salida al monte/)).toBeInTheDocument();

    await user.click(within(confirmDialog).getByRole("button", { name: "Cancelar actividad" }));
    expect(cancelMutate).toHaveBeenCalledWith("e1", expect.anything());
  });

  it("arranca en «Este mes y próximos»: el periodo llega por delante de hoy (informe, error 10)", () => {
    setDefaults();
    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);

    const [, periodo] = useEntityEventsMock.mock.calls[0];
    const hoy = new Date();
    const dentroDeUnaSemana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 7);
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    expect(periodo.until >= iso(dentroDeUnaSemana)).toBe(true);
    expect(screen.getByRole("button", { name: "Este mes y próximos" })).toHaveAttribute("aria-pressed", "true");
  });

  it("mientras se cancela, el botón de confirmar está deshabilitado y no lanza otra petición", async () => {
    setDefaults();
    const cancelMutate = vi.fn();
    useCancelEventMock.mockReturnValue(mutationDefaults({ mutate: cancelMutate, isPending: true }));
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Cancelar actividad" }));
    const confirmar = within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancelar actividad" });
    expect(confirmar).toBeDisabled();
    await user.dblClick(confirmar);
    expect(cancelMutate).not.toHaveBeenCalled();
  });

  it("el error de cancelar se pinta dentro del ConfirmDialog", async () => {
    setDefaults();
    useCancelEventMock.mockReturnValue(
      mutationDefaults({
        isError: true,
        error: { kind: "sin_permiso", message: "No tienes permiso para gestionar esta actividad." },
      }),
    );
    const user = userEvent.setup();

    render(<ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />);
    await user.click(screen.getByRole("button", { name: "Cancelar actividad" }));

    expect(screen.getByRole("alert")).toHaveTextContent("No tienes permiso para gestionar esta actividad.");
  });

  it("axe: sin violaciones de accesibilidad con el diálogo de creación abierto", async () => {
    setDefaults();
    const user = userEvent.setup();

    const { container } = render(
      <ActividadesTable orgId={7} slug="alfaville" canOpenAttendance canManage />,
    );
    await user.click(screen.getByRole("button", { name: "Nueva actividad" }));

    expect(await axe(container)).toHaveNoViolations();
  });
});
