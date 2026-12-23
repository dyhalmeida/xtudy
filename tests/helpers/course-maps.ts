import { readFileSync } from "node:fs";
import path from "node:path";
import type { CourseMap, CourseMapLesson } from "@/lib/course-map/schema";

const fictionalPath = path.resolve(
  "tests/fixtures/course-maps/fictional.course-map.json",
);

/** The small fictional Course Map, as file content. */
export function fictionalCourseMapContent(): string {
  return readFileSync(fictionalPath, "utf8");
}

/** The small fictional Course Map, parsed, for tests that change it. */
export function fictionalCourseMap(): CourseMap {
  return JSON.parse(fictionalCourseMapContent());
}

type GeneratedCourseMapOptions = {
  sourceId?: string;
  sections?: number;
  modulesPerSection?: number;
  lessonsPerModule?: number;
};

/**
 * A large, entirely made-up Course Map. With the defaults it has 12 sections,
 * 120 Modules and 1,440 Lessons: every fourth Lesson opens a Lesson Group,
 * one in eight is not a video, and one video in 50 has no duration.
 */
export function generateCourseMap({
  sourceId = "generated-course",
  sections = 12,
  modulesPerSection = 10,
  lessonsPerModule = 12,
}: GeneratedCourseMapOptions = {}): CourseMap {
  const base = `https://cursos.exemplo.test/${sourceId}`;
  const types = ["text", "link", "quiz"] as const;
  let lessonNumber = 0;

  const modules: CourseMap["modules"] = [];
  const sectionList: NonNullable<CourseMap["sections"]> = [];

  for (let s = 1; s <= sections; s += 1) {
    const moduleIds: string[] = [];
    for (let m = 1; m <= modulesPerSection; m += 1) {
      const moduleId = `${sourceId}-mod-${s}-${m}`;
      moduleIds.push(moduleId);
      const lessons: CourseMapLesson[] = [];
      for (let l = 1; l <= lessonsPerModule; l += 1) {
        lessonNumber += 1;
        const common = {
          sourceId: `${sourceId}-les-${lessonNumber}`,
          title: `Aula fictícia ${lessonNumber}`,
          url: `${base}/aulas/${lessonNumber}`,
          group: `Grupo ${Math.ceil(l / 4)}`,
        };
        if (lessonNumber % 8 === 0) {
          lessons.push({ ...common, type: types[lessonNumber % 3] ?? "text" });
        } else if (lessonNumber % 50 === 0) {
          lessons.push({ ...common, type: "video" });
        } else {
          lessons.push({
            ...common,
            type: "video",
            durationSeconds: 120 + (lessonNumber % 20) * 30,
          });
        }
      }
      modules.push({
        sourceId: moduleId,
        title: `Módulo fictício ${s}.${m}`,
        lessons,
      });
    }
    sectionList.push({
      sourceId: `${sourceId}-sec-${s}`,
      title: `Seção fictícia ${s}`,
      moduleIds,
    });
  }

  return {
    schemaVersion: 1,
    completeness: "complete",
    course: {
      sourceId,
      title: `Curso fictício gerado (${sourceId})`,
      url: base,
    },
    sections: sectionList,
    modules,
  };
}
