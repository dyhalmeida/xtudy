import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { describeCourseMapIssues } from "./describe-issues";
import { validateCourseMap } from "./schema";

function fictionalMap() {
  return JSON.parse(
    readFileSync(
      "tests/fixtures/course-maps/fictional.course-map.json",
      "utf8",
    ),
  );
}

/** Validates a broken copy of the fictional map and describes its issues. */
function describeBroken(
  breakIt: (map: ReturnType<typeof fictionalMap>) => void,
) {
  const map = fictionalMap();
  breakIt(map);
  const result = validateCourseMap(map);
  if (result.success) throw new Error("Expected the map to be invalid");
  return describeCourseMapIssues(result.issues, map);
}

describe("describeCourseMapIssues", () => {
  it("names the Module and Lesson by position and title", () => {
    const [problem] = describeBroken((map) => {
      map.modules[1].lessons[0].url = "nope";
    });

    expect(problem).toEqual({
      where:
        "Módulo 2 “Ferramentas do observador” › Aula 1 “Binóculos ou telescópio?” › link",
      problem: "Link inválido: use um endereço https completo.",
    });
  });

  it("explains a missing field and a field the format does not accept", () => {
    const problems = describeBroken((map) => {
      delete map.course.title;
      map.modules[0].lessons[0].token = "secret";
    });

    expect(problems).toEqual([
      { where: "Curso › título", problem: "Campo obrigatório ausente." },
      {
        where: "Módulo 1 “Olhando para o céu” › Aula 1 “Boas-vindas”",
        problem: "Campo não permitido: “token”.",
      },
    ]);
  });

  it("says that only videos have a duration", () => {
    const [problem] = describeBroken((map) => {
      map.modules[0].lessons[2].durationSeconds = 60;
    });

    expect(problem?.problem).toBe("Só aulas em vídeo podem ter duração.");
  });

  it("translates the rules that span several items", () => {
    const problems = describeBroken((map) => {
      map.modules[1].lessons[1].sourceId = "les-welcome";
      map.modules[2].lessons[0].url = "https://outro.exemplo.test/aula";
      map.sections[1].moduleIds.push("mod-ghost");
    });

    expect(problems.map((item) => item.problem)).toEqual(
      expect.arrayContaining([
        "O identificador “les-welcome” aparece mais de uma vez no mapa.",
        "O link precisa apontar para a plataforma do curso (cursos.exemplo.test), não para outro.exemplo.test.",
        "A seção lista o módulo “mod-ghost”, que não está no mapa.",
      ]),
    );
    expect(
      problems.find((item) => item.problem.includes("mod-ghost"))?.where,
    ).toBe("Seção 2 “Prática” › módulo 2 da lista");
  });

  it("refuses a lesson type and a schema version it does not know", () => {
    const problems = describeBroken((map) => {
      map.schemaVersion = 2;
      map.modules[0].lessons[0].type = "pdf";
    });

    expect(problems).toEqual([
      {
        where: "Versão do formato (schemaVersion)",
        problem: "Versão do formato não suportada: este app lê a versão 1.",
      },
      {
        where: "Módulo 1 “Olhando para o céu” › Aula 1 “Boas-vindas” › tipo",
        problem: "Tipo de aula desconhecido: use video, text, link ou quiz.",
      },
    ]);
  });

  it("never shows the English messages of the schema", () => {
    const problems = describeBroken((map) => {
      map.completeness = "full";
      map.modules[0].lessons = [];
      map.modules[1].lessons[0].durationSeconds = -1;
      map.modules[2].lessons[0].url = "https://user:pw@cursos.exemplo.test/a";
      map.sections[0].moduleIds = ["mod-sky"];
    });

    expect(problems.length).toBeGreaterThanOrEqual(4);
    for (const { where, problem } of problems) {
      expect(`${where} ${problem}`).not.toMatch(
        /\b(Invalid|expected|Too small|must|belongs|Unrecognized)\b/,
      );
    }
  });

  it("describes a file that is not a Course Map at all", () => {
    const result = validateCourseMap([1, 2]);
    if (result.success) throw new Error("Expected the map to be invalid");

    expect(describeCourseMapIssues(result.issues, [1, 2])).toEqual([
      {
        where: "Arquivo",
        problem: "O arquivo não descreve um mapa do curso.",
      },
    ]);
  });

  it("explains a video longer than 24 hours and a NUL character", () => {
    const problems = describeBroken((map) => {
      map.modules[0].lessons[0].durationSeconds = 90_000;
      map.modules[0].title = "Olhando\u0000";
    });

    expect(problems.map((item) => item.problem)).toEqual(
      expect.arrayContaining([
        "A duração deve ser de no máximo 24 horas (86.400 segundos).",
        "O texto contém um caractere nulo (\\u0000), que não pode ser salvo.",
      ]),
    );
  });
});
