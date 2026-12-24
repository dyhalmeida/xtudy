"use client";

import { cn } from "cn";
import {
  LibraryBigIcon,
  ListOrderedIcon,
  type LucideIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  RouteIcon,
  StoreIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type ReactNode,
  Suspense,
  useCallback,
  useLayoutEffect,
  useSyncExternalStore,
} from "react";

import { Logo } from "@/components/logo/logo";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import {
  applySidebarCollapsed,
  readSidebarCollapsed,
  saveSidebarCollapsed,
} from "./sidebar-preference";

export type TAppNavIcon = "journey" | "journeys" | "store" | "catalog";

export interface IAppNavItem {
  href: string;
  label: string;
  icon: TAppNavIcon;
  /** Also mark the item current on the pages below `href`. */
  matchNested?: boolean;
}

export interface IAppNavProps {
  items: IAppNavItem[];
  /**
   * The XP Balance, ready to show. A slot, so it can stream in on its own
   * while the navigation is already on screen.
   */
  xpBalance: ReactNode;
  className?: string;
}

const ICONS: Record<TAppNavIcon, LucideIcon> = {
  journey: RouteIcon,
  journeys: ListOrderedIcon,
  store: StoreIcon,
  catalog: LibraryBigIcon,
};

/** The id of the sidebar, for the toggle's `aria-controls`. */
const NAV_ID = "app-nav";

const sidebarListeners = new Set<() => void>();

function subscribeToSidebar(listener: () => void): () => void {
  sidebarListeners.add(listener);
  return () => {
    sidebarListeners.delete(listener);
  };
}

/** The server cannot know the choice: it renders the sidebar expanded. */
function readSidebarCollapsedOnServer(): boolean {
  return false;
}

/**
 * Whether the Learner collapsed the sidebar, and a way to switch it.
 *
 * The width never waits for this: the inline script from `sidebarScript`
 * already set the attribute the CSS reads. This only drives the toggle's
 * name and state and the tooltips, which catch up right after hydration.
 */
function useSidebarCollapsed(): [boolean, () => void] {
  const collapsed = useSyncExternalStore(
    subscribeToSidebar,
    readSidebarCollapsed,
    readSidebarCollapsedOnServer,
  );

  // In development, Strict Mode's remount clears the attribute the inline
  // script set on <html>. Re-apply it before paint. A no-op in production.
  useLayoutEffect(() => {
    applySidebarCollapsed(readSidebarCollapsed());
  }, []);

  const toggle = useCallback(() => {
    saveSidebarCollapsed(!readSidebarCollapsed());
    for (const listener of sidebarListeners) listener();
  }, []);

  return [collapsed, toggle];
}

/**
 * One navigation for every width: a bar fixed to the bottom of small screens,
 * and a sidebar from `lg` up that the Learner can collapse to a rail of icons.
 */
export function AppNav({ items, xpBalance, className }: IAppNavProps) {
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const toggleLabel = collapsed ? "Expandir menu" : "Recolher menu";

  return (
    <TooltipProvider>
      <nav
        id={NAV_ID}
        aria-label="Áreas"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t bg-sidebar/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:sticky lg:top-0 lg:flex lg:h-svh lg:w-60 lg:shrink-0 lg:flex-col lg:gap-8 lg:overflow-hidden lg:border-t-0 lg:border-r lg:px-4 lg:py-6 lg:motion-safe:transition-[width,padding] lg:motion-safe:duration-200 lg:motion-safe:ease-out lg:sidebar-collapsed:w-16 lg:sidebar-collapsed:px-2",
          className,
        )}
      >
        <div className="hidden items-center justify-between gap-2 lg:flex lg:sidebar-collapsed:flex-col lg:sidebar-collapsed:justify-start">
          {/*
            Both are named "Xtudy", and CSS shows only one of them: a hidden
            logo is out of the accessibility tree, so the brand is read once.
          */}
          <div className="flex px-3 lg:sidebar-collapsed:px-0">
            <Logo className="h-5 w-auto lg:sidebar-collapsed:hidden" />
            <Logo
              variant="symbol"
              className="hidden size-7 lg:sidebar-collapsed:block"
            />
          </div>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={toggleLabel}
                  aria-expanded={!collapsed}
                  aria-controls={NAV_ID}
                  onClick={toggleCollapsed}
                  className="text-muted-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted/50 aria-expanded:hover:text-foreground"
                />
              }
            >
              {/* Picked by CSS, so the icon is right before hydration too. */}
              <PanelLeftCloseIcon
                aria-hidden="true"
                className="lg:sidebar-collapsed:hidden"
              />
              <PanelLeftOpenIcon
                aria-hidden="true"
                className="hidden lg:sidebar-collapsed:block"
              />
            </TooltipTrigger>
            <TooltipContent side="right">{toggleLabel}</TooltipContent>
          </Tooltip>
        </div>

        {/*
          The path of a dynamic route is only known at request time, so only
          the links wait for it. A small boundary also stays inline in the
          static shell: React moves a large finished boundary after its
          fallback, which would show the links without the current area first.
        */}
        <Suspense
          fallback={
            <AppNavLinks items={items} collapsed={collapsed} pathname={null} />
          }
        >
          <CurrentAppNavLinks items={items} collapsed={collapsed} />
        </Suspense>

        {/* On the rail the value stays on screen, wrapping under its number. */}
        <div className="mt-auto hidden flex-col gap-0.5 rounded-lg bg-muted px-3 py-2.5 lg:flex lg:sidebar-collapsed:items-center lg:sidebar-collapsed:px-1 lg:sidebar-collapsed:text-center lg:sidebar-collapsed:text-[0.6875rem] lg:sidebar-collapsed:leading-tight">
          <span className="text-muted-foreground text-xs lg:sidebar-collapsed:sr-only">
            Saldo
          </span>
          {xpBalance}
        </div>
      </nav>
    </TooltipProvider>
  );
}

interface IAppNavLinksProps {
  items: IAppNavItem[];
  /** Whether the sidebar is collapsed, which turns the labels into tooltips. */
  collapsed: boolean;
}

function CurrentAppNavLinks(props: IAppNavLinksProps) {
  const pathname = usePathname();

  return <AppNavLinks {...props} pathname={pathname} />;
}

function AppNavLinks({
  items,
  collapsed,
  pathname,
}: IAppNavLinksProps & {
  /** The path on screen, or null while it is not known yet. */
  pathname: string | null;
}) {
  return (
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
            {/* The label only shows as a tooltip on the collapsed rail. */}
            <Tooltip disabled={!collapsed}>
              <TooltipTrigger
                render={
                  <Link
                    href={item.href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={cn(
                      "app-nav-link",
                      isCurrent
                        ? "text-accent-foreground lg:bg-accent"
                        : "text-muted-foreground hover:text-foreground lg:hover:bg-muted",
                    )}
                  />
                }
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                {/* Hidden on the rail but still the link's name. */}
                <span className="lg:sidebar-collapsed:sr-only">
                  {item.label}
                </span>
              </TooltipTrigger>
              <TooltipContent side="right" className="max-lg:hidden">
                {item.label}
              </TooltipContent>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}
