import { expect, test } from "vitest";
import { classifyKeyFailure } from "../../shared/keys.ts";

test("classe les erreurs qui imposent de changer de clé", () => {
  expect(classifyKeyFailure("(code 1011): Your prepayment credits are depleted.")).toBe("credits");
  expect(classifyKeyFailure("You exceeded your current quota, please check your plan and billing details")).toBe("quota");
  expect(classifyKeyFailure("RESOURCE_EXHAUSTED")).toBe("quota");
  expect(classifyKeyFailure("API key not valid. Please pass a valid API key.")).toBe("key");
});
test("les autres erreurs ne font pas changer de clé", () => {
  expect(classifyKeyFailure("Session terminée")).toBeNull();
  expect(classifyKeyFailure("Micro indisponible")).toBeNull();
});
