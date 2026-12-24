import { expect, test } from "vitest";
import { seanceTitle, newSeanceId } from "../../src/seances/seance.ts";

test("titre : la première question de l'élève, raccourcie", () => {
  expect(seanceTitle([{ role: "prof", text: "Bonjour" }, { role: "user", text: "  Explique-moi LTL  " }])).toBe("Explique-moi LTL");
  expect(seanceTitle([{ role: "user", text: "a".repeat(80) }])).toBe("a".repeat(59) + "…");
});
test("titre par défaut si l'élève n'a encore rien demandé", () => {
  expect(seanceTitle([])).toBe("Nouvelle séance");
});
test("identifiants de séance uniques et sûrs pour un nom de fichier", () => {
  const a = newSeanceId(), b = newSeanceId();
  expect(a).not.toBe(b);
  expect(a).toMatch(/^[a-z0-9-]+$/);
});
import { saveDecision } from "../../src/seances/seance.ts";
const item = { id: "s1", kind: "write_step" as const, summary: "étape 1 : a", box: { x: 0, y: 0, width: 1, height: 1 } };
test("enregistrement auto : séance vide → rien", () => {
  expect(saveDecision([], [], 0, null)).toBeNull();
});
test("enregistrement auto : pas pendant que le prof écrit encore", () => {
  expect(saveDecision([{ role: "user", text: "q" }], [item], 2, null)).toBeNull();
});
test("enregistrement auto : seulement si quelque chose a changé depuis le dernier enregistrement", () => {
  const sig = saveDecision([{ role: "user", text: "q" }], [item], 0, null);
  expect(sig).toBeTypeOf("string");
  expect(saveDecision([{ role: "user", text: "q" }], [item], 0, sig)).toBeNull();
  expect(saveDecision([{ role: "user", text: "q" }, { role: "prof", text: "r" }], [item], 0, sig)).toBeTypeOf("string");
});
test("titre : sans question écrite (photo, ou rien), on prend le premier titre du tableau", () => {
  const title = { id: "title", kind: "write_text" as const, summary: "titre : Exercice 1 : x² = 4", box: { x: 0, y: 0, width: 1, height: 1 } };
  expect(seanceTitle([], [title])).toBe("Exercice 1 : x² = 4");
  expect(seanceTitle([{ role: "user", text: "(photo de l'énoncé envoyée)" }], [title])).toBe("Exercice 1 : x² = 4");
  expect(seanceTitle([{ role: "user", text: "Explique LTL" }], [title])).toBe("Explique LTL");
});
test("titre : une photo envoyée sans texte ne donne pas un titre vide", () => {
  expect(seanceTitle([{ role: "user", text: "", image: "data:image/jpeg;base64,AAA" }, { role: "user", text: "Et l'exercice 3 ?" }])).toBe("Et l'exercice 3 ?");
});
test("enregistrement auto : un dessin de l'élève compte, même sans question", () => {
  const rect = { id: "r1", version: 1 };
  const sig = saveDecision([], [], 0, null, [rect]);
  expect(sig).toBeTypeOf("string");
  expect(saveDecision([], [], 0, sig, [rect])).toBeNull();
  expect(saveDecision([], [], 0, sig, [{ ...rect, version: 2 }])).toBeTypeOf("string"); // déplacé ou modifié
  expect(saveDecision([], [], 0, sig, [rect, { id: "r2", version: 1 }])).toBeTypeOf("string");
});
