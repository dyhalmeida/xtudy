import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type {
  IJourneyLesson,
  TLessonCompletionState,
} from "@/components/phase-list/journey.types";
import { LessonRow } from "./lesson-row";

const LESSON: IJourneyLesson = {
  id: "1",
  title: "Constelações principais",
  type: "video",
  durationMinutes: 12,
  xp: null,
  url: "https://cursos.exemplo.test/aulas/1",
  completedOn: null,
  group: null,
};

describe("LessonRow", () => {
  it("opens the Lesson on the original platform in a new tab", () => {
    render(<LessonRow lesson={LESSON} />);

    const link = screen.getByRole("link", { name: /Abrir Constelações/ });
    expect(link).toHaveAttribute("href", LESSON.url);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("shows no XP and no completion control while XP does not exist", () => {
    render(<LessonRow lesson={LESSON} />);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(/XP/)).toBeNull();
  });

  it("shows the XP and the completion control once the Lesson has XP", () => {
    render(<LessonRow lesson={{ ...LESSON, xp: 12 }} />);

    expect(
      screen.getByRole("button", { name: /Concluir Constelações/ }),
    ).toBeInTheDocument();
  });

  it("keeps the completion control apart from the link, and completes nothing on its own", async () => {
    const action = vi.fn(
      async (): Promise<TLessonCompletionState> => ({
        status: "completed",
        completedOn: "2026-12-23",
      }),
    );
    render(
      <LessonRow
        lesson={{ ...LESSON, xp: 12 }}
        completion={{ today: "2026-12-23", yesterday: "2026-12-22", action }}
      />,
    );

    const control = screen.getByRole("button", {
      name: "Concluir Constelações principais",
    });
    const link = screen.getByRole("link", { name: /Abrir Constelações/ });
    expect(link).not.toContainElement(control);
    expect(control).not.toContainElement(link);

    fireEvent.click(link);
    fireEvent.click(control);

    expect(
      await screen.findByRole("dialog", { name: "Concluir aula" }),
    ).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  it("shows the completion day instead of the control once completed", () => {
    render(
      <LessonRow
        lesson={{ ...LESSON, xp: 12, completedOn: "2026-12-22" }}
        completion={{
          today: "2026-12-23",
          yesterday: "2026-12-22",
          action: vi.fn(),
        }}
      />,
    );

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Concluída em 22 de dez.")).toBeInTheDocument();
  });

  it("marks an Archived Lesson, keeps its completion and offers no link to a Lesson that is gone", () => {
    render(
      <LessonRow
        lesson={{
          ...LESSON,
          xp: 12,
          completedOn: "2026-12-20",
          archived: true,
        }}
      />,
    );

    expect(screen.getByText("Aula arquivada")).toBeInTheDocument();
    expect(screen.getByText(/Concluída em/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
