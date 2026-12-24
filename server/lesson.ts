import { classifyKeyFailure } from "../shared/keys.ts";
import type { LessonRequest } from "../shared/lesson.ts";
import { BRAIN_PROMPT } from "../shared/prompt.ts";

/**
 * Modèles qui préparent la leçon, du préféré au dernier secours. En gratuit, les premiers ont
 * environ 20 requêtes par jour chacun et Flash Lite 500. gemini-4-hydrogen est en pause : muet
 * plus de 30 s avec une clé gratuite (essai du 20/12/2026).
 */
export const BRAIN_MODELS = ["gemini-helium", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"] as const;
/**
 * Sans signe de vie (réflexion ou premier mot) pendant ce délai, on passe au modèle suivant. Mesuré le 24/12/2026
 * avec gemini-helium : premier signe de réflexion à 1,7 s (question simple) et 4,8 s (exercice difficile).
 */
export const FIRST_TEXT_MS = 8_000;

const MINUTE = 60_000;

export interface BrainClient {
  models: { generateContentStream(params: { model: string; contents: object[]; config: object }): Promise<AsyncIterable<BrainChunk>> };
}

/** Morceau de réponse : du texte, ou un bout de réflexion du modèle (non envoyé à l'élève). */
export interface BrainChunk {
  text?: string;
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}

export interface LessonOptions {
  /** Modèles, clés ou couples à éviter, et jusqu'à quand : à garder d'une question à l'autre. */
  resting?: Map<string, number>;
  now?: () => number;
  signal?: AbortSignal;
  firstTextMs?: number;
}

class Silent extends Error {}
const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Réponse du cerveau (JSON) au fil de l'eau. Clé épuisée, modèle saturé ou muet : on passe à la clé
 * suivante, puis au modèle suivant, tant que rien n'a été envoyé.
 */
export async function* streamLesson(
  makeClient: (apiKey: string) => BrainClient,
  keys: string[],
  req: LessonRequest,
  { resting = new Map(), now = Date.now, signal, firstTextMs = FIRST_TEXT_MS }: LessonOptions = {},
): AsyncGenerator<string, void> {
  if (keys.length === 0) throw new Error("Aucune clé Gemini utilisable : ajoute-en une avec le bouton Clés API.");
  const rests = (what: string) => (resting.get(what) ?? 0) > now();
  let last: unknown = new Error("429 : tous les modèles sont au repos, réessaie dans une minute");
  for (const model of BRAIN_MODELS) {
    for (const key of keys) {
      if (rests(model) || rests(key) || rests(`${model} ${key}`)) continue;
      const attempt = new AbortController();
      const stop = () => attempt.abort();
      signal?.addEventListener("abort", stop);
      let timer: ReturnType<typeof setTimeout> | undefined;
      let sent = false;
      try {
        let mute: (err: Error) => void = () => {};
        const silence = new Promise<never>((_, reject) => { mute = reject; });
        silence.catch(() => {}); // si tout va bien, personne ne l'attend plus
        // Chaque bout de réflexion prouve que le modèle travaille : le délai repart de zéro.
        const arm = () => {
          clearTimeout(timer);
          timer = setTimeout(() => mute(new Silent(`${model} ne répond pas (503)`)), firstTextMs);
        };
        arm();
        const t0 = Date.now();
        let firstThought = 0;
        const parts = open(makeClient(key), model, req, attempt.signal);
        for (;;) {
          const part = await (sent ? parts.next() : Promise.race([parts.next(), silence]));
          if (part.done) break;
          if (part.value.thought) {
            firstThought ||= Date.now() - t0;
            if (!sent) arm();
            continue;
          }
          if (!sent) console.info(`[leçon] ${model} (réflexion ${req.deep ? "poussée" : "rapide"}) : ${firstThought ? `réfléchit à ${(firstThought / 1000).toFixed(1)} s, ` : "aucun signe de réflexion, "}premier mot à ${((Date.now() - t0) / 1000).toFixed(1)} s`);
          sent = true;
          clearTimeout(timer);
          yield part.value.text;
        }
        if (sent) return;
        last = new Error(`${model} n'a rien répondu`);
      } catch (err) {
        if (sent || signal?.aborted) throw err;
        last = err;
        const failure = classifyKeyFailure(message(err));
        if (err instanceof Silent) resting.set(model, now() + 10 * MINUTE);
        else if (failure === "credits" || failure === "key") resting.set(key, now() + 60 * MINUTE);
        else resting.set(`${model} ${key}`, now() + (/per.?day/i.test(message(err)) ? 60 : 1) * MINUTE);
        console.warn(`[leçon] ${model} indisponible : ${message(err).slice(0, 200)}`);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
        attempt.abort(); // coupe une réponse abandonnée en route
      }
    }
  }
  throw last;
}

/** Textes non vides renvoyés par un modèle, et ses signes de réflexion. */
async function* open(client: BrainClient, model: string, req: LessonRequest, abortSignal: AbortSignal): AsyncGenerator<{ text: string; thought: boolean }, void> {
  const stream = await client.models.generateContentStream({
    model,
    contents: [{ role: "user", parts: [...[req.image, req.board].filter(Boolean).map((data) => ({ inlineData: { data, mimeType: "image/jpeg" } })), { text: req.prompt }] }],
    config: {
      systemInstruction: BRAIN_PROMPT,
      responseMimeType: "application/json",
      thinkingConfig: { thinkingLevel: req.deep ? "HIGH" : "LOW", includeThoughts: true },
      abortSignal,
    },
  });
  for await (const chunk of stream) {
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (!parts) {
      if (chunk.text) yield { text: chunk.text, thought: false };
      continue;
    }
    for (const p of parts) {
      if (p.thought) yield { text: "", thought: true };
      else if (p.text) yield { text: p.text, thought: false };
    }
  }
}
