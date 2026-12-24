import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type {
  ILessonCompletion,
  TLessonCompletionState,
} from "@/components/phase-list/journey.types";

import { CompleteLessonDialog } from "./complete-lesson-dialog";

const LESSON = { id: "lesson-1", title: "Constelações principais", xp: 22 };

function completionWith(
  answer: () => Promise<TLessonCompletionState>,
): ILessonCompletion & { received: FormData[] } {
  const received: FormData[] = [];
  return {
    today: "2026-12-23",
    yesterday: "2026-12-22",
    received,
    action: vi.fn(
      async (_state: TLessonCompletionState, formData: FormData) => {
        received.push(formData);
        return answer();
      },
    ),
  };
}

async function openDialog() {
  fireEvent.click(
    screen.getByRole("button", { name: "Concluir Constelações principais" }),
  );
  return screen.findByRole("dialog", { name: "Concluir aula" });
}

describe("CompleteLessonDialog", () => {
  it("asks before completing, showing the XP and the two days to choose from", async () => {
    const completion = completionWith(async () => ({
      status: "completed",
      completedOn: "2026-12-23",
    }));
    render(<CompleteLessonDialog lesson={LESSON} completion={completion} />);

    const dialog = await openDialog();

    expect(dialog).toHaveTextContent("22 XP");
    expect(
      within(dialog).getByRole("button", { name: "Hoje, 23 de dez." }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Ontem, 22 de dez." }),
    ).toBeInTheDocument();
    expect(completion.action).not.toHaveBeenCalled();
  });

  it("completes the Lesson for the day the Learner chooses", async () => {
    const completion = completionWith(async () => ({
      status: "completed",
      completedOn: "2026-12-23",
    }));
    render(<CompleteLessonDialog lesson={LESSON} completion={completion} />);

    const dialog = await openDialog();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Ontem, 22 de dez." }),
    );

    await vi.waitFor(() => expect(completion.received).toHaveLength(1));
    const [sent] = completion.received;
    expect(sent?.get("lessonId")).toBe("lesson-1");
    expect(sent?.get("studyDay")).toBe("2026-12-22");
  });

  it("says so when the day changed since the page loaded", async () => {
    const completion = completionWith(async () => ({
      status: "day_not_allowed",
    }));
    render(<CompleteLessonDialog lesson={LESSON} completion={completion} />);

    const dialog = await openDialog();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Hoje, 23 de dez." }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "O dia mudou",
    );
  });

  it("reports a failed request instead of breaking the page", async () => {
    const completion = completionWith(async () => {
      throw new Error("offline");
    });
    render(<CompleteLessonDialog lesson={LESSON} completion={completion} />);

    const dialog = await openDialog();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Hoje, 23 de dez." }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Não foi possível concluir a aula",
    );
  });

  it("forgets an earlier error once the dialog is closed and opened again", async () => {
    const completion = completionWith(async () => ({ status: "failed" }));
    render(<CompleteLessonDialog lesson={LESSON} completion={completion} />);

    const first = await openDialog();
    fireEvent.click(
      within(first).getByRole("button", { name: "Hoje, 23 de dez." }),
    );
    await within(first).findByRole("alert");
    fireEvent.click(within(first).getByRole("button", { name: "Cancelar" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const second = await openDialog();

    expect(within(second).queryByRole("alert")).toBeNull();
  });
});
