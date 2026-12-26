import { stepText, toHandwritten } from "../board/strayTex.ts";
import { texToSvg } from "../board/math.ts";
import { splitTex } from "../board/render.ts";
import type { BoardCommand } from "../board/types.ts";

/**
 * Longueurs maximales au tableau. Plus larges que ce que demande le prompt du cerveau :
 * un dessin refusé est perdu, alors qu'un texte un peu long passe simplement à la ligne.
 */
export const LIMITS = { step: 160, note: 160, title: 90, keyword: 80, codeLines: 24, diagramLabel: 60, judgment: 90, rule: 12, mockup: 40 } as const;

function texError(latex: string): string | null {
  try {
    texToSvg(latex);
    return null;
  } catch (err) {
    return `TeX invalide (${err instanceof Error ? err.message : String(err)}) : ${latex}`;
  }
}

/**
 * Du code ou des mots dans une formule : le mode maths colle les mots et met en indice ce qui suit un « _ »
 * (« CREATE INDEX idx_user » devient « CREATEINDEXidxᵤser »).
 */
function codeInMathError(latex: string): string | null {
  const bare = latex
    .replace(/\\(?:begin|end)\{[^{}]*\}(?:\{[^{}]*\})?/g, "&")
    .replace(/\\(?:text|math|operatorname)[a-z]*\{[^{}]*\}/g, "&")
    .replace(/\\[a-zA-Z]+/g, "&");
  return /[A-Za-z]{3,} +[A-Za-z]{3,}|[A-Za-z]{2,}_[A-Za-z]{2,}/.test(bare)
    ? `ce n'est pas une formule de maths, les mots s'afficheraient collés : ${latex}. Écris du code, du SQL ou une commande avec write_code ; des mots dans une formule se mettent dans \\text{…}.`
    : null;
}

function tooLong(what: string, text: string, max: number): string | null {
  const n = [...text].length;
  return n > max
    ? `${what} trop long (${n} caractères, max ${max}) : écris l'essentiel en quelques mots, le détail se dit à l'oral.`
    : null;
}

/** Un texte simple (titre, note, mot-clé) ne rend pas de formule : tout doit pouvoir s'écrire à la main. */
function plainTextError(what: string, text: string, max: number): string | null {
  const shown = toHandwritten(text);
  const formula = shown.match(/\$[^$]+\$/);
  if (formula) {
    return `${what} : la formule ${formula[0]} ne peut pas s'afficher ici. Mets-la dans write_formula ou write_step, ou écris-la en symboles simples.`;
  }
  const command = shown.match(/\\[a-zA-Z]+/);
  if (command) {
    return `${what} : commande TeX inconnue ${command[0]}, elle s'afficherait telle quelle. Écris-la en symboles simples ou utilise write_formula.`;
  }
  return tooLong(what, shown, max);
}

/** Étiquette de schéma : du texte écrit à la main, court, sans formule. */
function diagramLabelError(where: string, label: string): string | null {
  const shown = stepText(label);
  const raw = shown.match(/\$[^$]+\$|\\[a-zA-Z]+/);
  if (raw) return `schéma, ${where} : TeX impossible dans un schéma (${raw[0]}). Écris-le en symboles Unicode simples (□, ◇, →, ≤, x², x₁…).`;
  const n = [...shown].length;
  return n > LIMITS.diagramLabel
    ? `schéma, ${where} : étiquette trop longue (${n} caractères, max ${LIMITS.diagramLabel}). Quelques mots suffisent, le reste se dit à l'oral.`
    : null;
}

const STYLE_NAME = { title: "titre", keyword: "mot-clé", note: "note" } as const;

/**
 * Vérificateur du rendu, dès réception de l'appel d'outil : renvoie une erreur
 * précise (journalisée) au lieu d'afficher un tableau cassé. `known` = ids déjà au tableau ou programmés.
 */
export function checkCommand(cmd: BoardCommand, known: Set<string>): string | null {
  switch (cmd.type) {
    case "highlight":
      if (!known.has(cmd.targetId)) {
        return `élément inconnu : ${cmd.targetId}. Éléments disponibles : ${[...known].join(", ") || "aucun"}`;
      }
      return cmd.note ? plainTextError("note", cmd.note, LIMITS.note) : null;
    case "write_formula":
      return codeInMathError(cmd.latex) ?? texError(cmd.latex);
    case "write_step": {
      const text = stepText(cmd.text);
      const tex = splitTex(text);
      const code = (text.match(/\$[^$]+\$/g) ?? []).map((m) => codeInMathError(m.slice(1, -1))).find(Boolean);
      return code ?? (tex ? texError(tex) : null) ?? tooLong("étape", text.replace(/\$[^$]+\$/g, "xxxx"), LIMITS.step);
    }
    case "write_text":
      return plainTextError(STYLE_NAME[cmd.style], cmd.text, LIMITS[cmd.style]);
    case "write_code": {
      const lines = cmd.code.split("\n").length;
      return lines > LIMITS.codeLines
        ? `code trop long (${lines} lignes, max ${LIMITS.codeLines}) : montre seulement le passage utile.`
        : null;
    }
    case "write_derivation": {
      for (const n of cmd.nodes) {
        const e = texError(n.judgment);
        if (e) return `arbre, jugement « ${n.id} » : ${e}`;
        const long = tooLong(`arbre, jugement « ${n.id} »`, n.judgment, LIMITS.judgment);
        if (long) return long;
        if (n.rule && ([...n.rule].length > LIMITS.rule || /[$\\]/.test(n.rule))) {
          return `arbre, jugement « ${n.id} » : nom de règle « ${n.rule} » trop long ou en TeX ; un nom court (Var, App, Fun…) suffit.`;
        }
      }
      return null;
    }
    case "draw_tree": {
      for (const n of cmd.nodes) {
        const err = diagramLabelError(`nœud « ${n.id} »`, n.label);
        if (err) return err.replace(/^schéma/, "arbre");
      }
      return null;
    }
    case "draw_sequence": {
      for (const a of cmd.actors) {
        const err = diagramLabelError(`acteur « ${a.id} »`, a.label);
        if (err) return err;
      }
      for (const m of cmd.messages) {
        const err = diagramLabelError(`message ${m.from} → ${m.to}`, m.label);
        if (err) return err;
      }
      return null;
    }
    case "draw_mockup": {
      const texts = [...(cmd.title ? [["titre de la maquette", cmd.title]] : []), ...cmd.widgets.flatMap((w, i) => (w.label ? [[`élément ${i + 1} (${w.kind})`, w.label]] : []))];
      for (const [where, label] of texts) {
        if (/\$[^$]+\$|\\[a-zA-Z]+/.test(label)) return `maquette, ${where} : TeX impossible dans une maquette (${label}). Écris le texte tel qu'il s'affiche à l'écran.`;
        const long = tooLong(`maquette, ${where}`, label, LIMITS.mockup);
        if (long) return long;
      }
      return null;
    }
    case "draw_diagram": {
      for (const n of cmd.nodes) {
        const err = diagramLabelError(`nœud « ${n.id} »`, n.label);
        if (err) return err;
      }
      for (const e of cmd.edges) {
        const err = e.label ? diagramLabelError(`flèche ${e.from} → ${e.to}`, e.label) : null;
        if (err) return err;
      }
      return null;
    }
    default:
      return null;
  }
}
