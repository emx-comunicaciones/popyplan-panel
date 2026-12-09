import { afterEach, describe, expect, it, vi } from "vitest";

import { render, screen, within } from "@/test-utils/render";
import { buildOrgMembershipFull } from "@/test-utils/fixtures/orgMembershipFull";

const useOrgMembersMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useOrgMembers", () => ({
  useOrgMembers: useOrgMembersMock,
  useOrgReferents: () => ({ data: [] }),
  useAddOrgMember: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useRemoveOrgMember: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false }),
}));
vi.mock("@/components/entidad/PersonPicker", () => ({ PersonPicker: () => <div>buscador-de-personas</div> }));

import { Equipo } from "./ConfiguracionPanel";

afterEach(() => useOrgMembersMock.mockReset());

const MEMBERS = [
  buildOrgMembershipFull({ id: 1, user: 42, role: "titular", public_name: "Ana" }),
  buildOrgMembershipFull({ id: 2, user: 43, role: "moderador", public_name: "Beto" }),
  buildOrgMembershipFull({ id: 3, user: 44, role: "dinamizador", public_name: "Cris" }),
  buildOrgMembershipFull({ id: 4, user: 45, role: "analista", public_name: "Dani" }),
];

describe("Equipo de un negocio", () => {
  it("usa las etiquetas del negocio, no añade por buscador y no deja quitar a la persona titular", () => {
    useOrgMembersMock.mockReturnValue({ data: MEMBERS, isError: false });
    render(<Equipo orgId={7} currentUserId={42} business />);

    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Titular")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Administrador")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Publicador")).toBeInTheDocument();
    expect(within(rows[3]).getByText("Solo estadísticas")).toBeInTheDocument();
    // Sin «Quitar» en la fila de la persona titular; sí en las demás.
    expect(within(rows[0]).queryByRole("button", { name: "Quitar" })).not.toBeInTheDocument();
    expect(within(rows[1]).getByRole("button", { name: "Quitar" })).toBeInTheDocument();
    expect(screen.queryByText("buscador-de-personas")).not.toBeInTheDocument();
  });

  it("una entidad normal sigue con el buscador, las etiquetas de entidad y «Quitar» para todas", () => {
    useOrgMembersMock.mockReturnValue({ data: MEMBERS, isError: false });
    render(<Equipo orgId={7} currentUserId={42} />);

    expect(screen.getByText("buscador-de-personas")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Moderador/a")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Quitar" })).toHaveLength(4);
  });

  it("el equipo de un ayuntamiento (inviteOnly) entra solo por invitación, con las etiquetas de rol del negocio", () => {
    useOrgMembersMock.mockReturnValue({ data: MEMBERS, isError: false });
    render(<Equipo orgId={7} currentUserId={42} inviteOnly />);

    expect(screen.queryByText("buscador-de-personas")).not.toBeInTheDocument();
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(within(rows[1]).getByText("Administrador")).toBeInTheDocument();
    expect(within(rows[0]).queryByRole("button", { name: "Quitar" })).not.toBeInTheDocument();
  });
});
