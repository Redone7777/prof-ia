import { expect, test } from "vitest";
import { base64ToFloat32, downsample, floatToPcm16, pcm16ToBase64 } from "../../src/audio/pcm.ts";

test("downsample 48k → 16k divise la longueur par 3", () => {
  expect(downsample(new Float32Array(480), 48000, 16000).length).toBe(160);
});
test("downsample moyenne les échantillons", () => {
  expect(Array.from(downsample(new Float32Array([0, 0.3, 0.6, 0.3, 0.3, 0.3]), 48000, 16000))).toEqual([
    expect.closeTo(0.3, 5), expect.closeTo(0.3, 5),
  ]);
});
test("downsample à taux égal renvoie l'entrée", () => {
  const x = new Float32Array([0.1, 0.2]);
  expect(downsample(x, 16000, 16000)).toBe(x);
});
test("floatToPcm16 écrête et met à l'échelle", () => {
  expect(Array.from(floatToPcm16(new Float32Array([0, 1, -1, 2])))).toEqual([0, 32767, -32768, 32767]);
});
test("aller-retour base64", () => {
  const pcm = new Int16Array([0, 16384, -16384]);
  const back = base64ToFloat32(pcm16ToBase64(pcm));
  expect(back.length).toBe(3);
  expect(back[1]).toBeCloseTo(0.5, 3);
  expect(back[2]).toBeCloseTo(-0.5, 3);
});
