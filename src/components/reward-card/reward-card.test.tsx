import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { TRewardPurchaseState } from "./reward.types";
import { RewardCard } from "./reward-card";

const CINEMA = {
  name: "Filme no cinema",
  icon: "clapperboard" as const,
  priceXp: 600,
  locks: [],
};

describe("RewardCard", () => {
  it("lets the Learner buy a Reward the XP Balance covers", () => {
    render(<RewardCard reward={CINEMA} xpBalance={760} />);

    expect(
      screen.getByRole("heading", { name: "Filme no cinema" }),
    ).toBeInTheDocument();
    expect(screen.getByText("600 XP")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Comprar Filme no cinema" }),
    ).toBeEnabled();
  });

  it("shows the progress towards a Reward the XP Balance does not cover yet", () => {
    render(<RewardCard reward={CINEMA} xpBalance={450} />);

    expect(screen.getByText("Faltam 150 XP")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Saldo para Filme no cinema" }),
    ).toHaveAttribute("aria-valuenow", "75");
    expect(
      screen.getByRole("button", { name: "Comprar Filme no cinema" }),
    ).toBeDisabled();
  });

  it("says which Reward Lock stops the Purchase", () => {
    render(
      <RewardCard
        reward={{
          name: "Um episódio de anime",
          icon: "tv",
          priceXp: 60,
          locks: [
            { label: "Estude 30 min hoje (faltam 10 min)", isMet: false },
          ],
        }}
        xpBalance={760}
      />,
    );

    expect(
      screen.getByText("Estude 30 min hoje (faltam 10 min)"),
    ).toBeInTheDocument();
    const buy = screen.getByRole("button", {
      name: "Comprar Um episódio de anime (bloqueado)",
    });
    expect(buy).toBeDisabled();
    expect(buy).toHaveTextContent("Bloqueado");
  });

  it("buys the Reward through its action", async () => {
    const buyAction = vi.fn(
      async (): Promise<TRewardPurchaseState> => ({ status: "purchased" }),
    );
    render(
      <RewardCard reward={CINEMA} xpBalance={760} buyAction={buyAction} />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Comprar Filme no cinema" }),
    );

    await vi.waitFor(() => expect(buyAction).toHaveBeenCalledTimes(1));
  });

  it("says why the server refused a Purchase the card allowed", async () => {
    const buyAction = async (): Promise<TRewardPurchaseState> => ({
      status: "insufficient_xp",
      missingXp: 40,
    });
    const { rerender } = render(
      <RewardCard reward={CINEMA} xpBalance={760} buyAction={buyAction} />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Comprar Filme no cinema" }),
    );
    // The action refreshes the page, which brings the real XP Balance.
    rerender(
      <RewardCard reward={CINEMA} xpBalance={560} buyAction={buyAction} />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Saldo insuficiente agora: faltam 40 XP.",
    );

    // Once the XP Balance covers it again, the old refusal goes away.
    rerender(
      <RewardCard reward={CINEMA} xpBalance={600} buyAction={buyAction} />,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("links to where the Reward is edited, only when told where", () => {
    const { rerender } = render(<RewardCard reward={CINEMA} xpBalance={0} />);
    expect(
      screen.queryByRole("link", { name: "Editar Filme no cinema" }),
    ).not.toBeInTheDocument();

    rerender(
      <RewardCard
        reward={CINEMA}
        xpBalance={0}
        editHref="/loja/recompensas/abc"
      />,
    );
    expect(
      screen.getByRole("link", { name: "Editar Filme no cinema" }),
    ).toHaveAttribute("href", "/loja/recompensas/abc");
  });
});
