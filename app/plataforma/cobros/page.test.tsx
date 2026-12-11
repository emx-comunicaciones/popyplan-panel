import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.hoisted(() => vi.fn());
const fetchWithAuthMock = vi.hoisted(() => vi.fn());
const triggerMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock, fetchWithAuth: fetchWithAuthMock };
});
vi.mock("@/lib/download/triggerDownload", () => ({ triggerDownload: triggerMock }));

const getServerSessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ getServerSession: getServerSessionMock }));

import { ApiError } from "@/lib/api/client";
import { fireEvent, render, screen, waitFor, within } from "@/test-utils/render";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test-utils/axe";
import { NextRedirectSignal } from "@/test-utils/nextNavigationMock";
import { buildMe } from "@/test-utils/fixtures/me";
import { buildPlatformRole } from "@/test-utils/fixtures/platformRole";
import { buildPlatformCharge } from "@/test-utils/fixtures/platformBusiness";

import PlataformaCobrosPage, { generateMetadata } from "./page";

afterEach(() => {
  getServerSessionMock.mockReset();
  apiFetchMock.mockReset();
  fetchWithAuthMock.mockReset();
  triggerMock.mockReset();
});

const OPEN = buildPlatformCharge();
const DONE = buildPlatformCharge({
  id: 22, order: "2612BBBB0002", plan: "business", kind: "renewal", amount_cents: 2420, base_cents: 2000, vat_cents: 420,
  invoice_number: "F-2026-014", invoiced_at: "2026-12-10T10:00:00Z", has_invoice: true,
});
const NO_FISCAL = buildPlatformCharge({
  id: 23, order: "2612CCCC0003", plan: "rara", kind: "otra", processed_at: null,
  business: { id: 12, name: "Sin Datos", cif: "A1", legal_name: "", billing_address: "", billing_postal_code: "", billing_city: "", billing_email: "" },
});
const NO_BUSINESS = buildPlatformCharge({ id: 24, order: "2612DDDD0004", business: null });

function mockApi(charges = [OPEN, DONE], extra: (path: string, options?: { method?: string; body?: unknown }) => unknown = () => undefined) {
  apiFetchMock.mockImplementation(async (path: string, options?: { method?: string; body?: unknown }) => {
    const custom = extra(path, options);
    if (custom instanceof Error) throw custom;
    if (custom !== undefined) return custom;
    return charges;
  });
}

async function renderPage(role: string | null = "superadmin") {
  getServerSessionMock.mockResolvedValue({
    token: "t",
    me: buildMe({ org_memberships: [] }),
    platformRole: buildPlatformRole(role),
  });
  return render(await PlataformaCobrosPage());
}

describe("PlataformaCobrosPage", () => {
  it("expone el título de la página vía generateMetadata", async () => {
    expect((await generateMetadata()).title).toBe("Cobros");
  });

  it("no tiene violaciones de accesibilidad (axe), tampoco con el diálogo de la factura abierto", async () => {
    mockApi();
    const { container } = await renderPage();
    await screen.findByText("2612AAAA0001");
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole("button", { name: "Adjuntar la factura del pedido 2612AAAA0001" }));
    expect(await axe(container)).toHaveNoViolations();
  });

  it("enseña datos fiscales, importes y el estado de factura de cada cobro", async () => {
    mockApi([OPEN, DONE, NO_FISCAL, NO_BUSINESS]);
    await renderPage();
    const rows = (await screen.findAllByRole("row")).slice(1);
    expect(within(rows[0]).getByText("Gym Norte SL")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Calle Mayor 1")).toBeInTheDocument();
    expect(within(rows[0]).getByText("20001 Donostia")).toBeInTheDocument();
    expect(within(rows[0]).getByText("admin@gym.test")).toBeInTheDocument();
    expect(within(rows[0]).getByText("60,50 €")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Base 50 € + IVA 10,50 € = 60,50 €")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Sin factura")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Facturado")).toBeInTheDocument();
    expect(within(rows[1]).getByText(/F-2026-014/)).toBeInTheDocument();
    expect(within(rows[1]).getByRole("button", { name: "Sustituir la factura del pedido 2612BBBB0002" })).toBeInTheDocument();
    // Sin datos fiscales, con plan/tipo desconocidos y sin fecha; sin negocio.
    expect(within(rows[2]).getByText("Sin datos fiscales")).toBeInTheDocument();
    expect(within(rows[2]).getByText("rara")).toBeInTheDocument();
    expect(within(rows[3]).getAllByText("—").length).toBeGreaterThan(0);
  });

  it("distingue los cobros de plan destacado con su actividad, y sin ella", async () => {
    const PROMO = buildPlatformCharge({ id: 31, order: "2612PPPP0031", plan: "", kind: "promotion", event: { id: "e1", title: "Yoga al aire libre" } });
    const PROMO_NO_EVENT = buildPlatformCharge({ id: 32, order: "2612PPPP0032", plan: "", kind: "promotion", event: null });
    mockApi([PROMO, PROMO_NO_EVENT]);
    await renderPage();
    const rows = (await screen.findAllByRole("row")).slice(1);
    expect(within(rows[0]).getByText("Actividad «Yoga al aire libre»")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Plan destacado")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Plan destacado")).toBeInTheDocument();
    expect(within(rows[1]).queryByText(/Actividad «/)).not.toBeInTheDocument();
  });

  it("el filtro de facturados cambia la consulta", async () => {
    mockApi();
    await renderPage();
    await screen.findByText("2612AAAA0001");
    await userEvent.selectOptions(screen.getByLabelText("Factura"), "false");
    await waitFor(() => expect(apiFetchMock).toHaveBeenLastCalledWith("/api/panel/plataforma/cobros/?invoiced=false"));
    await userEvent.selectOptions(screen.getByLabelText("Factura"), "");
    await waitFor(() => expect(apiFetchMock).toHaveBeenLastCalledWith("/api/panel/plataforma/cobros/"));
  });

  it("exporta el CSV con el filtro vigente; un fallo se avisa", async () => {
    const user = userEvent.setup();
    mockApi();
    fetchWithAuthMock.mockResolvedValueOnce({ blob: async () => new Blob(["a;b"]), headers: new Headers() });
    await renderPage();
    await screen.findByText("2612AAAA0001");
    await user.selectOptions(screen.getByLabelText("Factura"), "true");
    await user.click(screen.getByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(fetchWithAuthMock).toHaveBeenCalledWith("/api/panel/plataforma/cobros/export/?invoiced=true"));
    await waitFor(() => expect(triggerMock).toHaveBeenCalledWith(expect.any(Blob), "cobros.csv"));

    fetchWithAuthMock.mockRejectedValueOnce(new ApiError(500, {}));
    await user.click(screen.getByRole("button", { name: "Exportar CSV" }));
    expect(await screen.findByText("No se pudo exportar el CSV.")).toBeInTheDocument();
  });

  it("adjunta la factura con número y PDF", async () => {
    const user = userEvent.setup();
    mockApi([OPEN], (_path, options) => (options?.method === "POST" ? { ...OPEN, has_invoice: true, invoice_number: "F-1" } : undefined));
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Adjuntar la factura del pedido 2612AAAA0001" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Factura del pedido 2612AAAA0001")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("Número de factura"), " F-1 ");
    const pdf = new File(["%PDF-1.4"], "factura.pdf", { type: "application/pdf" });
    await user.upload(within(dialog).getByLabelText("Factura en PDF"), pdf);
    await user.click(within(dialog).getByRole("button", { name: "Guardar factura" }));
    await waitFor(() => {
      const call = apiFetchMock.mock.calls.find(([, o]) => o?.method === "POST");
      expect(call?.[0]).toBe("/api/panel/plataforma/cobros/21/invoice/");
      const body = call?.[1].body as FormData;
      expect(body.get("number")).toBe("F-1");
      expect((body.get("file") as File).name).toBe("factura.pdf");
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("sustituir parte del número actual y avisa de que reemplaza", async () => {
    mockApi([DONE]);
    await renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Sustituir la factura del pedido 2612BBBB0002" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Ya hay una factura: la nueva la sustituye.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Número de factura")).toHaveValue("F-2026-014");
  });

  it("valida el PDF: falta, no es PDF o pesa demasiado, sin llamar al backend", async () => {
    const user = userEvent.setup();
    mockApi([OPEN]);
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Adjuntar la factura del pedido 2612AAAA0001" }));
    const dialog = screen.getByRole("dialog");
    const number = within(dialog).getByLabelText("Número de factura");
    const file = within(dialog).getByLabelText("Factura en PDF");
    await user.type(number, "F-1");

    await user.click(within(dialog).getByRole("button", { name: "Guardar factura" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Elige el PDF de la factura.");

    fireEvent.change(file, { target: { files: [new File(["x"], "nota.txt", { type: "text/plain" })] } });
    await user.click(within(dialog).getByRole("button", { name: "Guardar factura" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("El fichero tiene que ser un PDF.");

    const big = new File(["x"], "grande.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: 6 * 1024 * 1024 });
    fireEvent.change(file, { target: { files: [big] } });
    await user.click(within(dialog).getByRole("button", { name: "Guardar factura" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("El PDF pesa más de 5 MB.");
    expect(apiFetchMock.mock.calls.some(([, o]) => o?.method === "POST")).toBe(false);
  });

  it("un error del backend al adjuntar sale literal en el diálogo; cancelar cierra", async () => {
    const user = userEvent.setup();
    mockApi([OPEN], (_path, options) => (options?.method === "POST" ? new ApiError(400, { file: ["El fichero no es un PDF."] }) : undefined));
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Adjuntar la factura del pedido 2612AAAA0001" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Número de factura"), "F-1");
    await user.upload(within(dialog).getByLabelText("Factura en PDF"), new File(["%PDF"], "f.pdf", { type: "application/pdf" }));
    await user.click(within(dialog).getByRole("button", { name: "Guardar factura" }));
    expect(await within(dialog).findByText("El fichero no es un PDF.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("estados: cargando, vacío y error", async () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));
    const first = await renderPage();
    expect(screen.getByText("Cargando cobros…")).toBeInTheDocument();
    first.unmount();

    mockApi([]);
    const second = await renderPage();
    expect(await screen.findByText("No hay cobros con ese filtro")).toBeInTheDocument();
    second.unmount();

    apiFetchMock.mockRejectedValue(new ApiError(500, {}));
    await renderPage();
    expect(await screen.findByText("No se pudieron cargar los cobros")).toBeInTheDocument();
  });

  it("solo el superadmin: moderación, verificación y soporte ven «Sin acceso» y no se pide nada", async () => {
    for (const role of ["moderator", "verifier", "support"]) {
      apiFetchMock.mockClear();
      const { unmount } = await renderPage(role);
      expect(screen.getByText("Sin acceso")).toBeInTheDocument();
      expect(apiFetchMock).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("sin sesión redirige a /login; sin rol de plataforma, a /", async () => {
    getServerSessionMock.mockResolvedValue(null);
    await expect(PlataformaCobrosPage()).rejects.toEqual(
      expect.objectContaining({ url: "/login" } satisfies Partial<NextRedirectSignal>),
    );
    getServerSessionMock.mockResolvedValue({ token: "t", me: buildMe({ org_memberships: [] }), platformRole: buildPlatformRole(null) });
    await expect(PlataformaCobrosPage()).rejects.toEqual(
      expect.objectContaining({ url: "/" } satisfies Partial<NextRedirectSignal>),
    );
  });
});
