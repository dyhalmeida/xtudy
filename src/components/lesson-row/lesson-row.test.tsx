import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { IJourneyLesson } from "@/components/phase-list/journey.types";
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
});
