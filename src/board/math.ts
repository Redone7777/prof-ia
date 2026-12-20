import "./mathjax-env.ts";
import { mathjax } from "mathjax-full/js/mathjax.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { SVG } from "mathjax-full/js/output/svg.js";
import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import "mathjax-full/js/input/tex/base/BaseConfiguration.js";
import "mathjax-full/js/input/tex/ams/AmsConfiguration.js";
import "mathjax-full/js/input/tex/textmacros/TextMacrosConfiguration.js";

/** Taille d'un « ex » MathJax en pixels du tableau (formules lisibles à côté d'un texte de 28 px). */
const EX_PX = 12;

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const doc = mathjax.document("", {
  InputJax: new TeX({
    packages: ["base", "ams", "textmacros"],
    formatError: (_jax: unknown, err: Error) => {
      throw err;
    },
  }),
  OutputJax: new SVG({ fontCache: "none" }),
});

/**
 * Accents français absents de la police MathJax (rendus sinon avec une largeur approximative) :
 * dans les \text{}, « é » devient « {\'e} », composé par l'extension textmacros.
 * ç et œ n'ont pas d'équivalent dans textmacros et restent tels quels.
 */
const TEX_ACCENT: Record<string, string> = { "\u0301": "\\'", "\u0300": "\\`", "\u0302": "\\^", "\u0308": '\\"' };

function composeAccents(latex: string): string {
  return latex.replace(/\\text\{([^{}]*)\}/g, (_m, inner: string) => {
    const out = [...inner].map((ch) => {
      const [base, mark] = [...ch.normalize("NFD")];
      return mark && TEX_ACCENT[mark] && /[a-zA-Z]/.test(base) ? `{${TEX_ACCENT[mark]}${base}}` : ch;
    });
    return `\\text{${out.join("")}}`;
  });
}

/** Rend une formule TeX en SVG autonome, dimensionné en px. Lève si le TeX est invalide. */
export function texToSvg(latex: string): { svg: string; width: number; height: number } {
  const node = doc.convert(composeAccents(latex), { display: true });
  let svg = adaptor.innerHTML(node);
  const ex = (attr: string) => {
    const m = svg.match(new RegExp(`${attr}="([\\d.]+)ex"`));
    if (!m) throw new Error(`SVG MathJax sans ${attr}`);
    return Math.ceil(parseFloat(m[1]) * EX_PX);
  };
  const width = ex("width");
  const height = ex("height");
  svg = svg
    .replace(/width="[\d.]+ex"/, `width="${width}px"`)
    .replace(/height="[\d.]+ex"/, `height="${height}px"`)
    .replace(/style="[^"]*"/, "")
    .replace("<svg", '<svg color="#1e1e1e"');
  return { svg, width, height };
}
