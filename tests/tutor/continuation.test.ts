import { expect, test } from "vitest";
import { endsWithQuestion, shouldContinue, MAX_AUTO_CONTINUE } from "../../src/tutor/continuation.ts";

test("une fin de tour par une question à l'élève = le prof attend sa réponse", () => {
  expect(endsWithQuestion("Tu veux qu'on fasse un exemple ?")).toBe(true);
  expect(endsWithQuestion("C'est clair pour toi ?  ")).toBe(true);
  expect(endsWithQuestion("On essaie « toujours » ? »")).toBe(true);
  expect(endsWithQuestion("Le premier opérateur, c'est le prochain état.")).toBe(false);
  expect(endsWithQuestion("Pour modéliser ça, on dit que la demande entraîne la réponse. Est-ce que")).toBe(false);
});
test("relance quand le prof s'arrête en plein milieu, pas quand il pose sa question", () => {
  expect(shouldContinue("Le premier opérateur, c'est le prochain état.", 0)).toBe(true);
  expect(shouldContinue("Tu suis ?", 0)).toBe(false);
  expect(shouldContinue("   ", 0)).toBe(false);
});
test("relances limitées par question", () => {
  expect(shouldContinue("Et ensuite.", MAX_AUTO_CONTINUE - 1)).toBe(true);
  expect(shouldContinue("Et ensuite.", MAX_AUTO_CONTINUE)).toBe(false);
});
