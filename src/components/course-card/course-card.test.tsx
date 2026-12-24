import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ICatalogCourse } from "./catalog.types";
import { CourseCard } from "./course-card";

function course(completed: boolean): ICatalogCourse {
  return {
    id: "c1",
    title: "Git e versionamento",
    sourceHost: "cursos.exemplo.com",
    isArchived: false,
    isInActiveJourney: true,
    modules: [
      {
        id: "m1",
        title: "Git básico",
        lessons: [
          {
            id: "l1",
            title: "Primeiro commit",
            type: "video",
            durationMinutes: 90,
            group: "Começando",
            isCompleted: completed,
            isArchived: false,
          },
          {
            id: "l2",
            title: "Aula removida da origem",
            type: "text",
            durationMinutes: null,
            group: null,
            isCompleted: true,
            isArchived: true,
          },
        ],
      },
    ],
  };
}

describe("CourseCard", () => {
  it("summarises the Course structure in Modules, Lessons and hours", () => {
    render(<CourseCard course={course(false)} />);

    expect(
      screen.getByRole("heading", { name: "Git e versionamento" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 módulo · 2 aulas · 1h30")).toBeInTheDocument();
    expect(screen.getByText("Na jornada ativa")).toBeInTheDocument();
  });

  it("lists Modules, Lesson Groups and Lessons, flagging Archived Lessons", () => {
    render(<CourseCard course={course(false)} />);

    fireEvent.click(screen.getByText("Ver estrutura"));

    expect(screen.getByText("Começando")).toBeVisible();
    expect(screen.getByText("Primeiro commit")).toBeVisible();
    expect(screen.getByText("Aula arquivada")).toBeVisible();
  });

  it("offers archiving a Course with progress and deleting one never started", () => {
    const { unmount } = render(<CourseCard course={course(true)} />);
    expect(
      screen.getByRole("button", { name: "Arquivar Git e versionamento" }),
    ).toBeInTheDocument();
    unmount();

    const neverStarted = course(false);
    neverStarted.modules[0].lessons = neverStarted.modules[0].lessons.slice(
      0,
      1,
    );
    render(<CourseCard course={neverStarted} />);
    expect(
      screen.getByRole("button", { name: "Excluir Git e versionamento" }),
    ).toBeInTheDocument();
  });
});
