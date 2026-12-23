import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ConsistencyYearDialog } from "./consistency-year-dialog";

describe("ConsistencyYearDialog", () => {
  it("opens the full year as an overlay, with a table of the days", async () => {
    render(
      <ConsistencyYearDialog
        today="2026-12-23"
        days={[
          {
            date: "2026-03-10",
            studyMinutes: 95,
            isStudyDay: true,
            isRestDay: false,
          },
          {
            date: "2026-12-13",
            studyMinutes: 0,
            isStudyDay: false,
            isRestDay: true,
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ver ano inteiro" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Constância no ano",
    });
    expect(
      within(dialog).getByRole("button", {
        name: /10 de mar\..*1h35 de estudo/,
      }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("1 dia de estudo")).toBeInTheDocument();

    const table = within(dialog).getByRole("table", {
      name: "Dias com estudo ou descanso",
    });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("dia de descanso");
    expect(rows[2]).toHaveTextContent("1h35 de estudo");
  });

  it("counts only the days the grid shows", async () => {
    render(
      <ConsistencyYearDialog
        today="2026-12-23"
        days={[
          {
            date: "2025-12-19",
            studyMinutes: 40,
            isStudyDay: true,
            isRestDay: false,
          },
          {
            date: "2025-12-21",
            studyMinutes: 15,
            isStudyDay: true,
            isRestDay: false,
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ver ano inteiro" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Constância no ano",
    });
    expect(within(dialog).getByText("1 dia de estudo")).toBeInTheDocument();
    expect(within(dialog).getByText("15 min")).toBeInTheDocument();
  });
});
