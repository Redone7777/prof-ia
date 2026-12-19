import { expect, test } from "vitest";
import { wrapText } from "../../src/board/text.ts";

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
