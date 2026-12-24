import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

export interface IBackLinkProps {
  href: string;
  label: string;
}

export function BackLink({ href, label }: IBackLinkProps) {
  return (
    <Link
      href={href}
      className="flex min-h-11 w-fit items-center gap-1.5 text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <ArrowLeftIcon aria-hidden="true" className="size-4" />
      {label}
    </Link>
  );
}
