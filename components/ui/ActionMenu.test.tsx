import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { axe } from "@/test-utils/axe";
import { render, screen } from "@/test-utils/render";

import { ActionMenu } from "./ActionMenu";

function setup() {
  const onA = vi.fn();
  const onB = vi.fn();
  const onDelete = vi.fn();
  const view = render(
    <div>
      <ActionMenu
        label="Más acciones"
        items={[
          { key: "a", label: "Alfa", onSelect: onA },
          { key: "b", label: "Beta", onSelect: onB },
          { key: "d", label: "Borrar", onSelect: onDelete, destructive: true },
        ]}
      />
      <p>fuera</p>
    </div>,
  );
  return { onA, onB, onDelete, ...view };
}

const trigger = () => screen.getByRole("button", { name: "Más acciones" });

describe("ActionMenu", () => {
  it("el botón anuncia el menú y refleja si está abierto", async () => {
    setup();
    expect(trigger()).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await userEvent.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu", { name: "Más acciones" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Alfa" })).toHaveFocus();
  });

  it("no tiene violaciones de accesibilidad (axe)", async () => {
    const { container } = setup();
    await userEvent.click(trigger());
    expect(await axe(container)).toHaveNoViolations();
  });

  it("elegir una acción la ejecuta y cierra el menú", async () => {
    const { onB } = setup();
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole("menuitem", { name: "Beta" }));
    expect(onB).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("navega con flechas, Inicio y Fin dando la vuelta", async () => {
    setup();
    await userEvent.click(trigger());
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Beta" })).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("menuitem", { name: "Borrar" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Alfa" })).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: "Borrar" })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("menuitem", { name: "Alfa" })).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: "Beta" })).toHaveFocus();
  });

  it("Enter sobre la acción enfocada la ejecuta", async () => {
    const { onA } = setup();
    await userEvent.click(trigger());
    await userEvent.keyboard("{Enter}");
    expect(onA).toHaveBeenCalledTimes(1);
  });

  it("Escape cierra y devuelve el foco al botón", async () => {
    setup();
    await userEvent.click(trigger());
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
  });

  it("un clic fuera cierra; un clic en el botón alterna", async () => {
    setup();
    await userEvent.click(trigger());
    await userEvent.click(screen.getByText("fuera"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await userEvent.click(trigger());
    await userEvent.click(trigger());
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("Tab cierra el menú", async () => {
    setup();
    await userEvent.click(trigger());
    await userEvent.tab();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("↓ y ↑ sobre el botón abren el menú en la primera y la última acción", async () => {
    setup();
    trigger().focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Alfa" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: "Borrar" })).toHaveFocus();
    await userEvent.keyboard("a");
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("la acción destructiva va separada y con color de error", async () => {
    setup();
    await userEvent.click(trigger());
    expect(screen.getByRole("menuitem", { name: "Borrar" })).toHaveClass("text-error", "border-t");
  });

  it("se cierra al cambiar el tamaño de la ventana y se abre hacia arriba sin sitio debajo", async () => {
    setup();
    vi.spyOn(trigger(), "getBoundingClientRect").mockReturnValue({
      top: 740, bottom: 770, left: 0, right: 100, width: 100, height: 30, x: 0, y: 740, toJSON: () => ({}),
    });
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    await userEvent.click(trigger());
    expect(screen.getByRole("menu").style.bottom).toBe("64px");
    window.dispatchEvent(new Event("resize"));
    await vi.waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });
});
