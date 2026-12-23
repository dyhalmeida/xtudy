import { cn } from "cn";

import type { INotice } from "./notices";

export interface INoticeBannerProps {
  notice: INotice | null;
}

/**
 * The message of the action that just ran. The live region is always there,
 * so a message that appears after an action is announced.
 */
export function NoticeBanner({ notice }: INoticeBannerProps) {
  return (
    <div role={notice?.tone === "error" ? "alert" : "status"}>
      {notice ? (
        <p
          className={cn(
            "rounded-xl border p-4 text-sm",
            notice.tone === "error"
              ? "border-destructive/40 bg-destructive/10"
              : "bg-card",
          )}
        >
          {notice.text}
        </p>
      ) : null}
    </div>
  );
}
