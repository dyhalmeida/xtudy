import type { Metadata } from "next";

import { AppNav, type IAppNavItem } from "@/components/app-nav/app-nav";
import { XpAmount } from "@/components/xp-amount/xp-amount";

import { XP_BALANCE } from "./_data/sample-data";

export const metadata: Metadata = {
  title: { template: "%s · Protótipo · Xtudy", default: "Protótipo · Xtudy" },
  robots: { index: false, follow: false },
};

const NAV_ITEMS: IAppNavItem[] = [
  { href: "/prototype", label: "Jornada", icon: "journey" },
  { href: "/prototype/store", label: "Loja", icon: "store" },
  { href: "/prototype/catalog", label: "Catálogo", icon: "catalog" },
];

/**
 * A throwaway shell for settling the look. It opts into `.dark` here instead of
 * on the root layout, which sign-in work is changing in parallel.
 */
export default function PrototypeLayout({
  children,
}: LayoutProps<"/prototype">) {
  return (
    <div className="dark flex min-h-svh flex-1 flex-col bg-background text-foreground lg:flex-row">
      <AppNav items={NAV_ITEMS} xpBalance={<XpAmount value={XP_BALANCE} />} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b px-4 py-3 lg:hidden">
          <p className="font-heading font-semibold text-lg tracking-tight">
            Xtudy
          </p>
          <p className="flex items-center gap-1.5 text-sm">
            <span className="text-muted-foreground">Saldo</span>
            <XpAmount value={XP_BALANCE} />
          </p>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-6 pb-28 lg:px-10 lg:py-10">
          <p className="w-fit rounded-full border border-dashed border-input px-3 py-1 text-muted-foreground text-xs">
            Protótipo com dados de exemplo
          </p>
          {children}
        </main>
      </div>
    </div>
  );
}
