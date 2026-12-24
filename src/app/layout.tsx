import type { Metadata } from "next";
import { sidebarScript } from "@/components/app-nav/sidebar-preference";
import { fontVariables } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import "./globals.css";

export const metadata: Metadata = {
  title: "Xtudy",
  description: "Xtudy agora e aumente seu XP.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The inline script below may add `data-sidebar` before React hydrates.
    <html
      lang="pt-BR"
      className={cn(fontVariables, "dark antialiased")}
      suppressHydrationWarning
    >
      <head>
        <script
          // SECURITY: a constant built at module load from our own code and
          // fixed strings, with no user input, so there is nothing to sanitize.
          // It must run before the first paint so the sidebar has its width.
          // biome-ignore lint/security/noDangerouslySetInnerHtml: see above.
          dangerouslySetInnerHTML={{ __html: sidebarScript }}
        />
      </head>
      <body className="flex min-h-svh flex-col">{children}</body>
    </html>
  );
}
