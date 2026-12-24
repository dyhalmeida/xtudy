import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { TPurchaseCancellationState } from "./purchase.types";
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

  it("keeps a cancelled Purchase in the list, marked and no longer cancellable", () => {
    render(
      <PurchaseHistory
        today="2026-12-23"
        purchases={[
          {
            id: "a",
            itemName: "Filme no cinema",
            pricePaidXp: 600,
            purchasedOn: "2026-12-23",
            isCancelled: true,
          },
        ]}
      />,
    );

    const [item] = screen.getAllByRole("listitem");
    expect(item).toHaveTextContent("Filme no cinema");
    expect(item).toHaveTextContent("600 XP");
    expect(item).toHaveTextContent("Cancelada");
    expect(within(item).queryByRole("button")).not.toBeInTheDocument();
  });

  it("sends the Purchase to cancel through its action", async () => {
    const cancelAction = vi.fn(
      async (
        _state: TPurchaseCancellationState,
        _formData: FormData,
      ): Promise<TPurchaseCancellationState> => ({ status: "cancelled" }),
    );
    render(
      <PurchaseHistory
        today="2026-12-23"
        cancelAction={cancelAction}
        purchases={[
          {
            id: "purchase-1",
            itemName: "Pedir delivery",
            pricePaidXp: 480,
            purchasedOn: "2026-12-23",
          },
        ]}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Cancelar compra de Pedir delivery" }),
    );

    await vi.waitFor(() => expect(cancelAction).toHaveBeenCalledTimes(1));
    expect(cancelAction.mock.calls[0]?.[1].get("purchaseId")).toBe(
      "purchase-1",
    );
  });

  it("says why a cancellation was refused", async () => {
    render(
      <PurchaseHistory
        today="2026-12-23"
        cancelAction={async () => ({ status: "cancellation_closed" })}
        purchases={[
          {
            id: "purchase-1",
            itemName: "Pedir delivery",
            pricePaidXp: 480,
            purchasedOn: "2026-12-23",
          },
        ]}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Cancelar compra de Pedir delivery" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O dia da compra acabou, então ela não pode mais ser cancelada.",
    );
  });
});
