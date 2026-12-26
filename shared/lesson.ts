/** Dessin demandé par le cerveau : un outil du tableau et ses arguments, pas encore validés. */
export interface DrawCall {
  tool: string;
  args: Record<string, unknown>;
}

/** Un temps de la leçon : une ou deux phrases à dire et ce qui s'écrit pendant ce temps. */
export interface Beat {
  say: string;
  draw: DrawCall[];
}

/** Question envoyée au serveur : le texte (tableau, question…), la conversation à part, et l'image éventuelle (JPEG base64). */
export interface LessonRequest {
  prompt: string;
  /** Conversation jusqu'ici : inutile pour une session Claude qui l'a déjà vue. */
  history?: string;
  /** Séance en cours : chaque séance garde sa propre session Claude. */
  seance?: string;
  image?: string;
  /** Vrai problème (exercice, calcul, code, incompréhension) : le cerveau réfléchit plus longtemps avant de répondre. */
  deep?: boolean;
  /** Image du tableau autour de ce que l'élève a dessiné lui-même (JPEG base64). */
  board?: string;
}

/** Mots d'un vrai problème : là, mieux vaut un prof qui réfléchit quelques secondes de plus qu'un prof qui se trompe. */
const HARD = /(exercice|exo\b|d[ée]montr|prouv|preuve|th[ée]or[èe]me|calcul|r[ée]sou|[ée]quation|int[ée]gr|d[ée]riv|limite|matrice|probabilit|statisti|algorithm|complexit|r[ée]curren|r[ée]cursi|code|programme|fonction|bug|erreur|optimis|compar|diff[ée]rence|pourquoi|comment [çc]a marche|pas compris|comprends pas|r[ée]explique|autrement|[ée]tape par [ée]tape|exemple)/i;

/** Faut-il laisser le cerveau réfléchir longtemps ? Oui pour une photo d'exercice, une longue question ou un vrai problème. */
export function needsDeepThinking(question: string, hasImage: boolean): boolean {
  if (hasImage) return true;
  return question.trim().split(/\s+/).length > 20 || HARD.test(question);
}

const LOST_ESCAPE: Record<string, string> = { "\f": "\\f", "\b": "\\b", "\t": "\\t", "\r": "\\r" };

/** « \frac » mal échappé dans du JSON devient un saut de page + « rac » : on remet la commande TeX. */
function repairTex(value: unknown): unknown {
  if (typeof value === "string") return value.replace(/[\f\x08\t\r](?=[a-zA-Z])/g, (c) => LOST_ESCAPE[c]);
  if (Array.isArray(value)) return value.map(repairTex);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, repairTex(v)]));
  return value;
}

function parseObject(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    try {
      // Barre oblique inversée isolée (« \alpha ») : on la double.
      return JSON.parse(raw.replace(/\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})|\\/g, (m) => (m === "\\" ? "\\\\" : m)));
    } catch {
      return null;
    }
  }
}

function toBeat(raw: string): Beat | null {
  const o = parseObject(raw) as Record<string, unknown> | null;
  if (!o || typeof o.say !== "string" || o.say.trim() === "") return null;
  const list: unknown[] = Array.isArray(o.draw) ? o.draw : o.draw ? [o.draw] : [];
  const draw = list.flatMap((item): DrawCall[] => {
    const d = item as { tool?: unknown; args?: unknown } | null;
    if (!d || typeof d !== "object" || typeof d.tool !== "string") return [];
    const args = (d.args && typeof d.args === "object" ? d.args : {}) as Record<string, unknown>;
    return [{ tool: d.tool, args: d.tool === "write_code" ? args : (repairTex(args) as Record<string, unknown>) }];
  });
  return { say: o.say.trim(), draw };
}

/** Découpe la réponse JSON du cerveau pendant qu'elle arrive : chaque temps sort dès qu'il est complet. */
export class BeatScanner {
  private buffer = "";
  private depth = 0;
  private inString = false;
  private escaped = false;

  push(chunk: string): Beat[] {
    const beats: Beat[] = [];
    for (const ch of chunk) {
      if (this.depth === 0 && ch !== "{") continue;
      this.buffer += ch;
      if (this.escaped) this.escaped = false;
      else if (this.inString) {
        if (ch === "\\") this.escaped = true;
        else if (ch === '"') this.inString = false;
      } else if (ch === '"') this.inString = true;
      else if (ch === "{") this.depth++;
      else if (ch === "}" && --this.depth === 0) {
        const beat = toBeat(this.buffer);
        if (beat) beats.push(beat);
        this.buffer = "";
      }
    }
    return beats;
  }
}
