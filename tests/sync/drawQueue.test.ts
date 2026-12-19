import { expect, test } from "vitest";
import { DrawQueue } from "../../src/sync/drawQueue.ts";

function setup(offset?: number) {
  const clock = { t: 0, end: 0, playing: true, now() { return this.t; }, enqueuedEnd() { return this.end; }, isPlaying() { return this.playing; } };
  const done: string[] = [];
  const q = new DrawQueue<string>(clock, (x) => done.push(x), offset);
  return { clock, done, q };
}

test("attend la fin de l'audio déjà reçu", () => {
  const { clock, done, q } = setup();
  clock.end = 2;
  q.push("A");
  q.tick();
  expect(done).toEqual([]);
  clock.t = 2;
  q.tick();
  expect(done).toEqual(["A"]);
});

test("si rien ne joue, attend que la voix démarre", () => {
  const { clock, done, q } = setup();
  clock.playing = false;
  clock.t = 5;
  q.push("A");
  q.push("B");
  clock.t = 6;
  q.tick();
  expect(done).toEqual([]);
  clock.playing = true;
  clock.end = 9;
  q.tick();
  expect(done).toEqual(["A", "B"]);
});

test("si la voix ne vient pas, dessine quand même après le délai de garde", () => {
  const { clock, done, q } = setup();
  clock.playing = false;
  clock.t = 5;
  q.push("A");
  clock.t = 8.9;
  q.tick();
  expect(done).toEqual([]);
  clock.t = 9;
  q.tick();
  expect(done).toEqual(["A"]);
});

test("un dessin reçu pendant la voix passe après ceux qui attendaient la voix", () => {
  const { clock, done, q } = setup();
  clock.playing = false;
  clock.t = 5;
  q.push("A");
  clock.playing = true;
  clock.end = 8;
  q.push("B");
  q.tick();
  expect(done).toEqual(["A"]);
  clock.t = 8;
  q.tick();
  expect(done).toEqual(["A", "B"]);
});

test("préserve l'ordre même si enqueuedEnd recule", () => {
  const { clock, done, q } = setup();
  clock.end = 3;
  q.push("A");
  clock.end = 1;
  q.push("B");
  clock.t = 1.5;
  q.tick();
  expect(done).toEqual([]);
  clock.t = 3;
  q.tick();
  expect(done).toEqual(["A", "B"]);
});

test("clear abandonne tout et renvoie les éléments", () => {
  const { clock, done, q } = setup();
  clock.end = 2;
  q.push("A");
  q.push("B");
  expect(q.clear()).toEqual(["A", "B"]);
  clock.t = 10;
  q.tick();
  expect(done).toEqual([]);
  expect(q.pending).toBe(0);
});

test("après clear, l'ordre repart de zéro", () => {
  const { clock, done, q } = setup();
  clock.end = 50;
  q.push("A");
  q.clear();
  clock.t = 1;
  clock.end = 2;
  q.push("B");
  clock.t = 2;
  q.tick();
  expect(done).toEqual(["B"]);
});

test("offset décale l'horodatage", () => {
  const { clock, done, q } = setup(0.2);
  clock.end = 1;
  q.push("A");
  clock.t = 1.1;
  q.tick();
  expect(done).toEqual([]);
  clock.t = 1.2;
  q.tick();
  expect(done).toEqual(["A"]);
});
