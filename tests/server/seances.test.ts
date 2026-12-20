import { expect, test } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seanceStore } from "../../server/seances.ts";

const make = (id: string, updatedAt: number, title = id) => ({ id, title, createdAt: 1, updatedAt, messages: [{ role: "user" as const, text: "q" }], board: { elements: [1, 2] } });
const store = () => seanceStore(mkdtempSync(join(tmpdir(), "seances-")));

test("une séance enregistrée se relit à l'identique", async () => {
  const s = store();
  await s.save(make("a1", 10));
  expect(await s.get("a1")).toEqual(make("a1", 10));
});
test("la liste est triée de la plus récente à la plus ancienne, sans le contenu", async () => {
  const s = store();
  await s.save(make("old", 10, "Vieille"));
  await s.save(make("new", 20, "Récente"));
  expect(await s.list()).toEqual([{ id: "new", title: "Récente", updatedAt: 20 }, { id: "old", title: "Vieille", updatedAt: 10 }]);
});
test("dossier encore inexistant → liste vide ; séance inconnue → null", async () => {
  const s = seanceStore(join(mkdtempSync(join(tmpdir(), "seances-")), "pas-encore"));
  expect(await s.list()).toEqual([]);
  expect(await s.get("zzz")).toBeNull();
});
test("un id dangereux (chemin) est refusé", async () => {
  const s = store();
  await expect(s.save(make("../evil", 1))).rejects.toThrow(/id/);
  await expect(s.get("../../package")).rejects.toThrow(/id/);
});
