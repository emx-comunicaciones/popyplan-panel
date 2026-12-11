import Link from "next/link";
import type { ComponentProps } from "react";

import type { ButtonVariant } from "@/components/ui/Button";

/** Enlace de navegación con el aspecto de `Button` (misma densidad y variantes). */
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-primary-700 text-text-inverse hover:bg-secondary-600",
  secondary: "bg-white text-text-form border border-border hover:bg-border-light",
  danger: "bg-error text-text-inverse hover:opacity-90",
};

export interface LinkButtonProps extends ComponentProps<typeof Link> {
  variant?: ButtonVariant;
}

export function LinkButton({ variant = "primary", className = "", ...props }: LinkButtonProps) {
  return (
    <Link
      {...props}
      className={`inline-flex min-h-8 items-center justify-center gap-2 rounded-md px-3 py-1 text-sm font-medium transition-colors ${VARIANT_CLASSES[variant]} ${className}`}
    />
  );
}
