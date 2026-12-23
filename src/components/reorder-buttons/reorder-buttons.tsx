"use client";

import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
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

const FOCUS_STORAGE_KEY = "xtudy:reorder-focus";
/** A move that ended later than this ago no longer asks for the focus back. */
const FOCUS_MAX_AGE_MS = 10_000;

type TButton = "up" | "down";

/**
 * Remembers which button was used, because the page that follows a move can
 * replace the whole list, and with it these buttons and the focus on them.
 */
function rememberUsed(id: string, button: TButton): void {
  try {
    sessionStorage.setItem(
      FOCUS_STORAGE_KEY,
      JSON.stringify({ id, button, at: Date.now() }),
    );
  } catch {
    // Storage can be blocked. The focus is then only restored in place.
  }
}

/** The button used on this item just before the page was replaced, if any. */
function takeUsed(id: string): TButton | null {
  try {
    const raw = sessionStorage.getItem(FOCUS_STORAGE_KEY);
    if (raw === null) return null;
    const saved: unknown = JSON.parse(raw);
    if (
      typeof saved !== "object" ||
      saved === null ||
      !("id" in saved) ||
      !("button" in saved) ||
      !("at" in saved) ||
      saved.id !== id ||
      typeof saved.at !== "number"
    ) {
      return null;
    }
    sessionStorage.removeItem(FOCUS_STORAGE_KEY);
    if (Date.now() - saved.at > FOCUS_MAX_AGE_MS) return null;
    return saved.button === "up" || saved.button === "down"
      ? saved.button
      : null;
  } catch {
    return null;
  }
}

/**
 * Move up and move down for one item of a list. They are real buttons of a
 * form, so keyboard, touch and screen readers need nothing else, and the form
 * also works before JavaScript loads. When a move finishes the focus returns
 * to the button that was used, or to the other one when that can go no further,
 * even when the page after the move is a new copy of the list.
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
      <Buttons
        id={JSON.stringify(Object.entries(fields))}
        itemName={itemName}
        upTo={upTo}
        downTo={downTo}
      />
    </form>
  );
}

function Buttons({
  id,
  itemName,
  upTo,
  downTo,
}: Pick<IReorderButtonsProps, "itemName" | "upTo" | "downTo"> & {
  /** Tells this item from the others, across page loads. */
  id: string;
}) {
  const { pending } = useFormStatus();
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  const lastUsed = useRef<TButton>("up");
  const wasPending = useRef(false);

  const focusUsed = useCallback(() => {
    const order = lastUsed.current === "up" ? [up, down] : [down, up];
    order
      .map((button) => button.current)
      .find((button) => button && !button.disabled)
      ?.focus();
  }, []);

  useEffect(() => {
    if (wasPending.current && !pending) focusUsed();
    wasPending.current = pending;
  }, [pending, focusUsed]);

  // A copy of the list that appears after a move has no memory of the old one.
  useEffect(() => {
    const used = takeUsed(id);
    if (used === null) return;
    lastUsed.current = used;
    focusUsed();
  }, [id, focusUsed]);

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
          rememberUsed(id, "up");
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
          rememberUsed(id, "down");
          if (pending) event.preventDefault();
        }}
      >
        <ChevronDownIcon aria-hidden="true" className="size-5" />
      </Button>
    </>
  );
}
