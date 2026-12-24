import type { INotice } from "@/app/(private)/jornadas/_components/notices";

/** The message for a code a Reward action left in the URL of the Store. */
export function describeStoreNotice(code: string | undefined): INotice | null {
  switch (code) {
    case "recompensa-criada":
      return { tone: "success", text: "Recompensa criada." };
    case "recompensa-salva":
      return { tone: "success", text: "Recompensa salva." };
    case "recompensa-excluida":
      return {
        tone: "success",
        text: "Recompensa excluída. As compras que você já fez continuam no histórico.",
      };
    case "recompensa-nao-encontrada":
      return {
        tone: "error",
        text: "Não encontramos essa recompensa na sua loja. Ela pode ter sido excluída.",
      };
    default:
      return null;
  }
}
