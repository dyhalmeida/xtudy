import type { Metadata } from "next";
import { fontVariables } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import "./globals.css";

export const metadata: Metadata = {
  title: "Xtudy",
  description: "Xtudy now and up your XP",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={cn(fontVariables, "dark antialiased")}>
      <body className="flex min-h-svh flex-col">{children}</body>
    </html>
  );
}
