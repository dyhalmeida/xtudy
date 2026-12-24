import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

export interface IConfirmDeleteProps {
  action: (formData: FormData) => void | Promise<void>;
  fields: Record<string, string>;
  /** What the first click opens, such as "Excluir jornada". */
  summary: string;
  /** What will be lost and what will not. */
  children: ReactNode;
  /** The button that really deletes. */
  confirmLabel: string;
}

/**
 * Deleting takes two steps: opening the details, then confirming. It is a
 * plain `<details>`, so it opens by keyboard and touch and needs no script.
 */
export function ConfirmDelete({
  action,
  fields,
  summary,
  children,
  confirmLabel,
}: IConfirmDeleteProps) {
  return (
    <details className="group/delete rounded-lg">
      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center rounded-lg px-3 font-medium text-destructive text-sm outline-none hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        {summary}
      </summary>
      <form
        action={action}
        className="mt-2 flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4"
      >
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <div className="text-sm">{children}</div>
        <Button
          type="submit"
          variant="destructive"
          size="lg"
          className="h-11 w-fit"
        >
          {confirmLabel}
        </Button>
      </form>
    </details>
  );
}
