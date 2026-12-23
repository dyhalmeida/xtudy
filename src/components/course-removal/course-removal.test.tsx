import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CourseRemoval, type ICourseRemovalProps } from "./course-removal";

function setup(course: Partial<ICourseRemovalProps["course"]> = {}) {
  const actions = {
    archiveAction: vi.fn(),
    restoreAction: vi.fn(),
    deleteAction: vi.fn(),
  };
  render(
    <CourseRemoval
      course={{
        id: "course-1",
        title: "Curso Fictício",
        archived: false,
        completedLessons: 0,
        ...course,
      }}
      {...actions}
    />,
  );
  return actions;
}

describe("CourseRemoval", () => {
  it("asks for confirmation before deleting a Course without completions", async () => {
    const { deleteAction } = setup();

    fireEvent.click(screen.getByRole("button", { name: "Excluir curso" }));
    const dialog = await screen.findByRole("dialog", { name: "Excluir curso" });

    expect(deleteAction).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent("Curso Fictício");
    expect(dialog).toHaveTextContent(
      "tira os módulos dele de todas as jornadas",
    );

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Excluir curso" }),
    );
    await vi.waitFor(() => expect(deleteAction).toHaveBeenCalledTimes(1));
    const [sent] = deleteAction.mock.calls[0] ?? [];
    expect((sent as FormData).get("courseId")).toBe("course-1");
  });

  it("does not delete when the Learner cancels", async () => {
    const { deleteAction } = setup();

    fireEvent.click(screen.getByRole("button", { name: "Excluir curso" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));

    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(deleteAction).not.toHaveBeenCalled();
  });

  it("explains why a Course with completions cannot be deleted, and still archives it", () => {
    const { archiveAction } = setup({ completedLessons: 3 });

    expect(screen.queryByRole("button", { name: "Excluir curso" })).toBeNull();
    expect(
      screen.getByText("Este curso não pode ser excluído."),
    ).toBeInTheDocument();
    expect(screen.getByText(/3 aulas dele/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Arquivar curso" }));
    expect(archiveAction).toHaveBeenCalledTimes(1);
  });

  it("offers to restore an archived Course", () => {
    const { restoreAction } = setup({ archived: true });

    expect(screen.queryByRole("button", { name: "Arquivar curso" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Restaurar curso" }));
    expect(restoreAction).toHaveBeenCalledTimes(1);
  });
});
