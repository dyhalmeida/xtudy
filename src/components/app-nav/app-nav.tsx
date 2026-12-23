"use client";

import { cn } from "cn";
import {
  LibraryBigIcon,
  type LucideIcon,
  RouteIcon,
  StoreIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { XpAmount } from "@/components/xp-amount/xp-amount";

export type TAppNavIcon = "journey" | "store" | "catalog";

export interface IAppNavItem {
  href: string;
  label: string;
  icon: TAppNavIcon;
  /** Also mark the item current on the pages below `href`. */
  matchNested?: boolean;
}

export interface IAppNavProps {
  items: IAppNavItem[];
  /** Null while it is being read. */
  xpBalance: number | null;
  className?: string;
}

const ICONS: Record<TAppNavIcon, LucideIcon> = {
  journey: RouteIcon,
  store: StoreIcon,
  catalog: LibraryBigIcon,
};

/**
 * One navigation for every width: a bar fixed to the bottom of small screens,
 * and a sidebar from `lg` up.
 */
export function AppNav(props: IAppNavProps) {
  const pathname = usePathname();

  return <AppNavView {...props} pathname={pathname} />;
}

export interface IAppNavViewProps extends IAppNavProps {
  /** The path on screen, or null while it is not known yet. */
  pathname: string | null;
}

/**
 * The navigation without reading the URL, for a `<Suspense>` fallback on
 * routes whose path is only known at request time.
 */
export function AppNavView({
  items,
  xpBalance,
  className,
  pathname,
}: IAppNavViewProps) {
  return (
    <nav
      aria-label="Áreas"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t bg-sidebar/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:sticky lg:top-0 lg:flex lg:h-svh lg:w-60 lg:shrink-0 lg:flex-col lg:gap-8 lg:border-t-0 lg:border-r lg:px-4 lg:py-6",
        className,
      )}
    >
      <p className="hidden px-3 font-heading font-semibold text-xl tracking-tight lg:block">
        Xtudy
      </p>

      <ul className="grid auto-cols-fr grid-flow-col lg:flex lg:flex-col lg:gap-1">
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const isCurrent =
            pathname !== null &&
            (pathname === item.href ||
              (item.matchNested === true &&
                pathname.startsWith(`${item.href}/`)));

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 font-medium text-xs outline-none transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm",
                  isCurrent
                    ? "text-accent-foreground lg:bg-accent"
                    : "text-muted-foreground hover:text-foreground lg:hover:bg-muted",
                )}
              >
                <Icon aria-hidden="true" className="size-5" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto hidden flex-col gap-0.5 rounded-lg bg-muted px-3 py-2.5 lg:flex">
        <span className="text-muted-foreground text-xs">Saldo</span>
        {xpBalance === null ? (
          <span className="text-muted-foreground">… XP</span>
        ) : (
          <XpAmount value={xpBalance} />
        )}
      </div>
    </nav>
  );
}
