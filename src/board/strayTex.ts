/**
 * Le modèle écrit parfois du TeX sans délimiteurs $…$ (« t_0 \rightarrow t_1 »).
 * Hors $…$, on le convertit en symboles Unicode, écrits à la main au tableau ;
 * une commande inconnue est isolée entre $…$ pour être rendue en formule.
 */

const SYMBOLS: Record<string, string> = {
  // flèches et logique
  rightarrow: "→", to: "→", leftarrow: "←", gets: "←", leftrightarrow: "↔", mapsto: "↦",
  Rightarrow: "⇒", implies: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", iff: "⇔",
  land: "∧", wedge: "∧", lor: "∨", vee: "∨", neg: "¬", lnot: "¬", forall: "∀", exists: "∃", nexists: "∄",
  top: "⊤", bot: "⊥", models: "⊨", vdash: "⊢", Box: "□", square: "□", Diamond: "◇", diamond: "◇", lozenge: "◊", Circle: "○", bigcirc: "○", circ: "∘",
  diamondsuit: "◇", blacksquare: "■", triangle: "△", bullet: "•", star: "⋆", ast: "∗",
  bigwedge: "⋀", bigvee: "⋁", oplus: "⊕", otimes: "⊗", rightsquigarrow: "⇝",
  longrightarrow: "⟶", longleftarrow: "⟵", Longrightarrow: "⟹", Longleftarrow: "⟸", longleftrightarrow: "⟷", Longleftrightarrow: "⟺",
  uparrow: "↑", downarrow: "↓", nearrow: "↗", searrow: "↘", langle: "⟨", rangle: "⟩", mid: "∣", parallel: "∥", perp: "⊥", angle: "∠",
  // ensembles et relations
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", supset: "⊃", supseteq: "⊇", cup: "∪", cap: "∩",
  emptyset: "∅", varnothing: "∅", setminus: "∖", times: "×", cdot: "·", div: "÷", pm: "±", mp: "∓",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "∼", propto: "∝",
  subsetneq: "⊊", simeq: "≃", cong: "≅", ll: "≪", gg: "≫", leqslant: "⩽", geqslant: "⩾", vdots: "⋮", ddots: "⋱", ell: "ℓ", hbar: "ℏ", aleph: "ℵ",
  infty: "∞", partial: "∂", nabla: "∇", dots: "…", ldots: "…", cdots: "⋯", prime: "′", degree: "°",
  // lettres grecques
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ",
  phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  // fonctions usuelles : écrites en lettres, comme au tableau (sans quoi toute l'étape passait en formule)
  log: "log", ln: "ln", exp: "exp", lg: "lg", sin: "sin", cos: "cos", tan: "tan", cot: "cot", arcsin: "arcsin", arccos: "arccos", arctan: "arctan",
  sinh: "sinh", cosh: "cosh", tanh: "tanh", lim: "lim", max: "max", min: "min", sup: "sup", inf: "inf", det: "det", dim: "dim", ker: "ker",
  gcd: "pgcd", deg: "deg", arg: "arg", mod: "mod", bmod: "mod",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
};

const BLACKBOARD: Record<string, string> = { N: "ℕ", Z: "ℤ", Q: "ℚ", R: "ℝ", C: "ℂ" };
const SUB: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎", i: "ᵢ", j: "ⱼ", k: "ₖ", n: "ₙ", m: "ₘ", t: "ₜ", x: "ₓ",
};
const SUP: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ", "*": "*",
};

function script(content: string, table: Record<string, string>): string | null {
  let out = "";
  for (const ch of content) {
    if (!(ch in table)) return null;
    out += table[ch];
  }
  return out;
}

/** Indices et exposants simples : _0, _{12}, ^2, ^{n+1}, _n (lettre isolée). */
function scripts(s: string): string {
  return s
    .replace(/([_^])\{([^{}]+)\}/g, (m, op: string, c: string) => script(c, op === "_" ? SUB : SUP) ?? m)
    .replace(/([_^])([0-9])/g, (m, op: string, c: string) => script(c, op === "_" ? SUB : SUP) ?? m)
    .replace(/([_^])([a-z*])(?![A-Za-z])/g, (m, op: string, c: string) => script(c, op === "_" ? SUB : SUP) ?? m);
}

/** Accolades littérales (\{ \}) : mises de côté pendant la conversion, pour ne pas les confondre avec un groupe TeX. */
const OPEN = "\u0001";
const CLOSE = "\u0002";
const hideBraces = (s: string) => s.replace(/\\\{/g, OPEN).replace(/\\\}/g, CLOSE);
const showBraces = (s: string) => s.replace(/\u0001/g, "{").replace(/\u0002/g, "}");

/** Argument d'une fraction ou d'une racine : un nombre, une lettre ou un symbole seul (\\pi) s'écrit tel quel, le reste entre parenthèses. */
const atom = (x: string) => (/^(\d+([.,]\d+)?|[A-Za-z]|\\[a-zA-Z]+)$/.test(x.trim()) ? x.trim() : `(${x.trim()})`);

/** Fractions et racines écrites à la main (« a/b », « √(x+1) »), en partant des plus imbriquées. */
function structures(s: string): string {
  let prev;
  do {
    prev = s;
    s = s
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_m, a: string, b: string) => `${atom(a)}/${atom(b)}`)
      .replace(/\\sqrt\{([^{}]*)\}/g, (_m, a: string) => `√${atom(a)}`);
  } while (s !== prev);
  return s
    .replace(/\\(?:left|right)(?![a-zA-Z])\.?\s*/g, "")
    .replace(/\\q?quad\b/g, " ")
    .replace(/\{,\}/g, ",");
}

/** Convertit les commandes connues ; renvoie aussi s'il reste des commandes inconnues. */
function symbols(s: string): string {
  return structures(s)
    .replace(/\\(?:text|mathrm|mathbf|mathit|mathcal|mathsf|mathtt|boldsymbol|textbf|textit|textsf|texttt|operatorname)\{([^{}]*)\}/g, "$1")
    .replace(/\\mathbb\{([A-Z])\}/g, (m, l: string) => BLACKBOARD[l] ?? m)
    .replace(/\\([{}%&#_ ])/g, "$1")
    .replace(/\\[,;:!]/g, " ")
    .replace(/\\([a-zA-Z]+)/g, (m, name: string) => SYMBOLS[name] ?? m);
}

const UNKNOWN = /(\\[a-zA-Z]+\S*)/;

function fixPlain(s: string): string {
  return symbols(s)
    .split(UNKNOWN)
    .map((part, i) => (i % 2 === 1 ? `$${part}$` : scripts(part)))
    .join("");
}

/** TeX hors $…$ → symboles manuscrits ; commandes inconnues → $…$. Les parties $…$ restent intactes. */
export function fixStrayTex(text: string): string {
  if (!/[\\_^]/.test(text)) return text;
  return text
    .split(/(\$[^$]+\$)/)
    .map((part) => (part.startsWith("$") && part.endsWith("$") && part.length > 1 ? part : fixPlain(part)))
    .join("");
}

/**
 * Pour les textes simples (titres, notes, mots-clés), qui ne rendent pas de formule :
 * même les parties $…$ sont converties en symboles quand c'est possible, sinon laissées telles quelles.
 */
export function toHandwritten(text: string): string {
  return text
    .split(/(\$[^$]+\$)/)
    .map((part) => {
      if (!(part.startsWith("$") && part.endsWith("$") && part.length > 1)) return showBraces(scripts(symbols(hideBraces(part))));
      const converted = scripts(symbols(hideBraces(part.slice(1, -1)))).replace(/\s{2,}/g, " ").trim();
      return /[\\^_{}]/.test(converted) ? part : showBraces(converted);
    })
    .join("");
}

/** Texte d'une étape : TeX nu réparé, puis maths simples écrites à la main ; il ne reste entre $…$ que les vraies formules. */
export function stepText(text: string): string {
  return toHandwritten(fixStrayTex(text));
}

/**
 * Symboles que la police du tableau (Excalifont, puis sa police de secours) dessine mal :
 * ∞ et ∫ deviennent « ° », ≠ un tiret, √ « Ã », ↔ un emoji. Remplacés à l'affichage par un sosie lisible.
 */
const LOOKALIKE: Record<string, string> = { "∞": "ꝏ", "≠": "≭", "√": "⎷", "∫": "ʃ", "↔": "⟷", "↕": "↕\uFE0E" };

export function boardGlyphs(text: string): string {
  return text.replace(/[∞≠√∫↔↕]/gu, (c) => LOOKALIKE[c]);
}
