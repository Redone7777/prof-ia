import { expect, test } from "vitest";
import { BeatScanner, needsDeepThinking } from "../../shared/lesson.ts";

const scan = (...chunks: string[]) => { const s = new BeatScanner(); return chunks.flatMap((c) => s.push(c)); };

test("chaque temps sort dès qu'il est complet, même coupé n'importe où", () => {
  const s = new BeatScanner();
  expect(s.push('[{"say":"Un {index}, c\'est \\"rapide\\"","dr')).toEqual([]);
  expect(s.push('aw":[{"tool":"write_text","args":{"id":"t","text":"a } b","style":"title"}}]},')).toEqual([
    { say: "Un {index}, c'est \"rapide\"", draw: [{ tool: "write_text", args: { id: "t", text: "a } b", style: "title" } }] },
  ]);
  expect(s.push('{"say":"Fin ?"}]')).toEqual([{ say: "Fin ?", draw: [] }]);
});
test("un bloc ```json autour et un seul dessin sans tableau sont tolérés", () => {
  expect(scan('```json\n[{"say":"A","draw":{"tool":"new_section"}}]\n```')).toEqual([{ say: "A", draw: [{ tool: "new_section", args: {} }] }]);
});
test("le TeX mal échappé par le modèle est réparé, les retours à la ligne du code sont gardés", () => {
  expect(scan('[{"say":"A","draw":[{"tool":"write_formula","args":{"latex":"\\frac{a}{b} \\times \\alpha"}}]}]')[0].draw[0].args.latex).toBe("\\frac{a}{b} \\times \\alpha");
  expect(scan('[{"say":"A","draw":[{"tool":"write_code","args":{"code":"a\\n\\tb"}}]}]')[0].draw[0].args.code).toBe("a\n\tb");
});
test("un temps illisible ou vide est ignoré sans bloquer la suite", () => {
  expect(scan('[{"say": oups},{"rien":1},{"say":"B"}]')).toEqual([{ say: "B", draw: [] }]);
});

test("réflexion poussée pour un vrai problème, réponse rapide pour le reste", () => {
  for (const q of ["Résous x² − 5x + 6 = 0", "Démontre que la somme de deux nombres pairs est paire", "Pourquoi mon code boucle à l'infini ?", "j'ai pas compris", "Calcule la complexité de ce tri", "Explique-moi le théorème de Bayes avec un exemple", "Quelle est la différence entre un processus et un thread et quand utiliser l'un ou l'autre dans un serveur web ?"]) expect(needsDeepThinking(q, false), q).toBe(true);
  for (const q of ["Salut", "merci !", "oui", "Continue", "C'est quoi un index ?", "D'accord"]) expect(needsDeepThinking(q, false), q).toBe(false);
  expect(needsDeepThinking("", true)).toBe(true); // photo d'un exercice
});
