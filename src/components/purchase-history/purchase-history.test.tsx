import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PurchaseHistory } from "./purchase-history";

describe("PurchaseHistory", () => {
  it("lists each Purchase with the price paid and offers cancelling only on its day", () => {
    render(
      <PurchaseHistory
        today="2026-12-23"
        purchases={[
          {
            id: "a",
            itemName: "Um episódio de anime",
            pricePaidXp: 60,
            purchasedOn: "2026-12-23",
          },
          {
            id: "b",
            itemName: "Dia de descanso",
            pricePaidXp: 240,
            purchasedOn: "2026-12-12",
          },
        ]}
      />,
    );

    const [today, older] = screen.getAllByRole("listitem");
    expect(today).toHaveTextContent("Um episódio de anime");
    expect(today).toHaveTextContent("60 XP");
    expect(
      within(today).getByRole("button", {
        name: "Cancelar compra de Um episódio de anime",
      }),
    ).toBeInTheDocument();
    expect(older).toHaveTextContent("240 XP");
    expect(older).toHaveTextContent("12 de dez.");
    expect(within(older).queryByRole("button")).not.toBeInTheDocument();
  });
});
