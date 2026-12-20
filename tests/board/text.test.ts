import { expect, test } from "vitest";
import { wrapNicely, wrapText } from "../../src/board/text.ts";

const measure = (s: string) => s.length * 10;

test("wrapText coupe aux espaces sous la largeur max", () => {
  expect(wrapText("aa bb cc dd", 50, measure)).toEqual(["aa bb", "cc dd"]);
});
test("wrapText coupe un mot plus long que la largeur", () => {
  expect(wrapText("abcdefghij", 40, measure)).toEqual(["abcd", "efgh", "ij"]);
});
test("wrapText conserve les retours à la ligne explicites", () => {
  expect(wrapText("a\nb", 100, measure)).toEqual(["a", "b"]);
});
test("wrapText garde les espaces multiples", () => {
  expect(wrapText("a  b", 100, measure)).toEqual(["a  b"]);
});
test("wrapNicely coupe avant « ou », jamais dans une parenthèse ou des guillemets (vu en vrai)", () => {
  expect(wrapNicely('Ambiguïté : let x = "hello" in (x^x)  ou  (let x = "hello" in x)^x ?', 480, measure)).toEqual(['Ambiguïté : let x = "hello" in (x^x)', 'ou  (let x = "hello" in x)^x ?']);
});
test("wrapNicely ne laisse jamais un signe seul en début de ligne", () => {
  expect(wrapNicely("⊨ veut juste dire « respecte la règle »", 380, measure).at(-1)).not.toMatch(/^[»?!:;]/);
  expect(wrapNicely("Est-ce que tu as bien compris ?", 300, measure).at(-1)).not.toBe("?");
});
test("wrapNicely : une ligne qui tient n'est pas touchée, un mot géant est coupé", () => {
  expect(wrapNicely("a  b\nc", 100, measure)).toEqual(["a  b", "c"]);
  expect(wrapNicely("abcdefghij", 40, measure)).toEqual(["abcd", "efgh", "ij"]);
});
