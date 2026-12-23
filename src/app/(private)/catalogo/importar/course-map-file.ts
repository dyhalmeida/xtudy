/**
 * Course Map files above this size are refused, in the browser before upload
 * and again on the server. Real maps are far smaller. The Server Action body
 * limit in `next.config.ts` leaves room above it for the multipart overhead.
 */
export const MAX_COURSE_MAP_BYTES = 3 * 1024 * 1024;

/** The form field that carries the Course Map file. */
export const COURSE_MAP_FIELD = "courseMap";
