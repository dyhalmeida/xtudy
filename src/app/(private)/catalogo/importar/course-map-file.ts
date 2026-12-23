/**
 * Course Map files above this size are refused, in the browser before upload
 * and again on the server. Real maps are far smaller. The Server Action body
 * limit in `next.config.ts` leaves room above it for the multipart overhead.
 */
export const MAX_COURSE_MAP_BYTES = 3 * 1024 * 1024;

/** How many problems and videos without a duration the screen lists. */
export const LISTED_PROBLEMS = 50;
export const LISTED_VIDEOS_WITHOUT_DURATION = 20;

/** How many items of each kind of change a re-import preview lists. */
export const LISTED_CHANGES = 30;

/** The form field that carries the Course Map file. */
export const COURSE_MAP_FIELD = "courseMap";
