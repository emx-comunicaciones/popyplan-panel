import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiFetchMock = vi.hoisted(() => vi.fn());
const fetchWithAuthMock = vi.hoisted(() => vi.fn());
const triggerMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: apiFetchMock, fetchWithAuth: fetchWithAuthMock };
});
vi.mock("@/lib/download/triggerDownload", () => ({ triggerDownload: triggerMock }));

import { ApiError } from "@/lib/api/client";
import { AGENDA } from "@/lib/api/endpoints";

import {
  downloadAgendaTemplate,
  useAgendaEvents,
  useAgendaImportCommit,
  useAgendaImportPreview,
} from "./useAgenda";
import { useCancelEvent, useCreateEvent, useUpdateEvent } from "./useEventMutations";

afterEach(() => {
  apiFetchMock.mockReset();
  fetchWithAuthMock.mockReset();
  triggerMock.mockReset();
});

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

const FILTERS = { status: "scheduled" as const, q: " feria ", from: "2026-12-01", to: "", page: 2 };

describe("agenda municipal", () => {
  it("lista paginada con filtros en la URL", async () => {
    apiFetchMock.mockResolvedValue({ count: 0, next: null, previous: null, results: [] });
    const { result } = renderHook(() => useAgendaEvents(9, FILTERS), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(`${AGENDA.LIST(9)}?status=scheduled&q=feria&from=2026-12-01&page=2`);
  });

  it("un array plano (no paginado) es un error, no una lista vacía", async () => {
    apiFetchMock.mockResolvedValue([]);
    const { result } = renderHook(() => useAgendaEvents(9, { ...FILTERS, page: 1 }), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("vista previa con fichero manda multipart", async () => {
    apiFetchMock.mockResolvedValue({ token: "t", rows: [] });
    const { result } = renderHook(() => useAgendaImportPreview(9), { wrapper });
    result.current.mutate({ file: new File(["x"], "a.csv") });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const [path, options] = apiFetchMock.mock.calls[0];
    expect(path).toBe(AGENDA.IMPORT_PREVIEW(9));
    expect((options.body as FormData).get("file")).toBeInstanceOf(File);
  });

  it("vista previa con URL manda ics_url", async () => {
    apiFetchMock.mockResolvedValue({ token: "t", rows: [] });
    const { result } = renderHook(() => useAgendaImportPreview(9), { wrapper });
    result.current.mutate({ icsUrl: " https://x.test/a.ics " });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect((apiFetchMock.mock.calls[0][1].body as FormData).get("ics_url")).toBe("https://x.test/a.ics");
  });

  it("publicar manda token y skip_invalid; 400 con filas inválidas lo distingue", async () => {
    apiFetchMock.mockResolvedValueOnce({ created: 1 });
    const { result } = renderHook(() => useAgendaImportCommit(9), { wrapper });
    result.current.mutate({ token: "t", skipInvalid: true });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(AGENDA.IMPORT_COMMIT(9), {
      method: "POST",
      body: { token: "t", skip_invalid: true },
    });

    apiFetchMock.mockRejectedValueOnce(new ApiError(400, { detail: "Hay filas con errores.", invalid: [] }));
    const other = renderHook(() => useAgendaImportCommit(9), { wrapper });
    other.result.current.mutate({ token: "t", skipInvalid: false });
    await waitFor(() => expect(other.result.current.isError).toBe(true));
    expect(other.result.current.error?.kind).toBe("filas_invalidas");
  });

  it("un 404 al publicar es vista previa caducada", async () => {
    apiFetchMock.mockRejectedValue(new ApiError(404, { detail: "Caducada." }));
    const { result } = renderHook(() => useAgendaImportCommit(9), { wrapper });
    result.current.mutate({ token: "t", skipInvalid: false });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.kind).toBe("caducado");
  });

  it("descarga la plantilla", async () => {
    fetchWithAuthMock.mockResolvedValue({
      blob: async () => new Blob(["x"]),
      headers: new Headers({ "Content-Disposition": 'attachment; filename="plantilla-agenda.csv"' }),
    });
    await downloadAgendaTemplate(9);
    expect(fetchWithAuthMock).toHaveBeenCalledWith(AGENDA.TEMPLATE(9));
    expect(triggerMock).toHaveBeenCalledWith(expect.any(Blob), "plantilla-agenda.csv");
  });

  it("crear, editar y cancelar en la agenda usan sus rutas y no mandan sello ni comunidad", async () => {
    apiFetchMock.mockResolvedValue({});
    const create = renderHook(() => useCreateEvent(9, "agenda"), { wrapper });
    create.result.current.mutate({
      title: "Feria", description: "", starts_at: "2027-01-01T10:00:00Z", ends_at: null,
      audience: "organization", community: "c1", capacity: null, latitude: null, longitude: null,
    });
    await waitFor(() => expect(create.result.current.isSuccess).toBe(true));
    const [path, options] = apiFetchMock.mock.calls[0];
    expect(path).toBe(AGENDA.LIST(9));
    expect(options.body).toMatchObject({ audience: "anyone" });
    expect(options.body).not.toHaveProperty("owner_org");
    expect(options.body).not.toHaveProperty("community");

    const update = renderHook(() => useUpdateEvent(9, "agenda"), { wrapper });
    update.result.current.mutate({ eventId: "e1", title: "Nueva" });
    await waitFor(() => expect(update.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(AGENDA.DETAIL(9, "e1"), { method: "PATCH", body: { title: "Nueva" } });

    const cancel = renderHook(() => useCancelEvent(9, "agenda"), { wrapper });
    cancel.result.current.mutate("e1");
    await waitFor(() => expect(cancel.result.current.isSuccess).toBe(true));
    expect(apiFetchMock).toHaveBeenCalledWith(AGENDA.DETAIL(9, "e1"), { method: "DELETE" });
  });

  it("un fallo no HTTP al descargar la plantilla es «desconocido»", async () => {
    fetchWithAuthMock.mockRejectedValue(new Error("red caída"));
    await expect(downloadAgendaTemplate(9)).rejects.toMatchObject({
      kind: "desconocido",
      message: "No se pudo descargar la plantilla.",
    });
    expect(triggerMock).not.toHaveBeenCalled();
  });
});
