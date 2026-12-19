import { expect, test } from "vitest";
import { MicSwitch } from "../../src/audio/micSwitch.ts";

function deferred() {
  let resolve!: (v: { stopped: number; stop(): void }) => void;
  const capture = { stopped: 0, stop() { this.stopped++; } };
  const promise = new Promise<typeof capture>((r) => (resolve = r));
  return { promise, capture, release: () => resolve(capture) };
}

test("un double clic pendant le démarrage coupe le micro qui arrive", async () => {
  const d = deferred();
  const mic = new MicSwitch(() => d.promise);
  const first = mic.toggle();
  const second = mic.toggle();
  d.release();
  expect(await first).toBe(false);
  expect(await second).toBe(false);
  expect(d.capture.stopped).toBe(1);
  expect(mic.on).toBe(false);
});
test("allumer puis éteindre arrête la capture", async () => {
  const d = deferred();
  const mic = new MicSwitch(() => d.promise);
  const p = mic.toggle();
  d.release();
  expect(await p).toBe(true);
  expect(mic.on).toBe(true);
  expect(await mic.toggle()).toBe(false);
  expect(d.capture.stopped).toBe(1);
});
test("un échec de démarrage laisse le micro éteint et remonte l'erreur", async () => {
  const mic = new MicSwitch(() => Promise.reject(new Error("refusé")));
  await expect(mic.toggle()).rejects.toThrow("refusé");
  expect(mic.on).toBe(false);
});
test("stop pendant le démarrage coupe le micro qui arrive", async () => {
  const d = deferred();
  const mic = new MicSwitch(() => d.promise);
  const p = mic.toggle();
  mic.stop();
  d.release();
  expect(await p).toBe(false);
  expect(d.capture.stopped).toBe(1);
});
