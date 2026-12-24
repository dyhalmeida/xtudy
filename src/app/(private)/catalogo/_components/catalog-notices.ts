import type { INotice } from "../../jornadas/_components/notices";

/** The message for a Catalog action's code in the URL, or null if unknown. */
export function describeCatalogNotice(
  code: string | undefined,
): INotice | null {
  switch (code) {
    case "curso-arquivado":
      return {
        tone: "success",
        text: "Curso arquivado. Ele está na seção “Arquivados” do catálogo, com suas aulas concluídas e seu XP.",
      };
    case "curso-restaurado":
      return { tone: "success", text: "Curso restaurado ao catálogo." };
    case "curso-excluido":
      return {
        tone: "success",
        text: "Curso excluído, com os módulos dele nas jornadas.",
      };
    case "curso-com-conclusoes":
      return {
        tone: "error",
        text: "Este curso tem aulas concluídas e não pode ser excluído, para não perder seu XP. Arquive o curso para tirá-lo do catálogo.",
      };
    case "curso-nao-encontrado":
      return {
        tone: "error",
        text: "Esse curso não está mais no seu catálogo.",
      };
    default:
      return null;
  }
}
