import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CareerLevelCard } from "./career-level-card";

const LEVELS = [
  { name: "Estagiário", track: "Início", minXp: 0 },
  { name: "Júnior I", track: "Júnior", minXp: 1200 },
  { name: "Júnior II", track: "Júnior", minXp: 2700 },
  { name: "Júnior III", track: "Júnior", minXp: 5700 },
  { name: "Pleno I", track: "Pleno", minXp: 7500 },
  { name: "Pleno II", track: "Pleno", minXp: 10800 },
  { name: "Sênior I", track: "Sênior", minXp: 15300 },
  { name: "Sênior II", track: "Sênior", minXp: 18600 },
  { name: "Sênior III", track: "Sênior", minXp: 21600 },
  { name: "Especialista", track: "Liderança técnica", minXp: 23700 },
  { name: "Staff", track: "Liderança técnica", minXp: 25800 },
  { name: "Principal", track: "Liderança técnica", minXp: 27600 },
];

describe("CareerLevelCard", () => {
  it("shows the Career Level reached and the XP left for the next one", () => {
    render(<CareerLevelCard levels={LEVELS} totalXp={1840} />);

    expect(
      screen.getByRole("heading", { name: "Júnior I" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1.840 XP")).toBeInTheDocument();
    expect(
      screen.getByText("Faltam 860 XP para Júnior II"),
    ).toBeInTheDocument();
  });

  it("says when the last Career Level is reached", () => {
    render(<CareerLevelCard levels={LEVELS} totalXp={30000} />);

    expect(
      screen.getByRole("heading", { name: "Principal" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nível máximo alcançado")).toBeInTheDocument();
  });

  it("opens every Career Level in an overlay, marking where the Learner is", async () => {
    render(<CareerLevelCard levels={LEVELS} totalXp={1840} />);

    fireEvent.click(screen.getByRole("button", { name: "Ver níveis" }));

    const dialog = await screen.findByRole("dialog", { name: "Níveis" });
    const items = within(dialog).getAllByRole("listitem");
    expect(items).toHaveLength(12);
    expect(items[0]).toHaveTextContent("Estagiário");
    expect(items[0]).toHaveTextContent("Alcançado");
    expect(items[1]).toHaveTextContent("Júnior I");
    expect(items[1]).toHaveTextContent("Você está aqui");
    expect(items[2]).toHaveTextContent("2.700 XP");
    expect(items[2]).toHaveTextContent("Próximo · faltam 860 XP");
    expect(items[11]).toHaveTextContent("Principal");
    expect(items[11]).toHaveTextContent("27.600 XP");
  });
});
