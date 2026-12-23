import { Suspense } from "react";

import {
  AppNav,
  AppNavView,
  type IAppNavItem,
} from "@/components/app-nav/app-nav";
import { XpAmount } from "@/components/xp-amount/xp-amount";

import { readLearnerXp } from "./learner-xp";

const NAV_ITEMS: IAppNavItem[] = [
  { href: "/", label: "Jornada", icon: "journey" },
  {
    href: "/jornadas",
    label: "Jornadas",
    icon: "journeys",
    matchNested: true,
  },
  { href: "/loja", label: "Loja", icon: "store" },
  { href: "/catalogo", label: "Catálogo", icon: "catalog", matchNested: true },
];

/** The XP Balance, streamed in so that nothing around it waits for the read. */
function XpBalance() {
  return (
    <Suspense fallback={<XpBalancePlaceholder />}>
      <LearnerXpBalance />
    </Suspense>
  );
}

async function LearnerXpBalance() {
  const { xpBalance } = await readLearnerXp();
  return <XpAmount value={xpBalance} />;
}

/** The app shell around every private page. */
export default function PrivateLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh flex-1 flex-col lg:flex-row">
      {/* The path of a dynamic route is only known at request time. */}
      <Suspense
        fallback={
          <AppNavView
            items={NAV_ITEMS}
            xpBalance={<XpBalancePlaceholder />}
            pathname={null}
          />
        }
      >
        <AppNav items={NAV_ITEMS} xpBalance={<XpBalance />} />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b px-4 py-3 lg:hidden">
          <p className="font-heading font-semibold text-lg tracking-tight">
            Xtudy
          </p>
          <p className="flex items-center gap-1.5 text-sm">
            <span className="text-muted-foreground">Saldo</span>
            <XpBalance />
          </p>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-6 pb-28 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}

function XpBalancePlaceholder() {
  return <span className="text-muted-foreground">… XP</span>;
}
