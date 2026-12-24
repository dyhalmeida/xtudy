import { describe, expect, it } from "vitest";
import type { ActiveJourney } from "@/server/application/read-active-journey";
import { toJourneyPhases } from "./journey-phases";

const JOURNEY: ActiveJourney = {
  id: "j",
  title: "Curso",
  phases: ["Fundamentos", "Prática", "Revisão"].map((title, index) => ({
    id: `p${index}`,
    title,
    current: index === 1,
    completed: index === 0,
    modules: [
      {
        id: `m${index}`,
        title: `Módulo ${index}`,
        courseId: "c",
        courseTitle: "Curso",
        lessonCount: 2,
        videoDurationSeconds: 150,
        completedLessonCount: index === 0 ? 2 : 1,
        completedVideoDurationSeconds: index === 0 ? 150 : 0,
        archived: false,
        lessons:
          index !== 1
            ? null
            : [
                {
                  id: `l${index}`,
                  title: "Aula",
                  type: "video",
                  url: "https://cursos.exemplo.test/a",
                  group: "Grupo 1",
                  durationSeconds: 150,
                  xp: 3,
                  completedOn: null,
                  archived: false,
                },
                {
                  id: `t${index}`,
                  title: "Texto",
                  type: "text",
                  url: "https://cursos.exemplo.test/b",
                  group: null,
                  durationSeconds: null,
                  xp: 10,
                  completedOn: "2026-12-22",
                  archived: true,
                },
              ],
      },
    ],
  })),
};

describe("toJourneyPhases", () => {
  it("marks completed Phases done, the current one current, and the rest upcoming", () => {
    expect(toJourneyPhases(JOURNEY).map((phase) => phase.status)).toEqual([
      "done",
      "current",
      "upcoming",
    ]);
  });

  it("carries each Lesson's XP, completion day and archived mark, with minutes rounded", () => {
    const [, current] = toJourneyPhases(JOURNEY);

    expect(current?.modules[0]?.lessons).toEqual([
      expect.objectContaining({
        durationMinutes: 3,
        xp: 3,
        completedOn: null,
        group: "Grupo 1",
        archived: false,
      }),
      expect.objectContaining({
        durationMinutes: null,
        xp: 10,
        completedOn: "2026-12-22",
        group: null,
        archived: true,
      }),
    ]);
    expect(current?.modules[0]?.courseTitle).toBe("Curso");
  });

  it("collapses the Modules whose Lessons were not loaded, with their progress and a link", () => {
    const [done] = toJourneyPhases(JOURNEY);

    expect(done?.modules[0]).toMatchObject({
      lessons: [],
      collapsed: {
        lessonCount: 2,
        completedLessons: 2,
        totalMinutes: 3,
        completedMinutes: 3,
        href: "/catalogo/cursos/c/modulos/m0",
      },
    });
  });
});
