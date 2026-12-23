import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ReorderButtons } from "./reorder-buttons";

describe("ReorderButtons", () => {
  it("names each button after the item it moves", () => {
    render(
      <ReorderButtons
        action={vi.fn()}
        fields={{}}
        itemName="Fase 1"
        upTo={null}
        downTo={1}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Mover “Fase 1” para cima" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Mover “Fase 1” para baixo" }),
    ).toBeEnabled();
  });

  it("sends the fields and the new position when a button is pressed", async () => {
    const action = vi.fn(async (_formData: FormData) => {});
    render(
      <ReorderButtons
        action={action}
        fields={{ journeyId: "j1", phaseId: "p1" }}
        itemName="Fundamentos"
        upTo={0}
        downTo={2}
      />,
    );

    await act(async () => {
      screen
        .getByRole("button", { name: "Mover “Fundamentos” para baixo" })
        .click();
    });

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    const sent = action.mock.calls[0]?.[0];
    expect(sent?.get("journeyId")).toBe("j1");
    expect(sent?.get("phaseId")).toBe("p1");
    expect(sent?.get("toIndex")).toBe("2");
  });

  it("returns the focus to the button that was used once the move is done", async () => {
    const action = vi.fn(async (_formData: FormData) => {});
    render(
      <ReorderButtons
        action={action}
        fields={{}}
        itemName="Módulo"
        upTo={0}
        downTo={2}
      />,
    );
    const down = screen.getByRole("button", {
      name: "Mover “Módulo” para baixo",
    });
    down.focus();

    await act(async () => down.click());

    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(down).toHaveFocus());
  });

  it("moves the focus to the other button when the used one can go no further", async () => {
    const action = vi.fn(async (_formData: FormData) => {});
    const { rerender } = render(
      <ReorderButtons
        action={action}
        fields={{}}
        itemName="Módulo"
        upTo={0}
        downTo={1}
      />,
    );
    const up = screen.getByRole("button", { name: "Mover “Módulo” para cima" });
    const down = screen.getByRole("button", {
      name: "Mover “Módulo” para baixo",
    });
    up.focus();

    await act(async () => {
      up.click();
      // The page re-renders with the item at the top.
      rerender(
        <ReorderButtons
          action={action}
          fields={{}}
          itemName="Módulo"
          upTo={null}
          downTo={1}
        />,
      );
    });

    await waitFor(() => expect(down).toHaveFocus());
  });
});
