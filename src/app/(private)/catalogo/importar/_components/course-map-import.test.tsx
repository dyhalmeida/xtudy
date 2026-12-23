import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CourseMapImport } from "./course-map-import";

const actions = vi.hoisted(() => ({
  previewCourseMapFile: vi.fn(),
  importCourseMapFile: vi.fn(),
  startJourneyFromCourse: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("../actions", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const PREVIEW = {
  title: "Curso Fictício de Astronomia de Bolso",
  host: "cursos.exemplo.test",
  completeness: "complete",
  sections: 1,
  modules: 1,
  lessons: 1,
  lessonsByType: { video: 1, text: 0, link: 0, quiz: 0 },
  videoDurationSeconds: 600,
  structure: [],
  videosWithoutDuration: [],
  videosWithoutDurationCount: 0,
};

/** Chooses a file, then confirms the import, and waits for the choice. */
async function importACourse() {
  render(<CourseMapImport />);
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  fireEvent.change(input as HTMLInputElement, {
    target: { files: [new File(["{}"], "mapa.json")] },
  });
  const confirm = await screen.findByRole("button", {
    name: "Confirmar importação",
  });
  // The button shows as soon as the preview is ready but stays disabled until
  // the preview request settles.
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await screen.findByText("Curso importado");
  // The choice shows as soon as the import settles but stays disabled until
  // the import request ends, so wait for it to be usable before acting.
  const create = await screen.findByRole("button", {
    name: "Criar jornada com este curso",
  });
  await waitFor(() => expect(create).toBeEnabled());
  return create;
}

describe("CourseMapImport after an import", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    actions.previewCourseMapFile.mockResolvedValue({
      status: "ready",
      preview: PREVIEW,
    });
    actions.importCourseMapFile.mockResolvedValue({
      status: "imported",
      courseId: "course-1",
    });
    actions.startJourneyFromCourse.mockResolvedValue({
      status: "started",
      active: true,
    });
  });

  it("offers a Journey or keeping the Course in the Catalog, and nothing else yet", async () => {
    const create = await importACourse();

    expect(create).toBeEnabled();
    expect(
      screen.getByRole("link", { name: "Só manter no catálogo" }),
    ).toHaveAttribute("href", "/catalogo/cursos/course-1");
    expect(actions.startJourneyFromCourse).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("creates no Journey when the Learner only keeps the Course", async () => {
    await importACourse();

    const keep = screen.getByRole("link", { name: "Só manter no catálogo" });
    keep.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(keep);

    expect(actions.startJourneyFromCourse).not.toHaveBeenCalled();
  });

  it("creates the Journey of the imported Course and goes to the home screen", async () => {
    const create = await importACourse();

    fireEvent.click(create);

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/"));
    expect(actions.startJourneyFromCourse).toHaveBeenCalledExactlyOnceWith(
      "course-1",
    );
  });

  it("says so when the new Journey is not the active one, instead of going home", async () => {
    const create = await importACourse();
    actions.startJourneyFromCourse.mockResolvedValue({
      status: "started",
      active: false,
    });

    fireEvent.click(create);

    expect(
      await screen.findByText("Jornada criada", undefined),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ir para a jornada ativa" }),
    ).toHaveAttribute("href", "/");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("stays on the choice and says so when the Journey cannot be created", async () => {
    const create = await importACourse();
    actions.startJourneyFromCourse.mockResolvedValue({
      status: "course_not_found",
    });

    fireEvent.click(create);

    expect(await screen.findByRole("alert", undefined)).toHaveTextContent(
      "Algo deu errado ao criar a jornada",
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Criar jornada com este curso" }),
      ).toBeEnabled(),
    );
    expect(router.push).not.toHaveBeenCalled();
  });
});
