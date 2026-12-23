"use client";

import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

export interface IReorderButtonsProps {
  /** Receives the hidden fields and the chosen `toIndex`. */
  action: (formData: FormData) => void | Promise<void>;
  /** Hidden fields sent with both buttons, such as the ids of the item. */
  fields: Record<string, string>;
  /** What is being moved, for the accessible names of the buttons. */
  itemName: string;
  /** Where the item goes when moved up, or null when it is already first. */
  upTo: number | null;
  /** Where the item goes when moved down, or null when it is already last. */
  downTo: number | null;
}

/**
 * Move up and move down for one item of a list. They are real buttons of a
 * form, so keyboard, touch and screen readers need nothing else, and the form
 * also works before JavaScript loads. When a move finishes the focus returns
 * to the button that was used, or to the other one when that can go no further.
 */
export function ReorderButtons({
  action,
  fields,
  itemName,
  upTo,
  downTo,
}: IReorderButtonsProps) {
  return (
    <form action={action} className="flex gap-1">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Buttons itemName={itemName} upTo={upTo} downTo={downTo} />
    </form>
  );
}

function Buttons({
  itemName,
  upTo,
  downTo,
}: Pick<IReorderButtonsProps, "itemName" | "upTo" | "downTo">) {
  const { pending } = useFormStatus();
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  const lastUsed = useRef<"up" | "down">("up");
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending) {
      const order = lastUsed.current === "up" ? [up, down] : [down, up];
      order
        .map((button) => button.current)
        .find((button) => button && !button.disabled)
        ?.focus();
    }
    wasPending.current = pending;
  }, [pending]);

  return (
    <>
      <Button
        ref={up}
        type="submit"
        name="toIndex"
        value={upTo ?? ""}
        variant="outline"
        className="size-11"
        disabled={upTo === null}
        aria-label={`Mover “${itemName}” para cima`}
        onClick={(event) => {
          lastUsed.current = "up";
          if (pending) event.preventDefault();
        }}
      >
        <ChevronUpIcon aria-hidden="true" className="size-5" />
      </Button>
      <Button
        ref={down}
        type="submit"
        name="toIndex"
        value={downTo ?? ""}
        variant="outline"
        className="size-11"
        disabled={downTo === null}
        aria-label={`Mover “${itemName}” para baixo`}
        onClick={(event) => {
          lastUsed.current = "down";
          if (pending) event.preventDefault();
        }}
      >
        <ChevronDownIcon aria-hidden="true" className="size-5" />
      </Button>
    </>
  );
}
