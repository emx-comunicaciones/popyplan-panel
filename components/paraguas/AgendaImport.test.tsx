import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
const templateMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});
vi.mock("@/hooks/useAgenda", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useAgenda")>("@/hooks/useAgenda");
  return { ...actual, downloadAgendaTemplate: templateMock };
});

import { AgendaImport } from "./AgendaImport";

afterEach(() => {
  apiFetchMock.mockReset();
  templateMock.mockReset();
});

function preview(overrides: object = {}) {
  return {
    token: "tok", expires_in: 1800, source: "csv", total: 3, valid: 2, invalid: 1, ignored: 0, will_create: 1, will_update: 1,
    rows: [
      { row: 2, uid: "a", action: "create", data: { title: "Feria", starts_at: "2027-01-10T10:00:00+01:00" }, image_url: "", errors: [], warnings: ["Categoría desconocida: va como texto libre."] },
      { row: 3, uid: "b", action: "update", data: { title: "Concierto", starts_at: "2027-01-12T20:00:00+01:00" }, image_url: "", errors: [], warnings: [] },
      { row: 4, uid: "c", action: "create", data: { title: "Roto" }, image_url: "", errors: [{ field: "starts_at", message: "Fecha de inicio no válida." }], warnings: [] },
    ],
    ...overrides,
  };
}

async function upload() {
  const file = new File(["a;b"], "agenda.csv", { type: "text/csv" });
  await userEvent.upload(screen.getByLabelText("Fichero CSV, Excel o ICS"), file);
  await userEvent.click(screen.getByRole("button", { name: "Revisar la agenda" }));
}

describe("AgendaImport", () => {
  it("recorre los tres pasos: subir, revisar con errores por fila, publicar omitiendo inválidas y resumen", async () => {
    apiFetchMock.mockImplementation(async (path: string, options: { body?: unknown }) => {
      if (path.endsWith("/import/preview/")) return preview();
      if (path.endsWith("/import/commit/")) return { created: 1, updated: 1, unchanged: 0, skipped_cancelled: 0, images: 0, total: 3, _sent: options.body };
      throw new Error(path);
    });
    render(<AgendaImport orgId={9} slug="ayto" />);
    expect(screen.getByLabelText("Fichero CSV, Excel o ICS")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revisar la agenda" })).toBeDisabled();

    await upload();
    expect(await screen.findByText("Resultado de la revisión")).toBeInTheDocument();
    expect(screen.getByText("Feria")).toBeInTheDocument();
    expect(screen.getByText(/Fecha de inicio no válida\./)).toBeInTheDocument();
    expect(screen.getByText(/Categoría desconocida/)).toBeInTheDocument();
    expect(screen.getByText("Actualizar")).toBeInTheDocument();

    // Con una fila inválida no se puede publicar hasta decidir omitirla.
    const publish = screen.getByRole("button", { name: "Publicar 2 actividades" });
    expect(publish).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/Omitir la fila con errores/));
    expect(publish).toBeEnabled();
    await userEvent.click(publish);

    expect(await screen.findByText("Agenda publicada")).toBeInTheDocument();
    const commitCall = apiFetchMock.mock.calls.find(([p]) => String(p).endsWith("/import/commit/"));
    expect(commitCall?.[1].body).toEqual({ token: "tok", skip_invalid: true });
    expect(screen.getByRole("link", { name: "Ver la agenda" })).toHaveAttribute("href", "/paraguas/ayto/actividades");
  });

  it("filtra solo las filas con errores o avisos", async () => {
    apiFetchMock.mockResolvedValue(preview());
    render(<AgendaImport orgId={9} slug="ayto" />);
    await upload();
    await screen.findByText("Resultado de la revisión");
    await userEvent.click(screen.getByLabelText("Mostrar solo filas con errores o avisos"));
    expect(screen.queryByText("Concierto")).not.toBeInTheDocument();
    expect(screen.getByText("Roto")).toBeInTheDocument();
  });

  it("rechaza ficheros de otro tipo sin llamar al backend", async () => {
    render(<AgendaImport orgId={9} slug="ayto" />);
    await userEvent.upload(screen.getByLabelText("Fichero CSV, Excel o ICS"), new File(["x"], "agenda.pdf"), { applyAccept: false });
    expect(screen.getByRole("alert")).toHaveTextContent("El fichero tiene que ser .csv, .xlsx o .ics.");
    expect(screen.getByRole("button", { name: "Revisar la agenda" })).toBeDisabled();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("origen por URL: solo https y manda ics_url", async () => {
    apiFetchMock.mockResolvedValue(preview({ source: "ics" }));
    render(<AgendaImport orgId={9} slug="ayto" />);
    await userEvent.click(screen.getByLabelText("Calendario iCal por URL"));
    await userEvent.type(screen.getByLabelText("Dirección del calendario (https://…)"), "http://x.test/a.ics");
    expect(screen.getByText("La dirección tiene que empezar por https://.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revisar la agenda" })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Dirección del calendario (https://…)"));
    await userEvent.type(screen.getByLabelText("Dirección del calendario (https://…)"), "https://x.test/a.ics");
    await userEvent.click(screen.getByRole("button", { name: "Revisar la agenda" }));
    await screen.findByText("Resultado de la revisión");
    expect((apiFetchMock.mock.calls[0][1].body as FormData).get("ics_url")).toBe("https://x.test/a.ics");
  });

  it("muestra el error literal de la vista previa y permite descargar la plantilla", async () => {
    const { ApiError } = await import("@/lib/api/client");
    apiFetchMock.mockRejectedValue(new ApiError(400, { detail: "El fichero supera el máximo de 1000 filas." }));
    templateMock.mockResolvedValue(undefined);
    render(<AgendaImport orgId={9} slug="ayto" />);
    await userEvent.click(screen.getByRole("button", { name: "Descargar plantilla CSV" }));
    expect(templateMock).toHaveBeenCalledWith(9);
    await upload();
    expect(await screen.findByText("El fichero supera el máximo de 1000 filas.")).toBeInTheDocument();
  });

  it("caducidad al publicar: avisa y deja empezar de nuevo", async () => {
    const { ApiError } = await import("@/lib/api/client");
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path.endsWith("/import/preview/")) return preview({ invalid: 0, valid: 3, rows: [preview().rows[0]] });
      throw new ApiError(404, { detail: "caducada" });
    });
    render(<AgendaImport orgId={9} slug="ayto" />);
    await upload();
    await userEvent.click(await screen.findByRole("button", { name: /Publicar/ }));
    expect(await screen.findByText(/La revisión ha caducado/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Empezar de nuevo" }));
    await waitFor(() => expect(screen.getByLabelText("Fichero CSV, Excel o ICS")).toBeInTheDocument());
  });
});
