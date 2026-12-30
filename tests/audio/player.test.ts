import { beforeEach, expect, test } from "vitest";

/** Faux AudioContext : garde la trace des sources jouées et de ce à quoi elles sont branchées. */
class FakeContext {
  static last: FakeContext;
  currentTime = 0;
  destination = { name: "sortie" };
  sources: any[] = [];
  constructor() { FakeContext.last = this; }
  createAnalyser() { return { fftSize: 0, connect() {}, getFloatTimeDomainData(a: Float32Array) { a.fill(0); } }; }
  createBuffer(_channels: number, length: number, rate: number) {
    const data = new Float32Array(length);
    return { duration: length / rate, getChannelData: () => data, copyToChannel: (s: Float32Array) => data.set(s) };
  }
  createBufferSource() {
    const s: any = { loop: false, started: false, stopped: false, target: null, connect(t: unknown) { s.target = t; }, start() { s.started = true; }, stop() { s.stopped = true; } };
    this.sources.push(s);
    return s;
  }
  resume() { return Promise.resolve(); }
}

beforeEach(() => { (globalThis as any).AudioContext = FakeContext; });

const keepAlive = (ctx: FakeContext) => ctx.sources.find((s) => s.loop);

test("le lecteur garde la sortie audio éveillée par un souffle inaudible (sinon le Bluetooth coupe le début des phrases)", async () => {
  const { AudioPlayer } = await import("../../src/audio/player.ts");
  const player = new AudioPlayer();
  await player.resume();
  const ctx = FakeContext.last;
  const hiss = keepAlive(ctx);
  expect(hiss?.started).toBe(true);
  expect(hiss.target).toBe(ctx.destination);
  const samples: Float32Array = hiss.buffer.getChannelData(0);
  const peak = Math.max(...samples.map(Math.abs));
  expect(peak).toBeGreaterThan(0);
  expect(peak).toBeLessThan(0.001);
});

test("le souffle ne compte pas comme de la voix et survit quand on coupe le prof", async () => {
  const { AudioPlayer } = await import("../../src/audio/player.ts");
  const player = new AudioPlayer();
  await player.resume();
  expect(player.isPlaying()).toBe(false);
  player.flush();
  expect(keepAlive(FakeContext.last).stopped).toBe(false);
});
