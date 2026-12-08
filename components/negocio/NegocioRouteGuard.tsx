"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/ui/EmptyState";

export interface NegocioRouteGuardProps {
  /** Secciones del menú de negocio que el rol de quien mira puede abrir. */
  allowed: readonly string[];
  slug: string;
  children: ReactNode;
}

/**
 * El layout de `/entidad/[slug]` no sabe en qué ruta está, y un negocio no
 * tiene Guardia, Familias, Programas… (solo de asociación). Si alguien teclea
 * la URL de una sección que el menú de negocio no ofrece, se pinta «Sin
 * acceso» en vez de una pantalla que el backend rechazaría. No sustituye al
 * backend (que sigue devolviendo 403).
 */
export function NegocioRouteGuard({ allowed, slug, children }: NegocioRouteGuardProps) {
  const pathname = usePathname() ?? "";
  const t = useTranslations();
  const prefix = `/entidad/${slug}`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : "";
  const section = rest.split("/").filter(Boolean)[0] ?? "inicio";
  if (allowed.includes(section)) return <>{children}</>;
  return <EmptyState title={t("common.noAccess")} description={t("negocio.noSection")} />;
}
