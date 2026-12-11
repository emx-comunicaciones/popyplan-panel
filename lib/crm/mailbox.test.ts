import { describe, expect, it } from "vitest";

import { MAILBOX_WATCH_MAX_MS, defaultMailboxTab, shouldPollMailbox } from "./mailbox";

const idle = { running: false, last_run_at: "2026-12-10T07:00:00Z" };

describe("buzón: sondeo del estado", () => {
  it("sondea mientras corre una pasada", () => {
    expect(shouldPollMailbox({ ...idle, running: true }, null, 0)).toBe(true);
  });

  it("sin pasada ni lectura lanzada, no sondea", () => {
    expect(shouldPollMailbox(idle, null, 0)).toBe(false);
    expect(shouldPollMailbox(undefined, null, 0)).toBe(false);
  });

  it("tras «Leer ahora» espera a que aparezca una pasada nueva", () => {
    const watch = { baseline: idle.last_run_at, startedAt: 1000 };
    expect(shouldPollMailbox(idle, watch, 2000)).toBe(true);
    expect(shouldPollMailbox(undefined, watch, 2000)).toBe(true);
    expect(shouldPollMailbox({ running: false, last_run_at: "2026-12-10T08:00:00Z" }, watch, 2000)).toBe(false);
  });

  it("se rinde pasado el tope", () => {
    const watch = { baseline: idle.last_run_at, startedAt: 0 };
    expect(shouldPollMailbox(idle, watch, MAILBOX_WATCH_MAX_MS)).toBe(false);
  });
});

describe("buzón: pestaña inicial", () => {
  it("«Sin asignar» solo para quien actúa y tiene cola", () => {
    expect(defaultMailboxTab(true, 2)).toBe("unmatched");
    expect(defaultMailboxTab(true, 0)).toBe("matched");
    expect(defaultMailboxTab(false, 5)).toBe("matched");
  });
});
