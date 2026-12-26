import { expect, test } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error : script JavaScript sans types, lancé tel quel par lancer.bat et lancer.sh
import { needsInstall, nodeProblem } from "../../scripts/lancer.mjs";

test("Node trop ancien : un message simple qui dit quoi installer", () => {
  expect(nodeProblem("v26.1.0")).toBeNull();
  expect(nodeProblem("v27.0.0")).toBeNull();
  expect(nodeProblem("v20.11.1")).toMatch(/Node\.js 26/);
  expect(nodeProblem("v20.11.1")).toMatch(/nodejs\.org/);
});

test("les dépendances s'installent la première fois, puis seulement si elles ont changé", () => {
  const dir = mkdtempSync(join(tmpdir(), "lancer-"));
  writeFileSync(join(dir, "package-lock.json"), "{}");
  expect(needsInstall(dir)).toBe(true);
  mkdirSync(join(dir, "node_modules"));
  writeFileSync(join(dir, "node_modules", ".package-lock.json"), "{}");
  const old = new Date(Date.now() - 60_000);
  utimesSync(join(dir, "package-lock.json"), old, old);
  expect(needsInstall(dir)).toBe(false);
  // Mise à jour du projet (git pull) avec de nouvelles dépendances.
  const now = new Date();
  utimesSync(join(dir, "package-lock.json"), now, now);
  utimesSync(join(dir, "node_modules", ".package-lock.json"), old, old);
  expect(needsInstall(dir)).toBe(true);
});
