import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CourseMapImport } from "./course-map-import";

const actions = vi.hoisted(() => ({
  previewCourseMapFile: vi.fn(),
  importCourseMapFile: vi.fn(),
  startJourneyFromCourse: vi.fn(),
  addNewModulesToJourney: vi.fn(),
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

const UPDATE = {
  courseId: "course-1",
  fingerprint: "plan-1",
  title: "Curso Fictício de Astronomia de Bolso",
  completeness: "complete",
  course: {
    title: "Curso Fictício de Astronomia de Bolso",
    previousTitle: null,
    fields: [],
  },
  hasChanges: true,
  groups: [
    {
      level: "modules",
      kind: "added",
      items: [
        {
          kind: "added",
          title: "A Lua",
          previousTitle: null,
          fields: [],
          moduleTitle: null,
        },
      ],
      count: 1,
    },
    {
      level: "lessons",
      kind: "changed",
      items: [
        {
          kind: "changed",
          title: "As constelações",
          previousTitle: "Constelações principais",
          fields: ["title", "duration"],
          moduleTitle: "Olhando para o céu",
        },
      ],
      count: 1,
    },
    {
      level: "lessons",
      kind: "archived",
      items: [
        {
          kind: "archived",
          title: "Boas-vindas",
          previousTitle: null,
          fields: [],
          moduleTitle: "Olhando para o céu",
        },
      ],
      count: 3,
    },
  ],
};

function chooseFile() {
  render(<CourseMapImport />);
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  fireEvent.change(input as HTMLInputElement, {
    target: { files: [new File(["{}"], "mapa.json")] },
  });
}

describe("CourseMapImport for a Course already in the Catalog", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    actions.previewCourseMapFile.mockResolvedValue({
      status: "update_ready",
      update: UPDATE,
    });
    actions.importCourseMapFile.mockResolvedValue({
      status: "updated",
      update: UPDATE,
      newModules: [{ id: "module-moon", title: "A Lua" }],
    });
    actions.addNewModulesToJourney.mockResolvedValue({ status: "added" });
  });

  it("previews what changes before saving anything", async () => {
    chooseFile();

    expect(await screen.findByText("Aulas arquivadas")).toBeInTheDocument();
    expect(screen.getByText("Módulos novos")).toBeInTheDocument();
    expect(
      screen.getByText(
        "antes: Constelações principais · muda título e duração",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("1 aula alterada · 3 aulas arquivadas"),
    ).toBeInTheDocument();
    expect(screen.getByText("e mais 2.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Confirmar atualização" }),
    ).toBeInTheDocument();
    expect(actions.importCourseMapFile).not.toHaveBeenCalled();
  });

  it("offers nothing to confirm when nothing changed", async () => {
    actions.previewCourseMapFile.mockResolvedValue({
      status: "update_ready",
      update: { ...UPDATE, hasChanges: false, groups: [] },
    });
    chooseFile();

    expect(
      await screen.findByText("Nada mudou desde a última importação."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Confirmar atualização" }),
    ).toBeNull();
    expect(screen.getByRole("link", { name: "Ver o curso" })).toHaveAttribute(
      "href",
      "/catalogo/cursos/course-1",
    );
  });

  it("offers the new Modules to the Active Journey after the update, without adding them on its own", async () => {
    chooseFile();
    const confirm = await screen.findByRole("button", {
      name: "Confirmar atualização",
    });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    expect(await screen.findByText("Curso atualizado")).toBeInTheDocument();
    expect(actions.importCourseMapFile).toHaveBeenCalledExactlyOnceWith(
      expect.any(FormData),
      "update",
      "plan-1",
    );
    expect(screen.getByText("1 módulo novo")).toBeInTheDocument();
    expect(actions.addNewModulesToJourney).not.toHaveBeenCalled();

    const add = screen.getByRole("button", {
      name: "Adicionar à jornada ativa",
    });
    await waitFor(() => expect(add).toBeEnabled());
    fireEvent.click(add);

    expect(
      await screen.findByText(/Adicionados numa fase nova/),
    ).toBeInTheDocument();
    expect(actions.addNewModulesToJourney).toHaveBeenCalledExactlyOnceWith(
      "course-1",
      ["module-moon"],
    );
  });
});
