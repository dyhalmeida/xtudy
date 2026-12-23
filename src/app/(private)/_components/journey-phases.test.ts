import { describe, expect, it } from "vitest";
import type { ActiveJourney } from "@/server/application/read-active-journey";
import { toJourneyPhases } from "./journey-phases";

const JOURNEY: ActiveJourney = {
  id: "j",
  title: "Curso",
  phases: ["Fundamentos", "Prática"].map((title, index) => ({
    id: `p${index}`,
    title,
    current: index === 0,
    modules: [
      {
        id: `m${index}`,
        title: `Módulo ${index}`,
        courseId: "c",
        courseTitle: "Curso",
        lessonCount: 2,
        videoDurationSeconds: 150,
        lessons:
          index === 1
            ? null
            : [
                {
                  id: `l${index}`,
                  title: "Aula",
                  type: "video",
                  url: "https://cursos.exemplo.test/a",
                  group: "Grupo 1",
                  durationSeconds: 150,
                },
                {
                  id: `t${index}`,
                  title: "Texto",
                  type: "text",
                  url: "https://cursos.exemplo.test/b",
                  group: null,
                  durationSeconds: null,
                },
              ],
      },
    ],
  })),
};

describe("toJourneyPhases", () => {
  it("starts at the first Phase and shows the others as upcoming", () => {
    expect(toJourneyPhases(JOURNEY).map((phase) => phase.status)).toEqual([
      "current",
      "upcoming",
    ]);
  });

  it("leaves Lessons pending and without XP, with minutes rounded", () => {
    const [first] = toJourneyPhases(JOURNEY);

    expect(first?.modules[0]?.lessons).toEqual([
      expect.objectContaining({
        durationMinutes: 3,
        xp: null,
        completedOn: null,
        group: "Grupo 1",
      }),
      expect.objectContaining({ durationMinutes: null, group: null }),
    ]);
    expect(first?.modules[0]?.courseTitle).toBe("Curso");
  });

  it("collapses the Modules whose Lessons were not loaded, with a link to them", () => {
    const [, second] = toJourneyPhases(JOURNEY);

    expect(second?.modules[0]).toMatchObject({
      lessons: [],
      collapsed: {
        lessonCount: 2,
        totalMinutes: 3,
        href: "/catalogo/cursos/c/modulos/m1",
      },
    });
  });
});
