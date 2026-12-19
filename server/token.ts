import { buildLiveConfig, LIVE_MODEL } from "../shared/liveConfig.ts";

export interface TokenClient {
  authTokens: { create(p: { config: object }): Promise<{ name?: string }> };
}

const SESSION_LIFETIME_MS = 30 * 60 * 1000;
const START_WINDOW_MS = 60 * 1000;

export async function createToken(client: TokenClient, now: Date): Promise<{ token: string; model: string }> {
  const t = now.getTime();
  const result = await client.authTokens.create({
    config: {
      uses: 1,
      expireTime: new Date(t + SESSION_LIFETIME_MS).toISOString(),
      newSessionExpireTime: new Date(t + START_WINDOW_MS).toISOString(),
      liveConnectConstraints: { model: LIVE_MODEL, config: buildLiveConfig() },
    },
  });
  if (!result.name) throw new Error("Gemini n'a renvoyé aucun jeton");
  return { token: result.name, model: LIVE_MODEL };
}
