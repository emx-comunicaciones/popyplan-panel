import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor, within } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";

const apiFetchMock = vi.hoisted(() => vi.fn());
const fetchWithAuthMock = vi.hoisted(() => vi.fn());
const triggerMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock, fetchWithAuth: fetchWithAuthMock };
});
vi.mock("@/lib/download/triggerDownload", () => ({ triggerDownload: triggerMock }));

import { ApiError } from "@/lib/api/client";

import { CobrosYFacturas } from "./CobrosYFacturas";

afterEach(() => {
  apiFetchMock.mockReset();
  fetchWithAuthMock.mockReset();
  triggerMock.mockReset();
});

const CHARGES = [
  { id: 1, order: "2612AAAA0001", plan: "business_plus", kind: "initial", amount_cents: 6050, base_cents: 5000, vat_cents: 1050,
    processed_at: "2026-12-09T10:00:00Z", invoice_number: "F-2026-014", invoiced_at: "2026-12-10T10:00:00Z", has_invoice: true },
  { id: 2, order: "2701BBBB0002", plan: "business", kind: "renewal", amount_cents: 2420, base_cents: 2000, vat_cents: 420,
    processed_at: "2027-01-09T10:00:00Z", invoice_number: "", invoiced_at: null, has_invoice: false },
  { id: 3, order: "2702CCCC0003", plan: "otro_plan", kind: "otra", amount_cents: 1210, base_cents: 1000, vat_cents: 210,
    processed_at: null, invoice_number: "", invoiced_at: null, has_invoice: false },
];

describe("CobrosYFacturas", () => {
  it("lista los cobros con base, IVA y total; descarga si hay factura y avisa si aún no", async () => {
    apiFetchMock.mockResolvedValue(CHARGES);
    const { container } = render(<CobrosYFacturas />);
    expect(await screen.findByText(/Alta de la suscripción/)).toBeInTheDocument();
    expect(screen.getByText("Negocio con comunidades")).toBeInTheDocument();
    expect(screen.getByText(/Base 50 € \+ IVA 10,50 € = 60,50 €/)).toBeInTheDocument();
    expect(screen.getByText("Factura F-2026-014")).toBeInTheDocument();
    expect(screen.getByText(/Renovación/)).toBeInTheDocument();
    // Cobro sin factura: el aviso, sin botón; un tipo y plan desconocidos caen a un texto neutro / al código.
    expect(screen.getAllByText("La factura estará disponible aquí.")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /Descargar/ })).toHaveLength(1);
    expect(screen.getByText(/Cobro$/)).toBeInTheDocument();
    expect(screen.getByText("otro_plan")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("distingue los cobros de plan destacado y dice qué actividad destacaron, sin tarifa", async () => {
    apiFetchMock.mockResolvedValue([
      { id: 4, order: "2703DDDD0004", plan: "", kind: "promotion", amount_cents: 1210, base_cents: 1000, vat_cents: 210,
        processed_at: "2027-03-01T10:00:00Z", invoice_number: "", invoiced_at: null, has_invoice: false,
        event: { id: "e1", title: "Yoga al aire libre" } },
      { id: 5, order: "2703EEEE0005", plan: "", kind: "promotion", amount_cents: 1210, base_cents: 1000, vat_cents: 210,
        processed_at: "2027-03-02T10:00:00Z", invoice_number: "", invoiced_at: null, has_invoice: false, event: null },
    ]);
    render(<CobrosYFacturas />);
    expect(await screen.findByText("Actividad «Yoga al aire libre»")).toBeInTheDocument();
    expect(screen.getAllByText(/Plan destacado/)).toHaveLength(2);
    expect(screen.queryByText(/Alta de la suscripción/)).not.toBeInTheDocument();
  });

  it("descarga la factura del cobro pagado", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockResolvedValue(CHARGES);
    fetchWithAuthMock.mockResolvedValue({ blob: async () => new Blob(["%PDF"]), headers: new Headers() });
    render(<CobrosYFacturas />);
    await user.click(await screen.findByRole("button", { name: "Descargar la factura F-2026-014" }));
    await waitFor(() => expect(fetchWithAuthMock).toHaveBeenCalledWith("/api/memberships/charges/1/invoice/"));
    await waitFor(() => expect(triggerMock).toHaveBeenCalledWith(expect.any(Blob), "factura-F-2026-014.pdf"));
  });

  it("un fallo al descargar se avisa junto al cobro", async () => {
    const user = userEvent.setup();
    apiFetchMock.mockResolvedValue([{ ...CHARGES[0], invoice_number: "" }]);
    fetchWithAuthMock.mockRejectedValue(new ApiError(404, {}));
    render(<CobrosYFacturas />);
    // Sin número de factura el nombre de reserva y la etiqueta usan el pedido.
    await user.click(await screen.findByRole("button", { name: "Descargar la factura 2612AAAA0001" }));
    const item = screen.getByRole("listitem");
    expect(await within(item).findByRole("alert")).toHaveTextContent("No hemos podido descargar la factura.");
  });

  it("sin cobros, con carga y con fallo de carga", async () => {
    apiFetchMock.mockResolvedValue([]);
    const first = render(<CobrosYFacturas />);
    expect(await screen.findByText(/Todavía no hay cobros/)).toBeInTheDocument();
    first.unmount();

    apiFetchMock.mockReturnValue(new Promise(() => {}));
    const second = render(<CobrosYFacturas />);
    expect(screen.getByText("Cargando tus cobros…")).toBeInTheDocument();
    second.unmount();

    apiFetchMock.mockRejectedValue(new ApiError(500, {}));
    render(<CobrosYFacturas />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No hemos podido cargar tus cobros.");
  });
});
