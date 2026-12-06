import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";

const apiFetchMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock };
});

import { GraciasPanel, POLL_TIMEOUT_MS } from "./GraciasPanel";

const NONE = { plan: "none", status: "none", current_period_end: null, cancel_at_period_end: false, exempt: false, enforced: true, can_create_events: false, can_own_community: false };

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => {
  vi.useRealTimers();
  apiFetchMock.mockReset();
});

describe("GraciasPanel", () => {
  it("consulta /me/ cada 2 s hasta ver el acceso activo", async () => {
    apiFetchMock
      .mockResolvedValueOnce(NONE)
      .mockResolvedValue({ ...NONE, plan: "organizer", status: "active", can_create_events: true });
    render(<GraciasPanel />);
    expect(await screen.findByText("Confirmando tu pago…")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(await screen.findByText("Tu suscripción está activa")).toBeInTheDocument();
    expect(screen.getByText("Ya puedes crear actividades desde la app.")).toBeInTheDocument();
    const calls = apiFetchMock.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(apiFetchMock.mock.calls.length).toBe(calls);
  });

  it("comunidad: menciona ser propietario de comunidades", async () => {
    apiFetchMock.mockResolvedValue({ ...NONE, plan: "community_owner", status: "trialing", can_own_community: true });
    render(<GraciasPanel />);
    expect(await screen.findByText(/ser propietario de comunidades desde la app/)).toBeInTheDocument();
  });

  it("si no se activa en 30 s, dice que se está confirmando", async () => {
    apiFetchMock.mockResolvedValue(NONE);
    render(<GraciasPanel />);
    await screen.findByText("Confirmando tu pago…");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_TIMEOUT_MS + 100);
    });
    expect(await screen.findByText("Estamos confirmando tu pago")).toBeInTheDocument();
    const calls = apiFetchMock.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(apiFetchMock.mock.calls.length).toBe(calls);
  });
});
