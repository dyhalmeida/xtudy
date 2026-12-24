import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type {
  TRestDayPurchaseState,
  TRestDayScheduleState,
} from "./rest-day.types";
import { RestDayCard } from "./rest-day-card";

const BASE = {
  priceXp: 240,
  stockLimit: 2,
  today: "2026-12-23",
};

describe("RestDayCard", () => {
  it("shows the stock and the scheduled days", () => {
    render(
      <RestDayCard
        {...BASE}
        inStock={2}
        readyToSchedule={1}
        scheduled={["2026-12-26"]}
        xpBalance={500}
      />,
    );

    expect(screen.getByText("2 de 2")).toBeInTheDocument();
    expect(screen.getByText(/sáb\., 26 de dez\. de 2026/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Estoque cheio" }),
    ).toBeDisabled();
    expect(screen.getByLabelText("Dia do descanso")).toHaveAttribute(
      "min",
      "2026-12-23",
    );
    expect(screen.getByRole("button", { name: "Agendar" })).toBeEnabled();
  });

  it("disables scheduling when every Rest Day in stock is scheduled", () => {
    render(
      <RestDayCard
        {...BASE}
        inStock={1}
        readyToSchedule={0}
        scheduled={["2026-12-26"]}
        xpBalance={500}
      />,
    );

    expect(screen.getByRole("button", { name: "Agendar" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Comprar dia de descanso" }),
    ).toBeEnabled();
  });

  it("buys a Rest Day through its action", async () => {
    const buyAction = vi.fn(
      async (): Promise<TRestDayPurchaseState> => ({ status: "purchased" }),
    );
    render(
      <RestDayCard
        {...BASE}
        inStock={0}
        scheduled={[]}
        xpBalance={500}
        buyAction={buyAction}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Comprar dia de descanso" }),
    );

    await vi.waitFor(() => expect(buyAction).toHaveBeenCalledTimes(1));
  });

  it("sends the chosen day and says why a schedule was refused", async () => {
    const scheduleAction = vi.fn(
      async (
        _state: TRestDayScheduleState,
        formData: FormData,
      ): Promise<TRestDayScheduleState> => {
        expect(formData.get("day")).toBe("2026-12-28");
        return {
          status: "too_close",
          conflictingDay: "2026-12-26",
          spacingDays: 7,
        };
      },
    );
    render(
      <RestDayCard
        {...BASE}
        inStock={2}
        readyToSchedule={1}
        scheduled={["2026-12-26"]}
        xpBalance={0}
        scheduleAction={scheduleAction}
      />,
    );

    fireEvent.change(screen.getByLabelText("Dia do descanso"), {
      target: { value: "2026-12-28" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Agendar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Já há um dia de descanso em sáb., 26 de dez. de 2026. Deixe pelo menos 7 dias entre eles.",
    );
    expect(scheduleAction).toHaveBeenCalledTimes(1);
  });

  it("says when buying failed, though the card still allows it", async () => {
    const buyAction = async (): Promise<TRestDayPurchaseState> => {
      throw new Error("offline");
    };
    render(
      <RestDayCard
        {...BASE}
        inStock={0}
        scheduled={[]}
        xpBalance={500}
        buyAction={buyAction}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Comprar dia de descanso" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível comprar. Tente de novo.",
    );
  });

  it("drops the missing-stock refusal once a Rest Day is ready", async () => {
    const scheduleAction = async (): Promise<TRestDayScheduleState> => ({
      status: "no_rest_day_ready",
    });
    const props = {
      ...BASE,
      inStock: 1,
      scheduled: [],
      xpBalance: 0,
      scheduleAction,
    };
    const { rerender } = render(<RestDayCard {...props} readyToSchedule={1} />);

    fireEvent.click(screen.getByRole("button", { name: "Agendar" }));
    // The action refreshes the page, which shows the stock as it is.
    rerender(<RestDayCard {...props} readyToSchedule={0} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Nenhum dia de descanso livre no estoque.",
    );

    rerender(<RestDayCard {...props} readyToSchedule={1} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
