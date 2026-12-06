import { describe, expect, it, vi } from "vitest";

import { render, screen } from "@/test-utils/render";

vi.mock("@/components/cuenta/GraciasPanel", () => ({ GraciasPanel: () => <p>gracias-panel</p> }));

import GraciasPage, { generateMetadata } from "./page";

describe("GraciasPage", () => {
  it("pinta el título y el panel de sondeo", async () => {
    expect((await generateMetadata()).title).toBe("Gracias");
    render(await GraciasPage());
    expect(screen.getByRole("heading", { level: 1, name: "Gracias" })).toBeInTheDocument();
    expect(screen.getByText("gracias-panel")).toBeInTheDocument();
  });
});
