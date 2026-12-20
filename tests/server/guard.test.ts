import { expect, test } from "vitest";
import { isLocalRequest } from "../../server/guard.ts";

test("requêtes de l'appli locale (directes ou via le proxy Vite) acceptées", () => {
  expect(isLocalRequest("127.0.0.1:8787", undefined)).toBe(true);
  expect(isLocalRequest("localhost:5173", "http://localhost:5173")).toBe(true);
});
test("une page d'un autre site ne peut pas modifier les clés", () => {
  expect(isLocalRequest("127.0.0.1:8787", "https://site-malveillant.example")).toBe(false);
  expect(isLocalRequest("evil.example:8787", undefined)).toBe(false);
  expect(isLocalRequest(undefined, undefined)).toBe(false);
});
