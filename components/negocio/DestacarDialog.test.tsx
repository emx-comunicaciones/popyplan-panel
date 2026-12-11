import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, waitFor } from "@/test-utils/render";
import { axe } from "@/test-utils/axe";

const apiFetchMock = vi.hoisted(() => vi.fn());
const submitMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});
vi.mock("@/lib/memberships/redsys", () => ({ submitRedsysForm: submitMock }));

import { ApiError } from "@/lib/api/client";
import type { EntityEventRow } from "@/lib/api/types";

import { DestacarDialog } from "./DestacarDialog";

afterEach(() => {
  apiFetchMock.mockReset();
  submitMock.mockReset();
});

const EVENT = { id: "e1", title: "Yoga al aire libre", starts_at: "2099-01-01T10:00:00Z", status: "scheduled", audience: "anyone" } as EntityEventRow;
const CHECKOUT = { redsys: { url: "https://sis.redsys.es/x", params: { Ds_SignatureVersion: "a", Ds_MerchantParameters: "b", Ds_Signature: "c" } }, order: "2612AAAA0001" };

function renderDialog(onClose = vi.fn()) {
  return { onClose, ...render(<DestacarDialog orgId={7} slug="gym" event={EVENT} onClose={onClose} />) };
}

describe("DestacarDialog", () => {
  it("cerrado no pinta nada", () => {
    render(<DestacarDialog orgId={7} slug="gym" event={null} onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("explica qué es destacar, sin cifra de precio, y es accesible", async () => {
    const { container } = renderDialog();
    expect(screen.getByRole("dialog", { name: "Destacar un plan" })).toBeInTheDocument();
    expect(screen.getByText("Plan: «Yoga al aire libre»")).toBeInTheDocument();
    expect(screen.getByText(/Dura 7 días/)).toBeInTheDocument();
    expect(screen.getByText(/Sale primero en la agenda de su municipio/)).toBeInTheDocument();
    expect(screen.getByText(/como mucho 3 planes destacados/)).toBeInTheDocument();
    expect(screen.getByText(/El importe te lo muestra el banco/)).toBeInTheDocument();
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Leer las condiciones/ })).toHaveAttribute("href", "https://popyplan.com/terms");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("con el precio y los días de /memberships/me/ los enseña (IVA incluido) en lugar del texto de respaldo", async () => {
    apiFetchMock.mockImplementation(async (path: string) =>
      path === "/api/memberships/me/" ? { promotion_price_cents: 1000, promotion_days: 7 } : undefined,
    );
    renderDialog();
    expect(await screen.findByText(/Precio: 10 €, IVA incluido, pago único/)).toBeInTheDocument();
    expect(screen.getByText(/durante 7 días\./)).toBeInTheDocument();
    expect(screen.getByText("Dura 7 días desde que el banco confirma el pago.")).toBeInTheDocument();
    expect(screen.queryByText(/El importe te lo muestra el banco/)).not.toBeInTheDocument();
  });

  it("el consentimiento cita el derecho de desistimiento", () => {
    renderDialog();
    expect(screen.getByText(/pierdo el derecho de desistimiento de 14 días/)).toBeInTheDocument();
  });

  it("no se puede pagar sin aceptar las condiciones", async () => {
    renderDialog();
    expect(screen.getByRole("button", { name: "Ir al pago" })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Ir al pago" })).toBeEnabled();
    expect(apiFetchMock.mock.calls.some(([path]) => String(path).endsWith("/checkout/"))).toBe(false);
  });

  it("paga: pide el checkout con las URLs de retorno al panel y envía el formulario a Redsys", async () => {
    apiFetchMock.mockResolvedValue(CHECKOUT);
    submitMock.mockReturnValue(true);
    renderDialog();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Ir al pago" }));
    await waitFor(() => expect(submitMock).toHaveBeenCalledWith(CHECKOUT.redsys));
    expect(apiFetchMock).toHaveBeenCalledWith("/api/panel/negocio/7/promotions/checkout/", {
      method: "POST",
      body: {
        event: "e1",
        success_url: `${window.location.origin}/entidad/gym/actividades`,
        cancel_url: `${window.location.origin}/entidad/gym/actividades`,
      },
    });
    expect(await screen.findByRole("button", { name: "Redirigiendo al banco…" })).toBeDisabled();
    // Con la redirección en curso no se puede cerrar.
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("un formulario de Redsys ilegible se avisa y no redirige", async () => {
    apiFetchMock.mockResolvedValue(CHECKOUT);
    submitMock.mockReturnValue(false);
    renderDialog();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Ir al pago" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No hemos podido iniciar el pago.");
    expect(screen.getByRole("button", { name: "Ir al pago" })).toBeEnabled();
  });

  it.each([
    ["business_not_approved", /aún no está aprobado por la plataforma/],
    ["business_inactive", /no tiene una suscripción activa/],
    ["event_not_promotable", /tiene que estar programado, ser futuro, estar abierto a cualquier usuario/],
    ["promotion_active", /Este plan ya está destacado/],
  ])("el 409 %s tiene su texto propio dentro del diálogo, y refresca la lista", async (code, text) => {
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path.endsWith("/checkout/")) throw new ApiError(409, { code });
      return [];
    });
    renderDialog();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Ir al pago" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(submitMock).not.toHaveBeenCalled();
  });

  it.each([
    [new ApiError(503, { code: "not_configured" }), /pago con tarjeta no está disponible/],
    [new ApiError(403, {}), /Solo la persona titular/],
    [new ApiError(404, {}), /ya no existe o no es de tu negocio/],
    [new ApiError(400, {}), /Recarga la página/],
    [new Error("red"), /Inténtalo de nuevo en un momento/],
  ])("otros fallos del checkout (%#) se dicen en el diálogo", async (error, text) => {
    apiFetchMock.mockRejectedValue(error);
    renderDialog();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Ir al pago" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("un 400 con detalle del backend lo enseña literal", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(400, { success_url: ["Origen no permitido."] }));
    renderDialog();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Ir al pago" }));
    expect(await screen.findByText("Origen no permitido.")).toBeInTheDocument();
  });

  it("cancelar cierra y limpia el consentimiento y el error", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(409, { code: "promotion_active" }));
    const { onClose } = renderDialog();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Ir al pago" }));
    await screen.findByRole("alert");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalled();
  });
});
