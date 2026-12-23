import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StreakSummary } from "./streak-summary";

describe("StreakSummary", () => {
  it("shows the current and the best Streak", () => {
    render(<StreakSummary currentStreak={1} bestStreak={12} />);

    expect(screen.getByText("Sequência").nextElementSibling).toHaveTextContent(
      "1 dia",
    );
    expect(screen.getByText("Recorde").nextElementSibling).toHaveTextContent(
      "12 dias",
    );
  });

  it("leaves out the Rest Days in stock until they exist", () => {
    render(<StreakSummary currentStreak={0} bestStreak={0} />);

    expect(screen.queryByText("Descanso")).not.toBeInTheDocument();
  });

  it("shows the Rest Days in stock when given", () => {
    render(
      <StreakSummary
        currentStreak={3}
        bestStreak={5}
        restDaysInStock={1}
        restDayStockLimit={2}
      />,
    );

    expect(screen.getByText("Descanso").nextElementSibling).toHaveTextContent(
      "1 de 2",
    );
  });
});
