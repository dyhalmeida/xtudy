import { cache, Suspense } from "react";

import {
  AppNav,
  AppNavView,
  type IAppNavItem,
} from "@/components/app-nav/app-nav";
import { XpAmount } from "@/components/xp-amount/xp-amount";
import { requireSignedIn } from "@/server/auth/session";

const NAV_ITEMS: IAppNavItem[] = [
  { href: "/", label: "Jornada", icon: "journey" },
  { href: "/catalogo", label: "Catálogo", icon: "catalog", matchNested: true },
];

/** The signed-in Learner's XP Balance, read once per request. */
const readXpBalance = cache(async (): Promise<number> => {
  const { learner, application } = await requireSignedIn();
  const xp = await application.readXp(learner, new Date());
  return xp.xpBalance;
});

async function SignedInNav() {
  return <AppNav items={NAV_ITEMS} xpBalance={await readXpBalance()} />;
}

async function XpBalance() {
  return <XpAmount value={await readXpBalance()} />;
}

/** The app shell around every private page. */
export default function PrivateLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh flex-1 flex-col lg:flex-row">
      {/* The path and the XP Balance are only known at request time. */}
      <Suspense
        fallback={
          <AppNavView items={NAV_ITEMS} xpBalance={null} pathname={null} />
        }
      >
        <SignedInNav />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b px-4 py-3 lg:hidden">
          <p className="font-heading font-semibold text-lg tracking-tight">
            Xtudy
          </p>
          <p className="flex items-center gap-1.5 text-sm">
            <span className="text-muted-foreground">Saldo</span>
            <Suspense fallback={<XpBalancePlaceholder />}>
              <XpBalance />
            </Suspense>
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
