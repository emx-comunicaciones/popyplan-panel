import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});
const downloadMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/download/triggerDownload", () => ({ triggerDownload: downloadMock }));

import { ApiError } from "@/lib/api/client";
import type { CrmAiReport, CrmAiReportRow } from "@/lib/api/crmTypes";
import { axe } from "@/test-utils/axe";
import { callsTo } from "@/test-utils/fixtures/crm-d";
import { render, screen, waitFor, within } from "@/test-utils/render";

import { aiReportFilename } from "./AiReportDialog";
import { AiReportSection } from "./AiReportSection";

afterEach(() => {
  apiFetchMock.mockReset();
  downloadMock.mockReset();
  document.body.classList.remove("printing-ai-report");
});

const ROW: CrmAiReportRow = {
  id: 7,
  status: "done",
  created_at: "2026-12-01T09:30:00Z",
  finished_at: "2026-12-01T09:31:00Z",
  period_from: "2026-11-01",
  period_to: "2026-11-30",
  filters: {},
  created_by_name: "Ana Mendi",
  title: "Informe de noviembre",
};
const FULL: CrmAiReport = {
  ...ROW,
  content: "# Resumen\n\nSe contactó **30** entidades.\n\n- Punto uno\n\n| A | B |\n|---|---|\n| 1 | 2 |",
  error: "",
};

interface Routes {
  list?: CrmAiReportRow[];
  count?: number;
  detail?: (id: number) => CrmAiReport | Promise<CrmAiReport>;
  create?: () => unknown;
  remove?: () => unknown;
}

function route({ list = [ROW], count, detail = () => FULL, create, remove }: Routes = {}) {
  apiFetchMock.mockImplementation(async (path: string, init?: { method?: string }) => {
    const method = init?.method ?? "GET";
    const one = /\/reports\/ai\/(\d+)\//.exec(path);
    if (one && method === "DELETE") return remove ? remove() : undefined;
    if (one) return detail(Number(one[1]));
    if (method === "POST") return create ? create() : { id: 9, status: "pending" };
    return { count: count ?? list.length, next: null, previous: null, results: list };
  });
}

const PARAMS = { period: "month", owner: 3 };
const setup = (props: Partial<React.ComponentProps<typeof AiReportSection>> = {}) =>
  render(<AiReportSection params={PARAMS} pollMs={15} timeoutMs={400} {...props} />);

describe("Informe con IA", () => {
  it("explica qué hace y no tiene violaciones de accesibilidad (axe)", async () => {
    route();
    const { container } = setup();
    expect(screen.getByText(/Claude redacta un informe de dirección/)).toBeInTheDocument();
    await screen.findByRole("table", { name: "Informes con IA anteriores" });
    expect(await axe(container)).toHaveNoViolations();
  });

  it("crea el informe con los parámetros de la pantalla, muestra el estado y lo abre al terminar", async () => {
    let polls = 0;
    route({ detail: (id) => (id === 9 && ++polls < 3 ? { ...FULL, id: 9, status: "pending", content: "" } : { ...FULL, id: 9 }) });
    setup();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Crear informe con IA" }));
    expect(await screen.findByText("Generando informe…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear informe con IA" })).toBeDisabled();
    const [path, init] = callsTo(apiFetchMock, "/api/crm/reports/ai/?period", "POST")[0];
    expect(path).toBe("/api/crm/reports/ai/?period=month&owner=3");
    expect(init.body).toEqual(PARAMS);
    const dialog = await screen.findByRole("dialog", { name: "Informe de noviembre" });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    expect(within(dialog).getByRole("heading", { name: "Resumen" })).toBeInTheDocument();
    expect(within(dialog).getByText("30").tagName).toBe("STRONG");
    expect(within(dialog).getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("Generando informe…")).not.toBeInTheDocument();
    expect(polls).toBeGreaterThanOrEqual(3);
  });

  it.each([
    [503, "El informe con IA no está disponible ahora. Inténtalo más tarde."],
    [429, "Se ha alcanzado el límite diario de informes con IA. Vuelve a probar mañana."],
    [409, "Ya hay un informe generándose. Espera a que termine."],
  ])("con un %i avisa con un mensaje claro", async (status, text) => {
    route({
      create: () => {
        throw new ApiError(status, { code: "x" });
      },
    });
    setup();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Crear informe con IA" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("button", { name: "Crear informe con IA" })).toBeEnabled();
  });

  it("un informe que acaba en error lo dice y deja volver a intentarlo", async () => {
    route({ detail: (id) => ({ ...FULL, id, status: "error", content: "", error: "boom" }) });
    setup();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Crear informe con IA" }));
    expect(await screen.findByText("No se pudo generar el informe. Inténtalo de nuevo.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear informe con IA" })).toBeEnabled();
  });

  it("si falla el sondeo también avisa", async () => {
    route({
      detail: () => {
        throw new ApiError(500, null);
      },
    });
    setup();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Crear informe con IA" }));
    expect(await screen.findByText("No se pudo generar el informe. Inténtalo de nuevo.")).toBeInTheDocument();
  });

  it("tras el tope de espera avisa de que puede tardar y deja de sondear", async () => {
    route({ detail: (id) => ({ ...FULL, id, status: "pending", content: "" }) });
    setup({ timeoutMs: 120 });
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Crear informe con IA" }));
    expect(await screen.findByText(/Está tardando más de lo normal/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear informe con IA" })).toBeEnabled();
    const calls = callsTo(apiFetchMock, "/api/crm/reports/ai/9/").length;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(callsTo(apiFetchMock, "/api/crm/reports/ai/9/").length).toBe(calls);
  });

  it("lista los informes anteriores con fecha, periodo, autor y estado", async () => {
    route({
      list: [ROW, { ...ROW, id: 8, status: "pending", title: "" }, { ...ROW, id: 6, status: "error", title: "Roto" }],
    });
    setup();
    const table = await screen.findByRole("table", { name: "Informes con IA anteriores" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Ana Mendi");
    expect(rows[0]).toHaveTextContent("Listo");
    expect(rows[1]).toHaveTextContent("Generándose");
    expect(rows[2]).toHaveTextContent("Con error");
    expect(within(rows[1]).getByRole("button", { name: /Abrir Informe con IA/ })).toBeDisabled();
    expect(within(rows[0]).getByRole("button", { name: "Abrir Informe de noviembre" })).toBeEnabled();
  });

  it("sin informes y con error de carga lo dice", async () => {
    route({ list: [] });
    const { unmount } = setup();
    expect(await screen.findByText("Todavía no hay informes con IA.")).toBeInTheDocument();
    unmount();
    apiFetchMock.mockReset();
    apiFetchMock.mockRejectedValue(new ApiError(500, null));
    setup();
    expect(await screen.findByText("No se pudieron cargar los informes anteriores.")).toBeInTheDocument();
  });

  it("si el backend da 403 oculta el bloque entero", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(403, { detail: "No." }));
    setup();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Crear informe con IA" })).not.toBeInTheDocument());
    expect(screen.queryByText("Informe con IA")).not.toBeInTheDocument();
  });

  it("si crear da 403 también lo oculta", async () => {
    route({
      create: () => {
        throw new ApiError(403, null);
      },
    });
    setup();
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Crear informe con IA" }));
    await waitFor(() => expect(screen.queryByText("Informe con IA")).not.toBeInTheDocument());
  });

  it("pagina la lista de 5 en 5", async () => {
    route({ list: [ROW], count: 12 });
    setup();
    await screen.findByRole("table");
    expect(screen.getByText(/Página 1 de 3/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect(callsTo(apiFetchMock, "page=2&page_size=5")).not.toHaveLength(0));
  });

  it("abre un informe anterior, copia, descarga e imprime", async () => {
    route();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const print = vi.spyOn(window, "print").mockImplementation(() => {
      expect(document.body.classList.contains("printing-ai-report")).toBe(true);
    });
    setup();
    await userEvent.click(await screen.findByRole("button", { name: "Abrir Informe de noviembre" }));
    const dialog = await screen.findByRole("dialog", { name: "Informe de noviembre" });
    expect(within(dialog).getByText(/Creado por Ana Mendi/)).toBeInTheDocument();
    expect(within(dialog).getByText(/1 nov 2026/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Copiar" }));
    expect(writeText).toHaveBeenCalledWith(FULL.content);
    expect(await within(dialog).findByText("Copiado")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Descargar (.md)" }));
    expect(downloadMock).toHaveBeenCalledTimes(1);
    expect(downloadMock.mock.calls[0][1]).toBe("informe-de-noviembre.md");
    expect(await (downloadMock.mock.calls[0][0] as Blob).text()).toBe(FULL.content);
    await userEvent.click(within(dialog).getByRole("button", { name: "Imprimir" }));
    expect(print).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains("printing-ai-report")).toBe(false);
    expect(document.getElementById("ai-report-print")).toHaveTextContent("Informe de noviembre");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    print.mockRestore();
  });

  it("si no se puede copiar avisa", async () => {
    route();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("no")) },
      configurable: true,
    });
    setup();
    await userEvent.click(await screen.findByRole("button", { name: "Abrir Informe de noviembre" }));
    await userEvent.click(await screen.findByRole("button", { name: "Copiar" }));
    expect(await screen.findByText("No se pudo copiar.")).toBeInTheDocument();
  });

  it("no hay HTML crudo: las etiquetas del modelo se pintan como texto", async () => {
    route({ detail: (id) => ({ ...FULL, id, content: "Hola <img src=x onerror=alert(1)> [x](javascript:alert(1))" }) });
    setup();
    await userEvent.click(await screen.findByRole("button", { name: "Abrir Informe de noviembre" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.querySelector("img")).toBeNull();
    expect(dialog.querySelector("a[href^='javascript']")).toBeNull();
    expect(within(dialog).getByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
  });

  it("un informe en error muestra el aviso; uno pendiente, que sigue generándose; un fallo de carga, el error", async () => {
    route({ list: [ROW, { ...ROW, id: 6, status: "error", title: "Roto" }] });
    setup();
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path.includes("/ai/6/")) return { ...FULL, id: 6, title: "Roto", status: "error", content: "", error: "Sin cuota" };
      return { count: 2, next: null, previous: null, results: [ROW, { ...ROW, id: 6, status: "error", title: "Roto" }] };
    });
    await userEvent.click(await screen.findByRole("button", { name: "Abrir Roto" }));
    const dialog = await screen.findByRole("dialog", { name: "Roto" });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("No se pudo generar el informe");
    expect(within(dialog).getByText("Sin cuota")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Copiar" })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    apiFetchMock.mockImplementation(async (path: string) => {
      if (path.includes("/ai/7/")) return { ...FULL, status: "pending", content: "" };
      return { count: 1, next: null, previous: null, results: [ROW] };
    });
    await userEvent.click(screen.getByRole("button", { name: "Abrir Informe de noviembre" }));
    expect(await screen.findByText("Este informe sigue generándose.")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    apiFetchMock.mockImplementation(async (path: string) => {
      if (path.includes("/ai/7/")) throw new ApiError(404, null);
      return { count: 1, next: null, previous: null, results: [ROW] };
    });
    await userEvent.click(screen.getByRole("button", { name: "Abrir Informe de noviembre" }));
    expect(await screen.findByText("No existe o no la llevas tú.")).toBeInTheDocument();
  });

  it("borra con confirmación; el error se queda en el diálogo", async () => {
    let fail = true;
    route({
      remove: () => {
        if (fail) throw new ApiError(500, null);
        return undefined;
      },
    });
    setup();
    await userEvent.click(await screen.findByRole("button", { name: "Borrar Informe de noviembre" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Se borrará «Informe de noviembre»");
    expect(callsTo(apiFetchMock, "/api/crm/reports/ai/7/", "DELETE")).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole("button", { name: "Borrar informe" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    fail = false;
    await userEvent.click(within(dialog).getByRole("button", { name: "Borrar informe" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(callsTo(apiFetchMock, "/api/crm/reports/ai/7/", "DELETE")).toHaveLength(2);
  });

  it("cancelar el borrado no borra", async () => {
    route();
    setup();
    await userEvent.click(await screen.findByRole("button", { name: "Borrar Informe de noviembre" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(callsTo(apiFetchMock, "/api/crm/reports/ai/7/", "DELETE")).toHaveLength(0);
  });
});

describe("aiReportFilename", () => {
  it("quita tildes y símbolos y cae al id sin título", () => {
    expect(aiReportFilename({ id: 1, title: "Informe: Dirección · Año 2026" })).toBe("informe-direccion-ano-2026.md");
    expect(aiReportFilename({ id: 4, title: "" })).toBe("informe-ia-4.md");
  });
});
