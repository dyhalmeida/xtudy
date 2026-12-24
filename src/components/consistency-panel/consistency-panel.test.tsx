import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ConsistencyPanel } from "./consistency-panel";

const TODAY = "2026-12-23";

function studyDay(date: string, studyMinutes: number) {
  return { date, studyMinutes, isStudyDay: true, isRestDay: false };
}

function restDay(date: string) {
  return { date, studyMinutes: 0, isStudyDay: false, isRestDay: true };
}

describe("ConsistencyPanel", () => {
  it("names each day's Study Time in words, not only in colour", () => {
    render(
      <ConsistencyPanel
        days={[studyDay("2026-12-22", 45), studyDay(TODAY, 135)]}
        today={TODAY}
        weeks={2}
      />,
    );

    expect(
      screen.getByRole("button", { name: /22 de dez\..*45 min de estudo/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /23 de dez\..*2h15 de estudo.*hoje/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /21 de dez\..*sem estudo/ }),
    ).toBeInTheDocument();
  });

  it.each([
    [0, "1"],
    [30, "1"],
    [31, "2"],
    [60, "2"],
    [61, "3"],
    [120, "3"],
    [121, "4"],
  ])("puts a Study Day of %i minutes on level %s", (minutes, level) => {
    render(
      <ConsistencyPanel
        days={[studyDay(TODAY, minutes)]}
        today={TODAY}
        weeks={1}
      />,
    );

    expect(screen.getByRole("button", { name: /hoje/ })).toHaveAttribute(
      "data-level",
      level,
    );
  });

  it("marks a Rest Day apart from the four Study Time levels", () => {
    render(
      <ConsistencyPanel
        days={[restDay("2026-12-20"), restDay("2026-12-26")]}
        today={TODAY}
        weeks={1}
      />,
    );

    const past = screen.getByRole("button", {
      name: /20 de dez\..*dia de descanso/,
    });
    expect(past).toHaveAttribute("data-rest-day");
    expect(past).not.toHaveAttribute("data-level");
    expect(
      screen.getByRole("button", {
        name: /26 de dez\..*dia de descanso agendado/,
      }),
    ).toHaveAttribute("data-rest-day");
  });

  it("explains the colour scale in a legend", () => {
    render(<ConsistencyPanel days={[]} today={TODAY} weeks={1} />);

    const legend = screen.getByRole("list", { name: "Legenda" });
    expect(legend).toHaveTextContent("até 30 min");
    expect(legend).toHaveTextContent("30 a 60 min");
    expect(legend).toHaveTextContent("1h a 2h");
    expect(legend).toHaveTextContent("mais de 2h");
    expect(legend).toHaveTextContent("Dia de descanso");
  });

  it("reads out the day under the pointer and the one picked by keyboard", () => {
    render(
      <ConsistencyPanel
        days={[studyDay("2026-12-22", 45), studyDay(TODAY, 20)]}
        today={TODAY}
        weeks={2}
      />,
    );

    const readout = screen.getByTestId("consistency-readout");
    expect(readout).toHaveTextContent("20 min de estudo");

    fireEvent.pointerEnter(screen.getByRole("button", { name: /22 de dez\./ }));
    expect(readout).toHaveTextContent("45 min de estudo");

    const today = screen.getByRole("button", { name: /hoje/ });
    expect(today).toHaveAttribute("tabindex", "0");
    today.focus();
    fireEvent.keyDown(today, { key: "ArrowUp" });

    const yesterday = screen.getByRole("button", { name: /22 de dez\./ });
    expect(yesterday).toHaveFocus();
    expect(readout).toHaveTextContent("45 min de estudo");
  });
});
