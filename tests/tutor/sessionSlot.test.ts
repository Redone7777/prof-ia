import { expect, test } from "vitest";
import { SessionSlot } from "../../src/tutor/sessionSlot.ts";

const fake = () => ({ closed: 0, close() { this.closed++; } });

test("les événements d'une ancienne session sont ignorés après une reconnexion", () => {
  const slot = new SessionSlot<ReturnType<typeof fake>>();
  const g1 = slot.begin();
  const s1 = fake();
  slot.attach(g1, s1);
  const g2 = slot.begin();
  expect(slot.isCurrent(g1)).toBe(false);
  expect(slot.isCurrent(g2)).toBe(true);
  expect(s1.closed).toBe(1);
});
test("drop ferme la session courante et invalide ses événements", () => {
  const slot = new SessionSlot<ReturnType<typeof fake>>();
  const g = slot.begin();
  const s = fake();
  slot.attach(g, s);
  slot.drop();
  expect(s.closed).toBe(1);
  expect(slot.current).toBeNull();
  expect(slot.isCurrent(g)).toBe(false);
});
test("une session ouverte trop tard (génération périmée) est fermée aussitôt", () => {
  const slot = new SessionSlot<ReturnType<typeof fake>>();
  const g1 = slot.begin();
  slot.begin();
  const late = fake();
  expect(slot.attach(g1, late)).toBe(false);
  expect(late.closed).toBe(1);
});
