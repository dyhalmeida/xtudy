import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RewardForm } from "./reward-form";
import type { IRewardFormValues, TRewardFormState } from "./reward-form.types";

const EMPTY: IRewardFormValues = {
  name: "",
  icon: "",
  priceXp: "",
  minStudyMinutes: "",
  weekdays: [],
};
const LIMITS = { maxNameLength: 80, maxPriceXp: 1_000_000, maxMinutes: 1440 };

async function idle(): Promise<TRewardFormState> {
  return { status: "idle" };
}

describe("RewardForm", () => {
  it("offers every icon as a choice, not as free text", () => {
    render(
      <RewardForm
        action={idle}
        initialValues={EMPTY}
        limits={LIMITS}
        submitLabel="Criar recompensa"
      />,
    );

    expect(screen.getAllByRole("radio")).toHaveLength(7);
    expect(screen.getByRole("radio", { name: /Videogame/ })).toBeRequired();
    expect(
      screen.getByRole("button", { name: "Criar recompensa" }),
    ).toBeEnabled();
  });

  it("shows a saved Reward with its icon, price and both locks", () => {
    render(
      <RewardForm
        action={idle}
        initialValues={{
          name: "Cinema",
          icon: "clapperboard",
          priceXp: "600",
          minStudyMinutes: "30",
          weekdays: [0, 6],
        }}
        limits={LIMITS}
        submitLabel="Salvar alterações"
      />,
    );

    expect(screen.getByLabelText("Nome")).toHaveValue("Cinema");
    expect(screen.getByRole("radio", { name: /Cinema/ })).toBeChecked();
    expect(screen.getByLabelText("Preço em XP")).toHaveValue(600);
    expect(screen.getByLabelText("Minutos de estudo hoje")).toHaveValue(30);
    expect(screen.getByRole("checkbox", { name: "Sábado" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Domingo" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Segunda" })).not.toBeChecked();
  });
});
