import { MAX_TITLE_LENGTH } from "@/server/application/journey-title";

export type TNoticeTone = "success" | "error";

export interface INotice {
  tone: TNoticeTone;
  text: string;
}

/** Query parameter that carries the message of the action that just ran. */
export const NOTICE_PARAM = "aviso";
/** Query parameter naming the Journey a message talks about. */
export const NOTICE_JOURNEY_PARAM = "jornada";

export interface INoticeContext {
  /** Title of the Journey named by `NOTICE_JOURNEY_PARAM`, when it exists. */
  journeyTitle?: string;
}

/**
 * The message for a code an action left in the URL, or null for an unknown
 * code: the code is only a key, never shown as it came.
 */
export function describeNotice(
  code: string | undefined,
  { journeyTitle }: INoticeContext = {},
): INotice | null {
  const named = journeyTitle ? `“${journeyTitle}”` : "A jornada";
  switch (code) {
    case "jornada-criada":
      return {
        tone: "success",
        text: "Jornada criada. Crie fases e adicione módulos do catálogo.",
      };
    case "jornada-criada-inativa":
      return {
        tone: "success",
        text: "Jornada criada. A sua jornada ativa continua a mesma: use “Ativar esta jornada” quando quiser segui-la.",
      };
    case "jornada-ativada":
      return { tone: "success", text: `${named} agora é a sua jornada ativa.` };
    case "nome-salvo":
      return { tone: "success", text: "Nome da jornada salvo." };
    case "jornada-excluida":
      return { tone: "success", text: "Jornada excluída." };
    case "jornada-excluida-ativada":
      return {
        tone: "success",
        text: journeyTitle
          ? `Jornada excluída. “${journeyTitle}” é agora a sua jornada ativa.`
          : "Jornada excluída. Outra jornada é agora a sua jornada ativa.",
      };
    case "jornada-excluida-sem-outras":
      return {
        tone: "success",
        text: "Jornada excluída. Você não tem mais jornadas.",
      };
    case "fase-criada":
      return { tone: "success", text: "Fase criada." };
    case "fase-renomeada":
      return { tone: "success", text: "Nome da fase salvo." };
    case "fase-excluida":
      return {
        tone: "success",
        text: "Fase excluída, com os módulos dela nesta jornada. O catálogo não mudou.",
      };
    case "modulo-adicionado":
      return { tone: "success", text: "Módulo adicionado à fase." };
    case "modulo-removido":
      return {
        tone: "success",
        text: "Módulo removido da jornada. Ele continua no catálogo.",
      };
    case "modulo-ja-na-jornada":
      return {
        tone: "error",
        text: "Esse módulo já está nesta jornada. Cada módulo aparece uma vez por jornada.",
      };
    case "modulo-nao-encontrado":
      return {
        tone: "error",
        text: "Não encontramos esse módulo no seu catálogo.",
      };
    case "curso-nao-encontrado":
      return {
        tone: "error",
        text: "Não encontramos esse curso no seu catálogo. Ele pode ter sido excluído.",
      };
    case "posicao-invalida":
      return {
        tone: "error",
        text: "Escolha uma posição válida: um número inteiro a partir de 0 (ou “fim”). Nada foi movido.",
      };
    case "titulo-invalido":
      return {
        tone: "error",
        text: `Escolha um nome com até ${MAX_TITLE_LENGTH} caracteres.`,
      };
    case "nao-encontrada":
      return {
        tone: "error",
        text: "Não encontramos isso nas suas jornadas. Pode ter sido excluído.",
      };
    default:
      return null;
  }
}

/** A query parameter's first value: Next.js gives an array when it repeats. */
export function firstParam(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
