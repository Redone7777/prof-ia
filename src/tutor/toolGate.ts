import { texToSvg } from "../board/math.ts";
import { splitTex } from "../board/render.ts";
import type { BoardCommand } from "../board/types.ts";

function texError(latex: string): string | null {
  try {
    texToSvg(latex);
    return null;
  } catch (err) {
    return `TeX invalide (${err instanceof Error ? err.message : String(err)}) : ${latex}`;
  }
}

/**
 * Vérifie une commande dès réception de l'appel d'outil, pour renvoyer l'erreur au modèle
 * dans sa réponse. `known` = ids déjà au tableau ou déjà programmés.
 */
export function checkCommand(cmd: BoardCommand, known: Set<string>): string | null {
  switch (cmd.type) {
    case "highlight":
      return known.has(cmd.targetId)
        ? null
        : `élément inconnu : ${cmd.targetId}. Éléments disponibles : ${[...known].join(", ") || "aucun"}`;
    case "write_formula":
      return texError(cmd.latex);
    case "write_step": {
      const tex = splitTex(cmd.text);
      return tex ? texError(tex) : null;
    }
    default:
      return null;
  }
}
