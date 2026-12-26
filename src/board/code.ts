/**
 * Coloration du code au tableau, sans dépendance : assez pour lire un bout de code d'un coup d'œil
 * (mots-clés, appels, types, textes, nombres, commentaires), pas un analyseur complet.
 */

export type CodeKind = "keyword" | "call" | "type" | "string" | "number" | "comment" | "plain";
export interface CodeToken { text: string; kind: CodeKind }

/** Couleurs de la palette Excalidraw, lisibles sur le fond gris clair du bloc de code. */
export const CODE_COLORS: Record<CodeKind, string> = {
  keyword: "#9c36b5",
  call: "#1971c2",
  type: "#0c8599",
  string: "#2f9e44",
  number: "#e8590c",
  comment: "#868e96",
  plain: "#1e1e1e",
};

const words = (s: string) => new Set(s.split(/\s+/).filter(Boolean));

const C_LIKE = words(`abstract assert boolean break byte case catch char class const continue default do double else enum extends
  final finally float for goto if implements import instanceof int interface long native new package private protected public
  return short static super switch synchronized this throw throws transient try void volatile while true false null var let
  function async await yield typeof delete in of export from as type namespace struct union unsigned signed sizeof typedef
  auto register extern inline fn mut impl pub use mod match loop where func go defer chan map range select fun val when object
  override open nil self Self bool string undefined constructor readonly declare module require include define using virtual
  template typename operator friend delete`);
const PYTHON = words(`and as assert async await break class continue def del elif else except False finally for from global if import
  in is lambda None nonlocal not or pass raise return True try while with yield self print len range`);
const SQL = words(`select from where insert into values update set delete create table index primary key foreign references join
  left right inner outer full cross on group by order having limit offset as and or not null is in like between distinct count
  sum avg min max union all exists case when then else end drop alter add constraint unique default view begin commit rollback
  transaction asc desc int integer varchar text char date boolean serial with returning grant revoke`);
const SHELL = words(`if then else elif fi for while do done case esac function return in export local echo cd sudo exit read
  source alias unset shift`);

interface Lang { keywords: Set<string>; line: string[]; block: boolean; caseless: boolean; types: boolean }

function langOf(language: string): Lang {
  const l = language.toLowerCase().trim();
  if (/^(py|python\d*)$/.test(l)) return { keywords: PYTHON, line: ["#"], block: false, caseless: false, types: true };
  if (/sql/.test(l)) return { keywords: SQL, line: ["--"], block: true, caseless: true, types: false };
  if (/^(bash|sh|shell|zsh|console|terminal|powershell|ps1?)$/.test(l)) return { keywords: SHELL, line: ["#"], block: false, caseless: false, types: false };
  if (/^(ocaml|ml|haskell|hs|lua)$/.test(l)) return { keywords: C_LIKE, line: ["--"], block: false, caseless: false, types: true };
  const known = /^(java|c|cpp|c\+\+|cs|c#|csharp|js|javascript|ts|typescript|jsx|tsx|go|rust|rs|kotlin|kt|swift|php|scala|dart)$/.test(l);
  return { keywords: C_LIKE, line: known ? ["//"] : ["//", "#"], block: true, caseless: false, types: true };
}

/** Découpe le code en morceaux colorés, ligne par ligne ; les tabulations deviennent quatre espaces. */
export function highlightCode(code: string, language: string): CodeToken[][] {
  const lang = langOf(language);
  const src = code.replace(/\t/g, "    ");
  const tokens: CodeToken[] = [];
  const push = (text: string, kind: CodeKind) => {
    const last = tokens.at(-1);
    if (last && last.kind === kind) last.text += text;
    else tokens.push({ text, kind });
  };
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    const lineComment = lang.line.find((m) => rest.startsWith(m));
    if (lineComment) {
      const end = src.indexOf("\n", i);
      const stop = end < 0 ? src.length : end;
      push(src.slice(i, stop), "comment");
      i = stop;
      continue;
    }
    if (lang.block && rest.startsWith("/*")) {
      const end = src.indexOf("*/", i + 2);
      const stop = end < 0 ? src.length : end + 2;
      push(src.slice(i, stop), "comment");
      i = stop;
      continue;
    }
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      let j = i + 1;
      while (j < src.length && src[j] !== ch && !(src[j] === "\n" && ch !== "`")) j += src[j] === "\\" ? 2 : 1;
      push(src.slice(i, Math.min(j + 1, src.length)), "string");
      i = Math.min(j + 1, src.length);
      continue;
    }
    const num = /^(0x[\da-f]+|\d[\d_]*(\.\d+)?(e[+-]?\d+)?[fdl]?)\b/i.exec(rest);
    if (num && !/[\w$]/.test(src[i - 1] ?? "")) {
      push(num[0], "number");
      i += num[0].length;
      continue;
    }
    const id = /^@?[A-Za-z_$][\w$]*/.exec(rest);
    if (id) {
      const w = id[0];
      const after = src.slice(i + w.length);
      const isKeyword = w.startsWith("@") || lang.keywords.has(lang.caseless ? w.toLowerCase() : w);
      const kind: CodeKind = isKeyword ? "keyword" : /^\s*\(/.test(after) ? "call" : lang.types && /^[A-Z][a-z]/.test(w) ? "type" : "plain";
      push(w, kind);
      i += w.length;
      continue;
    }
    push(ch, "plain");
    i++;
  }
  // Une ligne par ligne de code : un morceau qui contient des retours à la ligne est coupé.
  const lines: CodeToken[][] = [[]];
  for (const t of tokens) {
    t.text.split("\n").forEach((part, k) => {
      if (k > 0) lines.push([]);
      if (part) lines.at(-1)!.push({ text: part, kind: t.kind });
    });
  }
  return lines;
}

/** Coupe une ligne colorée trop longue : à un espace si possible, la suite décalée sous l'indentation. */
export function wrapCodeLine(line: CodeToken[], maxCols: number): CodeToken[][] {
  const chars = line.flatMap((t) => [...t.text].map((c) => ({ c, kind: t.kind })));
  if (chars.length <= maxCols || maxCols < 8) return [line];
  const indent = chars.findIndex((x) => x.c !== " ");
  // Toujours moins d'une demi-ligne de décalage : chaque coupure fait avancer.
  const cont = Math.min(Math.max(indent, 0) + 4, Math.floor(maxCols / 2) - 1);
  const out: { c: string; kind: CodeKind }[][] = [];
  let rest = chars;
  let room = maxCols;
  while (rest.length > room) {
    let cut = room;
    for (let k = room; k > Math.floor(room / 2); k--) if (rest[k - 1].c === " ") { cut = k; break; }
    out.push(rest.slice(0, cut));
    rest = [...Array.from({ length: cont }, () => ({ c: " ", kind: "plain" as CodeKind })), ...rest.slice(cut)];
    room = maxCols;
  }
  out.push(rest);
  return out.map((cs) => {
    const tokens: CodeToken[] = [];
    for (const x of cs) {
      const last = tokens.at(-1);
      if (last && last.kind === x.kind) last.text += x.c;
      else tokens.push({ text: x.c, kind: x.kind });
    }
    return tokens;
  });
}
