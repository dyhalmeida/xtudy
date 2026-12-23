import { and, eq } from "drizzle-orm";
import {
  describeCourseMapIssues,
  type ICourseMapProblem,
} from "@/lib/course-map/describe-issues";
import { type CourseMap, validateCourseMap } from "@/lib/course-map/schema";
import type { Database } from "@/server/db/client";
import { course } from "@/server/db/schema";
import type { Learner } from "./learner";

/** The uploaded Course Map file, as text. */
export type CourseMapInput = { content: string };

/** Why a Course Map cannot enter the Catalog. */
export type CourseMapRefusal =
  | { status: "unreadable" }
  | { status: "invalid"; problems: ICourseMapProblem[] }
  | {
      status: "already_in_catalog";
      course: { id: string; title: string };
    };

/** Parses and validates the file, describing any problem in pt-BR. */
export function readCourseMapInput(
  input: CourseMapInput,
): CourseMapRefusal | { status: "valid"; map: CourseMap } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.content);
  } catch {
    return { status: "unreadable" };
  }

  const result = validateCourseMap(parsed);
  if (!result.success) {
    return {
      status: "invalid",
      problems: describeCourseMapIssues(result.issues, parsed),
    };
  }
  return { status: "valid", map: result.data };
}

/** The Learner's Course with this source identifier, if they imported it. */
export async function findCourseBySourceId(
  db: Database,
  learner: Learner,
  sourceId: string,
): Promise<{ id: string; title: string } | undefined> {
  const [row] = await db
    .select({ id: course.id, title: course.title })
    .from(course)
    .where(
      and(eq(course.learnerId, learner.id), eq(course.sourceId, sourceId)),
    );
  return row;
}
