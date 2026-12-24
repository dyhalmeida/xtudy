import { cn } from "cn";

import {
  LOGO_HEIGHT,
  LOGO_SRC,
  LOGO_WIDTH,
  SYMBOL_ARROW_PATH,
  SYMBOL_VIEW_BOX,
  SYMBOL_X_PATH,
} from "./logo-paths";

export interface ILogoProps {
  /** The full logo, or only the symbol that stands in for its X. */
  variant?: "full" | "symbol";
  /**
   * Hide the logo from assistive technology, for when visible text next to it
   * already names the brand. Otherwise it is an image named "Xtudy".
   */
  decorative?: boolean;
  /** Sizes the logo: set a height and `w-auto`, or both sides for the symbol. */
  className?: string;
}

/**
 * The Xtudy logo.
 *
 * The symbol is drawn inline, so the text color drives its X and the XP token
 * drives its arrow. The full logo is an image of `public/brand/xtudy-logo.svg`
 * with fixed colors (the app is dark only): its text outlines weigh about 2 KB,
 * and inlined in the private shell they push it past the size where React
 * sends a finished Suspense boundary after its fallback.
 */
export function Logo({
  variant = "full",
  decorative = false,
  className,
}: ILogoProps) {
  if (variant === "full") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      // biome-ignore lint/performance/noImgElement: a fixed SVG, nothing to optimize.
      <img
        src={LOGO_SRC}
        alt={decorative ? "" : "Xtudy"}
        width={LOGO_WIDTH}
        height={LOGO_HEIGHT}
        className={cn("shrink-0", className)}
      />
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={SYMBOL_VIEW_BOX}
      className={cn("shrink-0", className)}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Xtudy"}
      aria-hidden={decorative ? true : undefined}
    >
      <path fill="currentColor" d={SYMBOL_X_PATH} />
      <path className="fill-xp" d={SYMBOL_ARROW_PATH} />
    </svg>
  );
}
