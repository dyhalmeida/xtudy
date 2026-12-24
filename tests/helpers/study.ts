import type { Application } from "@/server/application/application";
import type { Learner } from "@/server/application/learner";

/**
 * Imports a one-Module Course of videos lasting the given minutes and
 * completes every one of them for `studyDay`. A video is worth 1 XP per
 * minute and adds its minutes to that day's Study Time, so the Learner earns
 * the sum of `minutes` in XP. Videos last 24 hours at most.
 */
export async function completeVideos(
  app: Application,
  learner: Learner,
  now: Date,
  input: { minutes: number[]; studyDay: string },
): Promise<void> {
  const sourceId = `course-${crypto.randomUUID()}`;
  const base = `https://cursos.exemplo.test/${sourceId}`;
  const content = JSON.stringify({
    schemaVersion: 1,
    completeness: "complete",
    course: { sourceId, title: "Curso de teste", url: base },
    modules: [
      {
        sourceId: `${sourceId}-module`,
        title: "Módulo único",
        lessons: input.minutes.map((minutes, index) => ({
          sourceId: `${sourceId}-lesson-${index}`,
          title: `Vídeo ${index + 1}`,
          type: "video",
          durationSeconds: minutes * 60,
          url: `${base}/aulas/${index}`,
        })),
      },
    ],
  });

  const imported = await app.importCourseMap(learner, now, { content });
  if (imported.status !== "imported") throw new Error(imported.status);
  const outline = await app.readCourse(learner, now, {
    courseId: imported.courseId,
  });
  const moduleId = outline?.sections[0]?.modules[0]?.id;
  if (!moduleId) throw new Error("The imported Module was not found");
  const module = await app.readCourseModule(learner, now, {
    courseId: imported.courseId,
    moduleId,
  });
  const lessons = module?.lessonGroups.flatMap((group) => group.lessons) ?? [];

  for (const lesson of lessons) {
    const result = await app.completeLesson(learner, now, {
      lessonId: lesson.id,
      studyDay: input.studyDay,
    });
    if (result.status !== "completed") throw new Error(result.status);
  }
}
