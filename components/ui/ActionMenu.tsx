"use client";

/**
 * Menú «Más acciones» (⋯): un botón que despliega una lista de acciones
 * secundarias. Patrón WAI-ARIA «menu button»: el botón lleva
 * `aria-haspopup="menu"` + `aria-expanded`; la lista es `role="menu"` con
 * `menuitem`s. Teclado: Enter/Espacio/↓ abren y enfocan la primera acción,
 * ↑/↓/Inicio/Fin se mueven, Escape cierra y devuelve el foco al botón,
 * Tab cierra. Un clic fuera también cierra. La lista se pinta en un portal
 * con posición fija para que una tabla con `overflow-x-auto` no la recorte.
 */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

export interface ActionMenuItem {
  key: string;
  label: string;
  onSelect: () => void;
  /** Acción destructiva: color de error y separada del resto. */
  destructive?: boolean;
}

export interface ActionMenuProps {
  /** Nombre accesible del botón (también su `title`). */
  label: string;
  items: ActionMenuItem[];
}

/** Alto aproximado del menú, para decidir si se abre hacia arriba. */
const MENU_ROOM = 160;

export function ActionMenu({ label, items }: ActionMenuProps) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ right: number; top?: number; bottom?: number }>({ right: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [focusIndex, setFocusIndex] = useState(0);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  function openMenu(index: number) {
    const rect = triggerRef.current!.getBoundingClientRect();
    const right = window.innerWidth - rect.right;
    setPos(
      rect.bottom + MENU_ROOM > window.innerHeight
        ? { right, bottom: window.innerHeight - rect.top + 4 }
        : { right, top: rect.bottom + 4 },
    );
    setFocusIndex(index);
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[focusIndex]?.focus();
  }, [open, focusIndex]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    };
    const onViewportChange = () => close(false);
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [open, close]);

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openMenu(event.key === "ArrowDown" ? 0 : items.length - 1);
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = items.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: focusIndex === last ? 0 : focusIndex + 1,
      ArrowUp: focusIndex === 0 ? last : focusIndex - 1,
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      setFocusIndex(moves[event.key]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") {
      close(false);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        title={label}
        onClick={() => (open ? close(false) : openMenu(0))}
        onKeyDown={onTriggerKeyDown}
        className="inline-flex size-8 items-center justify-center rounded-md border border-border bg-white text-text-form transition-colors hover:bg-border-light"
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="currentColor">
          <circle cx="3" cy="8" r="1.3" />
          <circle cx="8" cy="8" r="1.3" />
          <circle cx="13" cy="8" r="1.3" />
        </svg>
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              tabIndex={-1}
              aria-label={label}
              onKeyDown={onMenuKeyDown}
              style={{ position: "fixed", ...pos }}
              className="z-50 flex min-w-44 flex-col rounded-md border border-border bg-white py-1 shadow-lg"
            >
              {items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => {
                    close(false);
                    item.onSelect();
                  }}
                  className={`px-3 py-1.5 text-left text-sm hover:bg-border-light focus-visible:bg-border-light focus-visible:outline-none ${
                    item.destructive ? "mt-1 border-t border-border-light pt-2 text-error" : "text-text-form"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
