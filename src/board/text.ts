/** Découpe un texte en lignes qui tiennent dans maxWidth (mesurée par `measure`). Les espaces multiples sont gardés. */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line: string | null = null;
    for (const word of paragraph.split(" ")) {
      const candidate: string = line === null ? word : `${line} ${word}`;
      if (measure(candidate) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line !== null && line.trim()) lines.push(line);
      line = null;
      if (word === "") continue;
      let rest = word;
      while (measure(rest) > maxWidth && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && measure(rest.slice(0, cut)) > maxWidth) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line ?? "");
  }
  return lines;
}

/** Mots avant lesquels une phrase se coupe bien. */
const LINKS = /^(ou|et|donc|car|mais|puis|avec|si|sinon|→|⇒|⟺)$/;

/**
 * Découpe une phrase du tableau aux endroits logiques : après une ponctuation ou avant « ou », « donc »…,
 * jamais devant un signe seul (« ? », « » ») et, si possible, jamais dans une parenthèse ou des guillemets.
 */
export function wrapNicely(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  return text.split("\n").flatMap((p) => (measure(p) <= maxWidth ? [p] : wrapPhrase(p, maxWidth, measure)));
}

function wrapPhrase(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const words = [...text.matchAll(/[^ ]+/g)].map((m) => ({ word: m[0], start: m.index, end: m.index + m[0].length }));
  if (words.some((w) => measure(w.word) > maxWidth)) return wrapText(text, maxWidth, measure);
  // Coût d'une coupure juste avant chaque mot.
  let depth = 0;
  let quoted = false;
  const cut = words.map(({ word }, i) => {
    const before = words[i - 1]?.word ?? "";
    let cost = /[,;:.!?]$/.test(before) || LINKS.test(word) ? 0 : 0.5;
    if (depth > 0 || quoted) cost += 3;
    if (/^[»?!:;,.)\]}]+$/.test(word) || before === "«") cost += 100;
    for (const c of word) {
      if ("([{«".includes(c)) depth++;
      else if (")]}»".includes(c)) depth = Math.max(0, depth - 1);
      else if (c === '"') quoted = !quoted;
    }
    return cost;
  });
  // Meilleur découpage des mots i… : peu de lignes d'abord, puis de bonnes coupures et des lignes équilibrées.
  const best: { cost: number; next: number }[] = Array(words.length + 1);
  best[words.length] = { cost: 0, next: -1 };
  for (let i = words.length - 1; i >= 0; i--) {
    best[i] = { cost: Infinity, next: i + 1 };
    for (let j = i + 1; j <= words.length; j++) {
      const width = measure(text.slice(words[i].start, words[j - 1].end));
      if (width > maxWidth) break;
      const cost = 5 + (1 - width / maxWidth) ** 2 + (j < words.length ? cut[j] : 0) + best[j].cost;
      if (cost < best[i].cost) best[i] = { cost, next: j };
    }
  }
  const lines: string[] = [];
  for (let i = 0; i < words.length; i = best[i].next) lines.push(text.slice(words[i].start, words[best[i].next - 1].end));
  return lines;
}
