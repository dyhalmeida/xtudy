import { createHash } from "node:crypto";
import type { CourseChanges } from "./plan-course-update";

/**
 * A short fingerprint of what a re-import changes, as the Learner reviews it.
 * The preview hands it out and the confirmation hands it back: when the plan
 * computed at confirmation time has another fingerprint, the Catalog changed
 * in between and the Learner must preview again.
 */
export function fingerprintOfChanges(changes: CourseChanges): string {
  return createHash("sha256").update(JSON.stringify(changes)).digest("hex");
}
