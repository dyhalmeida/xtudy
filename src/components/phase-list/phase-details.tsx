"use client";

import { createContext, type ReactNode, use, useState } from "react";

const PhaseOpenContext = createContext(false);

export interface IPhaseDetailsProps {
  /** Whether the Phase is open. The Learner can toggle it at any time. */
  open: boolean;
  label: string;
  className?: string;
  /** The `<summary>` first, then the Phase's content. */
  children: ReactNode;
}

/**
 * A Phase's disclosure. It follows `open` whenever that changes, as when the
 * Phase becomes the current one, and tells its content whether it is open,
 * so a Phase can load its Lessons when the Learner opens it.
 */
export function PhaseDetails({
  open,
  label,
  className,
  children,
}: IPhaseDetailsProps) {
  const [isOpen, setIsOpen] = useState(open);
  const [givenOpen, setGivenOpen] = useState(open);
  if (open !== givenOpen) {
    setGivenOpen(open);
    setIsOpen(open);
  }

  return (
    <details
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
      aria-label={label}
      className={className}
    >
      <PhaseOpenContext value={isOpen}>{children}</PhaseOpenContext>
    </details>
  );
}

/** Whether the Phase around the caller is open. */
export function usePhaseOpen(): boolean {
  return use(PhaseOpenContext);
}
