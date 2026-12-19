import { expect, test } from "vitest";
import { frameOf } from "../../src/board/animate.ts";

const img = { id: "i", version: 1, type: "image", x: 10, y: 20, width: 150, height: 40, opacity: 100, crop: null, customData: { natural: [300, 80] } };

test("écriture d'une formule : révélée de gauche à droite par recadrage", () => {
  const f = frameOf(img, "write", 0.5);
  expect(f.x).toBe(10);
  expect(f.width).toBe(75);
  expect(f.height).toBe(40);
  expect(f.crop).toEqual({ x: 0, y: 0, width: 150, height: 80, naturalWidth: 300, naturalHeight: 80 });
});
test("écriture d'une formule terminée : image entière, sans recadrage", () => {
  const f = frameOf(img, "write", 1);
  expect(f.width).toBe(150);
  expect(f.crop).toBeNull();
});
test("écriture d'un texte : lettre par lettre", () => {
  const t = { id: "t", version: 1, type: "text", text: "abcd", originalText: "abcd", opacity: 100 };
  expect(frameOf(t, "write", 0.5).text).toBe("ab");
});
