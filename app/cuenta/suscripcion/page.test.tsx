import { describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";

vi.mock("@/components/cuenta/SubscriptionPanel", () => ({
  SubscriptionPanel: ({ initialPlan }: { initialPlan: string | null }) => <p>panel:{String(initialPlan)}</p>,
}));

import SuscripcionPage, { generateMetadata } from "./page";

describe("SuscripcionPage", () => {
  it("título de la página", async () => {
    expect((await generateMetadata()).title).toBe("Mi suscripción");
  });

  it("pasa ?plan= válido al panel", async () => {
    render(await SuscripcionPage({ searchParams: Promise.resolve({ plan: "community_owner" }) }));
    expect(screen.getByRole("heading", { level: 1, name: "Mi suscripción" })).toBeInTheDocument();
    expect(screen.getByText("panel:community_owner")).toBeInTheDocument();
  });

  it("ignora un plan inválido", async () => {
    render(await SuscripcionPage({ searchParams: Promise.resolve({ plan: "gratis" }) }));
    expect(screen.getByText("panel:null")).toBeInTheDocument();
  });
});
