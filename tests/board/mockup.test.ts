import { expect, test } from "vitest";
import { drawMockup } from "../../src/board/mockup.ts";
import type { BoardCommand } from "../../src/board/types.ts";

type Mockup = Extract<BoardCommand, { type: "draw_mockup" }>;
const measure = (s: string, size: number) => s.length * size * 0.5;
const draw = (widgets: Mockup["widgets"], title?: string) => drawMockup({ type: "draw_mockup", id: "m", widgets, ...(title ? { title } : {}) }, { measure }) as any[];
const texts = (els: any[]) => els.filter((e) => e.type === "text");
const textOf = (els: any[], t: string) => texts(els).find((e) => e.text === t);
const right = (e: any) => e.x + (e.width ?? 0);

test("maquette : une fenêtre titrée, les éléments empilés dans l'ordre, avec les mots du prof", () => {
  const els = draw([
    { kind: "input", label: "Email" },
    { kind: "input", label: "Mot de passe" },
    { kind: "checkbox", label: "Se souvenir de moi", on: true },
    { kind: "button", label: "Se connecter" },
  ], "Connexion");
  const words = texts(els).map((e) => e.text);
  expect(words).toEqual(["Connexion", "Email", "Mot de passe", "Se souvenir de moi", "Se connecter"]);
  const ys = words.map((w) => textOf(els, w).y);
  expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  // Tout tient dans le cadre de la fenêtre (le plus grand rectangle).
  const frame = els.filter((e) => e.type === "rectangle").sort((a, b) => b.width * b.height - a.width * a.height)[0];
  for (const e of els) {
    expect(e.x).toBeGreaterThanOrEqual(frame.x);
    expect(e.y).toBeGreaterThanOrEqual(frame.y);
    expect(e.y).toBeLessThanOrEqual(frame.y + frame.height);
    expect(right(e)).toBeLessThanOrEqual(right(frame) + 0.5);
  }
  for (const e of texts(els)) expect(e.fontSize).toBeGreaterThanOrEqual(14); // lisible au tableau
});

test("bouton : texte centré, et le bouton s'élargit pour un long texte", () => {
  const short = draw([{ kind: "button", label: "OK" }]);
  const long = draw([{ kind: "button", label: "Envoyer ma candidature maintenant" }]);
  const button = (els: any[]) => els.filter((e) => e.type === "rectangle").sort((a, b) => a.width - b.width)[0];
  const t = textOf(long, "Envoyer ma candidature maintenant");
  const b = button(long);
  expect(b.width).toBeGreaterThan(button(short).width);
  expect(t.x).toBeGreaterThan(b.x);
  expect(t.x + measure(t.text, t.fontSize)).toBeLessThan(right(b));
  expect(Math.abs(t.x + measure(t.text, t.fontSize) / 2 - (b.x + b.width / 2))).toBeLessThan(2);
});

test("menu déroulant avec un long choix : il s'élargit et sa flèche reste au bord droit", () => {
  const els = draw([{ kind: "dropdown", label: "Choisis ton pays de naissance" }]);
  const t = textOf(els, "Choisis ton pays de naissance");
  const boxes = els.filter((e) => e.type === "rectangle" && e.y <= t.y && e.y + e.height >= t.y + 10).sort((a, b) => b.width - a.width);
  const [, field, arrowBox] = boxes; // le premier est le cadre de la fenêtre
  expect(t.x + measure(t.text, t.fontSize)).toBeLessThan(arrowBox.x);
  expect(Math.abs(right(arrowBox) - right(field))).toBeLessThan(4);
});

test("chaque sorte d'élément se dessine, sans texte d'exemple en anglais", () => {
  const kinds = ["text", "input", "textarea", "button", "checkbox", "radio", "toggle", "dropdown", "search", "slider", "image", "video"] as const;
  const els = draw(kinds.map((kind) => ({ kind, label: `Mon ${kind}` })));
  const words = texts(els).map((e) => e.text);
  for (const kind of kinds) expect(words).toContain(`Mon ${kind}`);
  expect(words.filter((w) => /Placeholder|Button|Select|Search|Checkbox|Option/.test(w))).toEqual([]);
});
