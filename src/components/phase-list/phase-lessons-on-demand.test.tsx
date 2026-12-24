import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  IJourneyLesson,
  IJourneyModule,
  IJourneyPhase,
  ILessonCompletion,
  TLessonCompletionState,
} from "./journey.types";
import { PhaseList } from "./phase-list";

const URL = "/api/jornada-ativa/fases/p2/aulas";

function lesson(
  id: string,
  overrides: Partial<IJourneyLesson> = {},
): IJourneyLesson {
  return {
    id,
    title: `Aula ${id}`,
    type: "video",
    durationMinutes: 10,
    xp: 10,
    url: `https://cursos.exemplo.test/aulas/${id}`,
    completedOn: null,
    group: null,
    ...overrides,
  };
}

const LOADED: IJourneyModule[] = [
  {
    id: "m2",
    title: "SQL",
    courseTitle: "SQL essencial",
    lessons: [
      lesson("5", { group: "Consultas" }),
      lesson("6", { group: "Consultas", completedOn: "2026-12-20" }),
      lesson("7", {
        type: "text",
        durationMinutes: null,
        completedOn: "2026-12-19",
        archived: true,
      }),
    ],
  },
];

function phases(completedLessons = 2): IJourneyPhase[] {
  return [
    {
      id: "p1",
      title: "Git no dia a dia",
      status: "current",
      modules: [
        {
          id: "m1",
          title: "Git básico",
          courseTitle: "Git e versionamento",
          lessons: [lesson("1")],
        },
      ],
    },
    {
      id: "p2",
      title: "Banco de dados",
      status: "upcoming",
      lessonsUrl: URL,
      modules: [
        {
          id: "m2",
          title: "SQL",
          courseTitle: "SQL essencial",
          lessons: [],
          collapsed: {
            lessonCount: 3,
            completedLessons,
            totalMinutes: 20,
            completedMinutes: 10,
          },
        },
      ],
    },
  ];
}

function completionWith(
  answer: (formData: FormData) => TLessonCompletionState,
): ILessonCompletion {
  return {
    today: "2026-12-23",
    yesterday: "2026-12-22",
    action: vi.fn(async (_state: TLessonCompletionState, formData: FormData) =>
      answer(formData),
    ),
  };
}

function answering(...bodies: (IJourneyModule[] | "fail")[]) {
  const fetchMock = vi.fn(async (): Promise<Response> => {
    const body = bodies.length > 1 ? bodies.shift() : bodies[0];
    if (body === "fail" || body === undefined) {
      return new Response(null, { status: 500 });
    }
    return Response.json({ modules: body });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function phaseTwo(): HTMLElement {
  return screen.getByRole("group", { name: /Fase 2/ });
}

function toggle(phase: HTMLElement): void {
  const summary = phase.querySelector("summary");
  if (!summary) throw new Error("The Phase has no summary");
  fireEvent.click(summary);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PhaseList, for a Phase whose Lessons load on demand", () => {
  it("loads nothing until the Learner opens the Phase", () => {
    const fetchMock = answering(LOADED);
    render(<PhaseList phases={phases()} />);

    expect(phaseTwo()).not.toHaveAttribute("open");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("loads the Phase's Lessons the first time it opens and shows them like the current Phase's", async () => {
    const fetchMock = answering(LOADED);
    render(
      <PhaseList
        phases={phases()}
        completion={completionWith(() => ({
          status: "completed",
          completedOn: "2026-12-23",
        }))}
      />,
    );

    toggle(phaseTwo());

    const phase = phaseTwo();
    expect(
      await within(phase).findByRole("button", { name: "Concluir Aula 5" }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(URL, expect.anything());
    expect(within(phase).getByText("Consultas")).toBeInTheDocument();
    expect(
      within(phase).getByRole("link", {
        name: "Abrir Aula 5 na plataforma original",
      }),
    ).toHaveAttribute("href", "https://cursos.exemplo.test/aulas/5");
    expect(within(phase).getByText("Concluída em 20 de dez.")).toBeVisible();
    expect(within(phase).getByText("Aula arquivada")).toBeInTheDocument();
    expect(
      within(phase).queryByRole("link", { name: /Abrir Aula 7/ }),
    ).toBeNull();
  });

  it("shows that the Lessons are loading meanwhile", async () => {
    let finish: (response: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          }),
      ),
    );
    render(<PhaseList phases={phases()} />);

    toggle(phaseTwo());

    expect(await within(phaseTwo()).findByRole("status")).toHaveTextContent(
      "Carregando as aulas da fase…",
    );
    finish(Response.json({ modules: LOADED }));
    expect(
      await within(phaseTwo()).findByRole("button", {
        name: "Concluir Aula 5",
      }),
    ).toBeInTheDocument();
    expect(within(phaseTwo()).queryByRole("status")).toBeNull();
  });

  it("does not load the Phase again when it is closed and reopened", async () => {
    const fetchMock = answering(LOADED);
    render(<PhaseList phases={phases()} />);

    toggle(phaseTwo());
    await within(phaseTwo()).findByRole("button", { name: "Concluir Aula 5" });
    toggle(phaseTwo());
    toggle(phaseTwo());

    expect(phaseTwo()).toHaveAttribute("open");
    expect(
      within(phaseTwo()).getByRole("button", { name: "Concluir Aula 5" }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("says when the Lessons could not load, and loads them on retry", async () => {
    const fetchMock = answering("fail", LOADED);
    render(<PhaseList phases={phases()} />);

    toggle(phaseTwo());
    const alert = await within(phaseTwo()).findByRole("alert");
    expect(alert).toHaveTextContent(
      "Não foi possível carregar as aulas desta fase.",
    );
    fireEvent.click(
      within(alert).getByRole("button", { name: "Tentar de novo" }),
    );

    expect(
      await within(phaseTwo()).findByRole("button", {
        name: "Concluir Aula 5",
      }),
    ).toBeInTheDocument();
    expect(within(phaseTwo()).queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("completes a Lesson of a Phase that is not the current one and keeps showing the Phase's Lessons", async () => {
    const fetchMock = answering(LOADED);
    const completion = completionWith((formData) => ({
      status: "completed",
      completedOn: String(formData.get("studyDay")),
    }));
    render(<PhaseList phases={phases()} completion={completion} />);
    // The open dialog hides the page from the accessibility tree.
    const phase = phaseTwo();

    toggle(phase);
    fireEvent.click(
      await within(phase).findByRole("button", { name: "Concluir Aula 5" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Concluir aula" });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Hoje, 23 de dez." }),
    );

    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(within(phase).getByText("Concluída em 23 de dez.")).toBeVisible();
    expect(
      within(phase).queryByRole("button", { name: "Concluir Aula 5" }),
    ).toBeNull();
    expect(phase).toHaveAttribute("open");
    expect(completion.action).toHaveBeenCalledTimes(1);
    const [[, sent]] = vi.mocked(completion.action).mock.calls;
    expect(sent?.get("lessonId")).toBe("5");
    expect(sent?.get("studyDay")).toBe("2026-12-23");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the Lessons in place and refreshes them when the Phase's progress changes elsewhere", async () => {
    const fetchMock = answering(LOADED, [
      {
        ...LOADED[0],
        id: "m2",
        title: "SQL",
        courseTitle: "SQL essencial",
        lessons: [
          lesson("5", { group: "Consultas", completedOn: "2026-12-22" }),
          ...(LOADED[0]?.lessons.slice(1) ?? []),
        ],
      },
    ]);
    const { rerender } = render(<PhaseList phases={phases(2)} />);

    toggle(phaseTwo());
    await within(phaseTwo()).findByRole("button", { name: "Concluir Aula 5" });
    // Another tab completed Aula 5, and the page was refreshed.
    rerender(<PhaseList phases={phases(3)} />);

    expect(phaseTwo()).toHaveAttribute("open");
    expect(
      await within(phaseTwo()).findByText("Concluída em 22 de dez."),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
