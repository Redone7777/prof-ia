import { expect, test } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KeyRing } from "../../server/keyring.ts";

const HOUR = 3600_000;
const ring = (env: string[] = []) => new KeyRing(join(mkdtempSync(join(tmpdir(), "keys-")), "keys.json"), env);

test("ajout : la clé est gardée, la liste ne montre que sa fin", async () => {
  const r = ring();
  await r.load();
  const id = await r.add("AIzaSyAAAAAAAAAAAAAAAA1111");
  const list = r.list(0);
  expect(list).toEqual([{ id, hint: "…1111", source: "app", status: "ok" }]);
  expect(JSON.stringify(list)).not.toContain("AIzaSy");
});
test("ajout d'une clé déjà présente : pas de doublon ; clé vide ou trop courte refusée", async () => {
  const r = ring(["AIzaSyENVENVENVENVENV9999"]);
  await r.load();
  const a = await r.add("  AIzaSyAAAAAAAAAAAAAAAA1111 ");
  expect(await r.add("AIzaSyAAAAAAAAAAAAAAAA1111")).toBe(a);
  expect(await r.add("AIzaSyENVENVENVENVENV9999")).toBe("env-0");
  await expect(r.add("abc")).rejects.toThrow(/clé/);
  expect(r.list(0)).toHaveLength(2);
});
test("pick : la première clé utilisable, dans l'ordre (variables d'environnement d'abord)", async () => {
  const r = ring(["AIzaSyENVENVENVENVENV9999"]);
  await r.load();
  await r.add("AIzaSyAAAAAAAAAAAAAAAA1111");
  expect(r.pick(0)).toEqual({ id: "env-0", key: "AIzaSyENVENVENVENVENV9999" });
});
test("clé épuisée : écartée une heure, puis réessayée", async () => {
  const r = ring();
  await r.load();
  const a = await r.add("AIzaSyAAAAAAAAAAAAAAAA1111");
  const b = await r.add("AIzaSyBBBBBBBBBBBBBBBB2222");
  r.markFailed(a, "quota", 0);
  expect(r.pick(1000)?.id).toBe(b);
  expect(r.list(1000).find((k) => k.id === a)?.status).toBe("quota");
  expect(r.pick(HOUR + 1)?.id).toBe(a);
});
test("clé refusée : écartée jusqu'à ce qu'on la retire", async () => {
  const r = ring();
  await r.load();
  const a = await r.add("AIzaSyAAAAAAAAAAAAAAAA1111");
  r.markFailed(a, "key", 0);
  expect(r.pick(100 * HOUR)).toBeNull();
  expect(r.list(0)[0].status).toBe("key");
});
test("toutes les clés épuisées → null", async () => {
  const r = ring(["AIzaSyENVENVENVENVENV9999"]);
  await r.load();
  r.markFailed("env-0", "credits", 0);
  expect(r.pick(10)).toBeNull();
});
test("retrait : une clé de l'appli peut être retirée, pas celle de l'environnement", async () => {
  const r = ring(["AIzaSyENVENVENVENVENV9999"]);
  await r.load();
  const a = await r.add("AIzaSyAAAAAAAAAAAAAAAA1111");
  await r.remove(a);
  await expect(r.remove("env-0")).rejects.toThrow(/environnement/);
  expect(r.list(0).map((k) => k.id)).toEqual(["env-0"]);
});
test("les clés ajoutées dans l'appli survivent à un redémarrage", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "keys-")), "keys.json");
  const r1 = new KeyRing(file, []);
  await r1.load();
  const a = await r1.add("AIzaSyAAAAAAAAAAAAAAAA1111");
  const r2 = new KeyRing(file, []);
  await r2.load();
  expect(r2.pick(0)).toEqual({ id: a, key: "AIzaSyAAAAAAAAAAAAAAAA1111" });
});
