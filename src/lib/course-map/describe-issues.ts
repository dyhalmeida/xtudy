import type { CourseMapIssue } from "./schema";

/** A Course Map problem as the Learner reads it, in pt-BR. */
export interface ICourseMapProblem {
  /** Which item is wrong, named by position and title when they are known. */
  where: string;
  problem: string;
}

type Path = CourseMapIssue["path"];

const FIELD_LABEL: Record<string, string> = {
  schemaVersion: "Versão do formato (schemaVersion)",
  completeness: "Abrangência (completeness)",
  course: "Curso",
  sections: "Lista de seções",
  modules: "Lista de módulos",
  sourceId: "identificador (sourceId)",
  title: "título",
  url: "link",
  type: "tipo",
  group: "grupo",
  durationSeconds: "duração",
  lessons: "lista de aulas",
  moduleIds: "lista de módulos",
};

const TEXT_FIELDS = new Set(["sourceId", "title", "url", "group"]);
const LIST_FIELDS = new Set(["sections", "modules", "lessons", "moduleIds"]);

const LESSON_KEYS = ["sourceId", "title", "url", "group", "type"];
const ALLOWED_KEYS = {
  root: new Set([
    "schemaVersion",
    "completeness",
    "course",
    "sections",
    "modules",
  ]),
  course: new Set(["sourceId", "title", "url"]),
  section: new Set(["sourceId", "title", "moduleIds"]),
  module: new Set(["sourceId", "title", "lessons"]),
  lesson: new Set(LESSON_KEYS),
  video: new Set([...LESSON_KEYS, "durationSeconds"]),
};

/**
 * Turns schema issues into pt-BR problems a person understands. The English
 * `message` of each issue is never used: the text comes from its `code` and
 * `path`, and `input` (the parsed file) supplies the titles of the items.
 */
export function describeCourseMapIssues(
  issues: CourseMapIssue[],
  input: unknown,
): ICourseMapProblem[] {
  return issues.map((issue) => ({
    where: describeWhere(issue.path, input),
    problem: describeProblem(issue, input),
  }));
}

function describeWhere(path: Path, input: unknown): string {
  if (path.length === 0) return "Arquivo";

  const [head, index, ...rest] = path;
  if (head === "course") {
    return join(["Curso", ...fieldLabels([index, ...rest])]);
  }

  if (head === "sections" && typeof index === "number") {
    const section = itemAt(input, ["sections", index]);
    const parts = [named("Seção", index, section)];
    const [field, position] = rest;
    if (field === "moduleIds" && typeof position === "number") {
      parts.push(`módulo ${position + 1} da lista`);
      return join(parts);
    }
    return join([...parts, ...fieldLabels(rest)]);
  }

  if (head === "modules" && typeof index === "number") {
    const module = itemAt(input, ["modules", index]);
    const parts = [named("Módulo", index, module)];
    const [field, position, ...lessonRest] = rest;
    if (field === "lessons" && typeof position === "number") {
      const lesson = itemAt(input, ["modules", index, "lessons", position]);
      parts.push(named("Aula", position, lesson));
      return join([...parts, ...fieldLabels(lessonRest)]);
    }
    return join([...parts, ...fieldLabels(rest)]);
  }

  const [first, ...others] = fieldLabels(path);
  return join([capitalize(first ?? "Arquivo"), ...others]);
}

function describeProblem(issue: CourseMapIssue, input: unknown): string {
  const field = lastField(issue.path);
  const value = itemAt(input, issue.path);

  switch (issue.code) {
    case "invalid_type":
      if (issue.path.length === 0) {
        return "O arquivo não descreve um mapa do curso.";
      }
      if (value === undefined) return "Campo obrigatório ausente.";
      if (field === "durationSeconds") {
        return "A duração deve ser um número inteiro de segundos.";
      }
      if (field && TEXT_FIELDS.has(field)) return "Deve ser um texto.";
      if (field && LIST_FIELDS.has(field)) return "Deve ser uma lista.";
      return "Tem um tipo de valor que o formato não aceita.";

    case "too_small":
      if (field === "durationSeconds") {
        return "A duração deve ser maior que zero.";
      }
      if (field === "lessons")
        return "O módulo precisa ter pelo menos uma aula.";
      if (field === "modules")
        return "O mapa precisa ter pelo menos um módulo.";
      if (field === "sections") {
        return "Quando há seções, o mapa precisa listar pelo menos uma.";
      }
      if (field === "moduleIds") {
        return "A seção precisa ter pelo menos um módulo.";
      }
      return "Não pode ficar vazio.";

    case "too_big":
      if (field === "durationSeconds") {
        return "A duração deve ser de no máximo 24 horas (86.400 segundos).";
      }
      return "O valor é grande demais.";

    case "invalid_format":
      return "Link inválido: use um endereço https completo.";

    case "invalid_value":
      if (field === "schemaVersion") {
        return "Versão do formato não suportada: este app lê a versão 1.";
      }
      if (field === "completeness") {
        return "Use “complete” para o curso inteiro ou “partial” para só alguns módulos.";
      }
      return "Valor não permitido.";

    case "invalid_union":
      if (field === "type") {
        return "Tipo de aula desconhecido: use video, text, link ou quiz.";
      }
      return "O valor não corresponde a nenhuma forma aceita.";

    case "unrecognized_keys":
      return describeUnknownKeys(issue.path, value);

    case "custom":
      return "O link não pode conter usuário ou senha.";

    case "nul_character":
      return "O texto contém um caractere nulo (\\u0000), que não pode ser salvo.";

    case "duplicate_id":
      if (issue.path.includes("moduleIds")) {
        return `O módulo “${String(value)}” aparece em mais de uma seção ou mais de uma vez na mesma seção.`;
      }
      return `O identificador “${String(value)}” aparece mais de uma vez no mapa.`;

    case "foreign_host":
      return `O link precisa apontar para a plataforma do curso (${hostOf(itemAt(input, ["course", "url"]))}), não para ${hostOf(value)}.`;

    case "unknown_module":
      return `A seção lista o módulo “${String(value)}”, que não está no mapa.`;

    case "module_without_section":
      return "O módulo não pertence a nenhuma seção.";

    default:
      return "Valor inválido.";
  }
}

function describeUnknownKeys(path: Path, value: unknown): string {
  if (!isRecord(value)) return "Contém campos que o formato não aceita.";

  const allowed = allowedKeysAt(path, value);
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));
  if (
    unknown.length === 1 &&
    unknown[0] === "durationSeconds" &&
    value.type !== "video"
  ) {
    return "Só aulas em vídeo podem ter duração.";
  }
  if (unknown.length === 0) return "Contém campos que o formato não aceita.";

  const names = unknown.map((key) => `“${key}”`).join(", ");
  return unknown.length === 1
    ? `Campo não permitido: ${names}.`
    : `Campos não permitidos: ${names}.`;
}

function allowedKeysAt(
  path: Path,
  value: Record<string, unknown>,
): ReadonlySet<string> {
  if (path.length === 0) return ALLOWED_KEYS.root;
  if (path.length === 1 && path[0] === "course") return ALLOWED_KEYS.course;
  if (path.length === 2 && path[0] === "sections") return ALLOWED_KEYS.section;
  if (path.length === 2 && path[0] === "modules") return ALLOWED_KEYS.module;
  if (path.length === 4 && path[2] === "lessons") {
    return value.type === "video" ? ALLOWED_KEYS.video : ALLOWED_KEYS.lesson;
  }
  return new Set();
}

function named(kind: string, index: number, item: unknown): string {
  const title = isRecord(item) ? item.title : undefined;
  return typeof title === "string" && title.trim() !== ""
    ? `${kind} ${index + 1} “${title.trim()}”`
    : `${kind} ${index + 1}`;
}

function fieldLabels(path: (string | number | undefined)[]): string[] {
  return path.flatMap((segment) => {
    if (typeof segment === "number") return [`item ${segment + 1}`];
    if (segment === undefined) return [];
    return [FIELD_LABEL[segment] ?? segment];
  });
}

function lastField(path: Path): string | undefined {
  for (let index = path.length - 1; index >= 0; index -= 1) {
    const segment = path[index];
    if (typeof segment === "string") return segment;
  }
  return undefined;
}

function itemAt(input: unknown, path: Path): unknown {
  let current: unknown = input;
  for (const segment of path) {
    if (typeof segment === "number") {
      current = Array.isArray(current) ? current[segment] : undefined;
    } else {
      current = isRecord(current) ? current[segment] : undefined;
    }
  }
  return current;
}

function hostOf(value: unknown): string {
  if (typeof value !== "string" || !URL.canParse(value)) return "?";
  return new URL(value).host;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function join(parts: string[]): string {
  return parts.join(" › ");
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
