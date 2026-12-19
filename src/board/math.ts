import "./mathjax-env.ts";
import { mathjax } from "mathjax-full/js/mathjax.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { SVG } from "mathjax-full/js/output/svg.js";
import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import "mathjax-full/js/input/tex/base/BaseConfiguration.js";
import "mathjax-full/js/input/tex/ams/AmsConfiguration.js";

/** Taille d'un « ex » MathJax en pixels du tableau (formules lisibles à côté d'un texte de 28 px). */
const EX_PX = 12;

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const doc = mathjax.document("", {
  InputJax: new TeX({
    packages: ["base", "ams"],
    formatError: (_jax: unknown, err: Error) => {
      throw err;
    },
  }),
  OutputJax: new SVG({ fontCache: "none" }),
});

/** Rend une formule TeX en SVG autonome, dimensionné en px. Lève si le TeX est invalide. */
export function texToSvg(latex: string): { svg: string; width: number; height: number } {
  const node = doc.convert(latex, { display: true });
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
