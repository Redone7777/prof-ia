import { expect, test } from "vitest";
import { createToken } from "../../server/token.ts";

test("createToken verrouille le modèle et les durées", async () => {
  let sent: any;
  const client = { authTokens: { create: async (p: any) => { sent = p; return { name: "auth_tokens/abc" }; } } };
  const now = new Date("2026-12-19T10:00:00Z");
  const r = await createToken(client, now);
  expect(r).toEqual({ token: "auth_tokens/abc", model: "gemini-4-live" });
  expect(sent.config.uses).toBe(1);
  expect(sent.config.expireTime).toBe("2026-12-19T10:30:00.000Z");
  expect(sent.config.newSessionExpireTime).toBe("2026-12-19T10:01:00.000Z");
  expect(sent.config.liveConnectConstraints.model).toBe("gemini-4-live");
  expect(sent.config.liveConnectConstraints.config.responseModalities).toEqual(["AUDIO"]);
});

test("createToken échoue si aucun nom n'est renvoyé", async () => {
  const client = { authTokens: { create: async () => ({}) } };
  await expect(createToken(client, new Date())).rejects.toThrow();
});
