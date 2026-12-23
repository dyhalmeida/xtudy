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
      className="flex min-h-11 w-fit items-center gap-1.5 text-muted-foreground text-sm hover:text-foreground"
    >
      <ArrowLeftIcon aria-hidden="true" className="size-4" />
      {label}
    </Link>
  );
}
