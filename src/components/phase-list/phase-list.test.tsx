import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { IJourneyPhase } from "./journey.types";
import { PhaseList } from "./phase-list";

function lesson(
  id: string,
  completedOn: string | null,
  durationMinutes: number | null = 10,
) {
  return {
    id,
    title: `Aula ${id}`,
    type: "video" as const,
    durationMinutes,
    xp: durationMinutes ?? 10,
    url: `https://cursos.exemplo.com/aulas/${id}`,
    completedOn,
    group: null,
  };
}

const PHASES: IJourneyPhase[] = [
  {
    id: "p1",
    title: "Ambiente e terminal",
    status: "done",
    modules: [
      {
        id: "m1",
        title: "Terminal",
        courseTitle: "Linux na prática",
        lessons: [lesson("1", "2026-12-01"), lesson("2", "2026-12-02")],
      },
    ],
  },
  {
    id: "p2",
    title: "Git no dia a dia",
    status: "current",
    modules: [
      {
        id: "m2",
        title: "Git básico",
        courseTitle: "Git e versionamento",
        lessons: [lesson("3", "2026-12-22", 45), lesson("4", null, 75)],
      },
    ],
  },
  {
    id: "p3",
    title: "Banco de dados",
    status: "upcoming",
    modules: [
      {
        id: "m3",
        title: "SQL",
        courseTitle: "SQL essencial",
        lessons: [lesson("5", null)],
      },
    ],
  },
];

describe("PhaseList", () => {
  it("shows each Phase's progress in Lessons and hours", () => {
    render(<PhaseList phases={PHASES} />);

    const current = screen.getByRole("group", { name: /Fase 2/ });
    expect(current).toHaveTextContent("1 de 2 aulas");
    expect(current).toHaveTextContent("45 min de 2h");
  });

  it("opens the Phase the Learner is in and marks it", () => {
    render(<PhaseList phases={PHASES} />);

    const current = screen.getByRole("group", { name: /Fase 2/ });
    expect(current).toHaveAttribute("open");
    expect(current).toHaveTextContent("Você está aqui");
    expect(screen.getByRole("group", { name: /Fase 1/ })).toHaveTextContent(
      "Concluída",
    );
    expect(screen.getByRole("group", { name: /Fase 3/ })).not.toHaveAttribute(
      "open",
    );
  });

  it("keeps the completion control apart from the link to the original platform", () => {
    render(<PhaseList phases={PHASES} />);

    const current = screen.getByRole("group", { name: /Fase 2/ });
    const pending = within(current).getByRole("button", {
      name: "Concluir Aula 4",
    });
    const watch = within(current).getByRole("link", {
      name: "Abrir Aula 4 na plataforma original",
    });
    expect(watch).toHaveAttribute("href", "https://cursos.exemplo.com/aulas/4");
    expect(watch).not.toContainElement(pending);
    expect(within(current).getByText("Concluída em 22 de dez.")).toBeVisible();
  });

  it("lists no Lessons for a collapsed Module, only its totals and a link", () => {
    const phases: IJourneyPhase[] = [
      {
        id: "p",
        title: "Fase",
        status: "upcoming",
        modules: [
          {
            id: "m",
            title: "Módulo colapsado",
            courseTitle: "Curso",
            lessons: [],
            collapsed: {
              lessonCount: 12,
              completedLessons: 3,
              totalMinutes: 75,
              completedMinutes: 20,
              href: "/catalogo/cursos/c/modulos/m",
            },
          },
        ],
      },
    ];

    render(<PhaseList phases={phases} />);

    const phase = screen.getByRole("group", { name: /Fase 1/ });
    expect(phase).toHaveTextContent("3 de 12 aulas · 20 min de 1h15");
    expect(
      within(phase).getByRole("link", { name: /Ver as aulas do módulo/ }),
    ).toHaveAttribute("href", "/catalogo/cursos/c/modulos/m");
    expect(within(phase).queryByRole("listitem")).toBeNull();
  });
});
