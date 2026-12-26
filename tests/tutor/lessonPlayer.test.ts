import { expect, test } from "vitest";
import { LEAD_SEC, LessonPlayer, RESUME_AFTER_MS, SILENCE_LIMIT_MS } from "../../src/tutor/lessonPlayer.ts";

const beat = (say: string) => ({ say, draw: [{ tool: "write_text", args: { id: say } }] });
function setup() {
  const said: string[] = [], drawn: string[] = [];
  const clock = { now: 0, playing: false };
  const p = new LessonPlayer({ speak: (t) => said.push(t), draw: (d) => drawn.push(String(d[0]?.args.id)), now: () => clock.now, voicePlaying: () => clock.playing });
  /** La voix dit le temps en cours jusqu'au bout. */
  const spoken = () => { p.voice(); const more = p.turnComplete(); p.tick(); return more; };
  return { p, said, drawn, clock, spoken };
}

test("les temps s'enchaînent : dessin et phrase ensemble, le suivant quand la voix a fini", () => {
  const { p, said, drawn, clock, spoken } = setup();
  p.start(); p.add(beat("A")); p.add(beat("B")); p.finish();
  p.tick(); p.tick();
  expect([said, drawn]).toEqual([["A"], ["A"]]);
  clock.playing = true;
  p.voice(); expect(p.turnComplete()).toBe(true); p.tick();
  expect(said).toEqual(["A"]); // la voix joue encore
  clock.playing = false; p.tick();
  expect(said).toEqual(["A", "B"]);
  expect(spoken()).toBe(false); // dernier temps : la leçon est finie
  expect(p.active).toBe(false);
});
test("la leçon attend la fin de l'accusé de réception", () => {
  const { p, said } = setup();
  p.start(); p.voice(); p.add(beat("A")); p.tick();
  expect(said).toEqual([]);
  p.turnComplete(); p.tick();
  expect(said).toEqual(["A"]);
});
test("interruption par un bruit : le même temps est redit après un silence, sans être redessiné", () => {
  const { p, said, drawn, clock } = setup();
  p.start(); p.add(beat("A")); p.add(beat("B")); p.tick(); p.voice();
  p.interrupted(); p.turnComplete(); p.tick();
  expect(said).toEqual(["A"]);
  clock.now += RESUME_AFTER_MS; p.tick();
  expect([said, drawn]).toEqual([["A", "A"], ["A"]]);
});
test("l'élève parle : la leçon reste en pause tant qu'il parle, puis sa question la remplace", () => {
  const { p, said, clock } = setup();
  p.start(); p.add(beat("A")); p.add(beat("B")); p.tick(); p.voice(); p.interrupted(); p.turnComplete();
  clock.now += RESUME_AFTER_MS - 1; p.hold(); clock.now += RESUME_AFTER_MS - 1; p.tick();
  expect(said).toEqual(["A"]);
  expect(p.remaining()).toEqual(["A", "B"]);
  p.start(); p.add(beat("C")); p.tick();
  expect(said).toEqual(["A", "C"]);
});
test("« arrête » : plus rien n'est dit, même si des temps arrivent encore", () => {
  const { p, said, clock } = setup();
  p.start(); p.add(beat("A")); p.tick(); p.cancel(); p.add(beat("B"));
  clock.now += 60_000; p.tick();
  expect(said).toEqual(["A"]);
});
test("coupure de connexion : le temps en cours est redit sur la nouvelle session", () => {
  const { p, said } = setup();
  p.start(); p.add(beat("A")); p.tick(); p.rewind(); p.tick();
  expect(said).toEqual(["A", "A"]);
});
test("une voix restée muette ne bloque pas la leçon", () => {
  const { p, said, clock } = setup();
  p.start(); p.add(beat("A")); p.add(beat("B")); p.tick();
  clock.now += SILENCE_LIMIT_MS; p.tick();
  expect(said).toEqual(["A", "B"]);
});
test("arrêt : plus rien n'est dit, et la phrase coupée fait partie de ce qui reste à dire", () => {
  let playing = false;
  const said: string[] = [];
  const p = new LessonPlayer({ speak: (t) => said.push(t), draw: () => {}, now: () => 0, voicePlaying: () => playing });
  p.start();
  for (const say of ["un", "deux", "trois"]) p.add({ say, draw: [] });
  p.finish();
  p.tick();
  p.voice();
  p.turnComplete();
  p.tick();
  p.voice();
  playing = true;
  p.turnComplete(); // la voix a tout envoyé, mais « deux » s'entend encore
  p.stop();
  playing = false;
  for (let i = 0; i < 5; i++) p.tick();
  expect(said).toEqual(["un", "deux"]);
  expect(p.active).toBe(false);
  expect(p.remaining()).toEqual(["deux", "trois"]);
});
test("arrêt pendant que la voix parle encore : la leçon suivante attend la fin de son tour", () => {
  const said: string[] = [];
  const p = new LessonPlayer({ speak: (t) => said.push(t), draw: () => {}, now: () => 0, voicePlaying: () => false });
  p.start();
  p.add({ say: "un", draw: [] });
  p.tick();
  p.voice();
  p.stop();
  p.start();
  p.add({ say: "autre", draw: [] });
  p.tick();
  expect(said).toEqual(["un"]);
  p.turnComplete();
  p.tick();
  expect(said).toEqual(["un", "autre"]);
});

/** Voix dont on règle ce qui reste à entendre (en secondes). */
function buffered() {
  const said: string[] = [];
  const clock = { now: 0, left: 0 };
  const p = new LessonPlayer({ speak: (t) => said.push(t), draw: () => {}, now: () => clock.now, voicePlaying: () => clock.left > 0, bufferedSec: () => clock.left });
  return { p, said, clock };
}
test("fluidité : la phrase suivante est demandée pendant que la précédente se termine, pas après", () => {
  const { p, said, clock } = buffered();
  p.start(); p.add(beat("A")); p.add(beat("B")); p.add(beat("C")); p.finish();
  p.tick(); p.voice(); clock.left = 6; p.turnComplete();
  p.tick();
  expect(said).toEqual(["A"]); // encore 6 s de A : trop tôt
  clock.left = LEAD_SEC - 0.1; p.tick();
  expect(said).toEqual(["A", "B"]); // la fin de A s'entend encore : B se prépare déjà
  p.tick();
  expect(said).toEqual(["A", "B"]); // une seule phrase d'avance, et pas pendant que la voix la prépare
});
test("fluidité : coupé pendant que la phrase suivante se prépare, la phrase entendue est à redire", () => {
  const { p, clock } = buffered();
  p.start(); p.add(beat("A")); p.add(beat("B")); p.add(beat("C")); p.finish();
  p.tick(); p.voice(); clock.left = 2; p.turnComplete();
  p.tick(); // B demandée, A s'entend encore
  p.cut();
  expect(p.remaining()).toEqual(["A", "B", "C"]);
});
test("fluidité : interruption pendant la fin d'une phrase déjà envoyée en entier, elle est redite", () => {
  const { p, said, clock } = buffered();
  p.start(); p.add(beat("A")); p.add(beat("B")); p.finish();
  p.tick(); p.voice(); clock.left = 5; p.turnComplete();
  p.interrupted(); // la voix avait fini d'envoyer A, mais on l'entendait encore
  clock.left = 0; clock.now += RESUME_AFTER_MS; p.tick();
  expect(said).toEqual(["A", "A"]);
});
test("dessin abandonné par une interruption : il est refait quand sa phrase est redite, les autres non", () => {
  const drawn: string[] = [], said: string[] = [];
  const clock = { now: 0, left: 0 };
  const p = new LessonPlayer({ speak: (t) => said.push(t), draw: (d) => drawn.push(...d.map((c) => String(c.args.id))), now: () => clock.now, voicePlaying: () => clock.left > 0, bufferedSec: () => clock.left });
  const b = beat("B");
  p.start(); p.add(beat("A")); p.add(b); p.finish();
  p.tick(); p.voice(); clock.left = 2; p.turnComplete();
  p.tick(); // B demandée pendant la fin de A : son dessin attend dans la file
  expect(drawn).toEqual(["A", "B"]);
  p.interrupted(); // un bruit coupe le prof : la file est vidée…
  p.undrawn(b.draw); // …et le dessin de B n'a jamais été fait
  clock.left = 0; clock.now += RESUME_AFTER_MS; p.tick(); // A redite, déjà dessinée
  p.voice(); p.turnComplete(); p.tick(); // puis B, redessinée
  expect(said).toEqual(["A", "B", "A", "B"]);
  expect(drawn).toEqual(["A", "B", "B"]);
});
