import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CAREER_LEVELS } from "@/lib/career-levels";

import { CareerLevelsDialog } from "./career-levels-dialog";

async function openWith(totalXp: number) {
  render(<CareerLevelsDialog levels={CAREER_LEVELS} totalXp={totalXp} />);
  fireEvent.click(screen.getByRole("button", { name: /Ver níveis/ }));
  return screen.findByRole("dialog", { name: "Níveis" });
}

describe("CareerLevelsDialog with the spec's levels", () => {
  it("lists the 12 levels and marks the current position", async () => {
    const dialog = await openWith(1200);

    expect(within(dialog).getAllByRole("listitem")).toHaveLength(12);
    const current = within(dialog).getByText("Você está aqui").closest("li");
    expect(current).toHaveTextContent("Júnior I");
    expect(dialog).toHaveTextContent("Próximo · faltam 1.500 XP");
  });

  it("keeps the previous level one XP below a threshold", async () => {
    const dialog = await openWith(1199);

    expect(
      within(dialog).getByText("Você está aqui").closest("li"),
    ).toHaveTextContent("Estagiário");
  });

  it("shows no next target at the last level", async () => {
    const dialog = await openWith(27600);

    expect(
      within(dialog).getByText("Você está aqui").closest("li"),
    ).toHaveTextContent("Principal");
    expect(dialog).not.toHaveTextContent("Próximo");
  });
});
