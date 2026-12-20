import { Behavior, Type, type FunctionDeclaration, type Schema } from "@google/genai";
import { DIAGRAM_SHAPES, MARK_KINDS, PEN_COLORS, type BoardCommand, type DerivNode, type DiagramEdge, type DiagramNode, type TreeNode } from "../src/board/types.ts";

const str = (description: string): Schema => ({ type: Type.STRING, description });
const COLOR: Schema = {
  type: Type.STRING,
  enum: [...PEN_COLORS],
  description: "Couleur du stylo (noir par défaut) : blue pour les titres et définitions, red pour un piège ou une erreur, green pour un résultat juste, orange ou purple pour varier. Deux ou trois couleurs par tableau suffisent.",
};
const ID = str("Identifiant stable de l'élément, par ex. step-1, formula-2, graph-1. Réutiliser un id remplace l'élément.");

function tool(name: string, description: string, properties: Record<string, Schema>, required: string[]): FunctionDeclaration {
  return {
    name,
    description,
    behavior: Behavior.NON_BLOCKING,
    parameters: { type: Type.OBJECT, properties, required },
  };
}

export const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  tool("write_step", "Écrit une étape de résolution numérotée et courte au tableau (pas une phrase du discours).", {
    id: ID,
    number: { type: Type.INTEGER, description: "Numéro de l'étape." },
    text: str("Contenu court de l'étape. Les maths peuvent être en TeX entre $…$."),
    color: COLOR,
  }, ["id", "number", "text"]),
  tool("write_formula", "Écrit une formule mathématique mise en valeur. Uniquement des maths : pour du code ou du SQL, write_code.", {
    id: ID,
    latex: str("Formule en LaTeX, sans délimiteurs $."),
    color: COLOR,
  }, ["id", "latex"]),
  tool("write_text", "Écrit un mot-clé encadré, une courte note ou un titre.", {
    id: ID,
    text: str("Texte très court."),
    style: { type: Type.STRING, enum: ["keyword", "note", "title"], description: "keyword = encadré, note = annotation, title = titre." },
    color: COLOR,
  }, ["id", "text", "style"]),
  tool("write_code", "Écrit un court bloc de code, une requête SQL ou une commande.", {
    id: ID,
    code: str("Le code, avec ses retours à la ligne."),
    language: str("Langage, par ex. python ou sql."),
  }, ["id", "code", "language"]),
  tool("draw_diagram", "Dessine un schéma : des nœuds (formes avec une étiquette) reliés par des flèches. Pour un arbre, un graphe, un automate, un réseau de Petri, un enchaînement d'étapes, une hiérarchie…", {
    id: ID,
    direction: { type: Type.STRING, enum: ["LR", "TD"], description: "LR = de gauche à droite (par défaut), TD = de haut en bas (arbres, hiérarchies)." },
    nodes: {
      type: Type.ARRAY,
      description: "Les nœuds du schéma (20 au plus).",
      items: {
        type: Type.OBJECT,
        properties: {
          id: str("Identifiant court du nœud, unique dans le schéma, par ex. p1, t1, q0."),
          label: str("Texte du nœud, quelques mots, symboles Unicode autorisés (●, □, ◇, →, x²…), pas de TeX."),
          shape: { type: Type.STRING, enum: [...DIAGRAM_SHAPES], description: "box = rectangle (par défaut), round = rectangle arrondi, circle = cercle, double_circle = double cercle (état final), diamond = losange (décision)." },
        },
        required: ["id", "label"],
      },
    },
    edges: {
      type: Type.ARRAY,
      description: "Les flèches entre nœuds.",
      items: {
        type: Type.OBJECT,
        properties: {
          from: str("Id du nœud de départ."),
          to: str("Id du nœud d'arrivée."),
          label: str("Étiquette courte facultative de la flèche."),
        },
        required: ["from", "to"],
      },
    },
    color: COLOR,
  }, ["id", "nodes"]),
  tool("write_derivation", "Écrit un arbre de dérivation (typage, déduction naturelle, sémantique) ou une règle d'inférence : prémisses au-dessus d'une barre, conclusion dessous, nom de la règle à droite.", {
    id: ID,
    nodes: {
      type: Type.ARRAY,
      description: "Les jugements de l'arbre (15 au plus). La conclusion finale est celui qui n'est la prémisse d'aucun autre.",
      items: {
        type: Type.OBJECT,
        properties: {
          id: str("Identifiant court du jugement, unique dans l'arbre, par ex. root, p1, p2."),
          judgment: str("Le jugement en TeX, sans $, par ex. '\\Gamma \\vdash f\\,(g\\,1) : \\tau_3'."),
          rule: str("Nom court de la règle appliquée (Var, App, Fun, Add, Num…). Sans règle et sans prémisse : simple hypothèse, sans barre."),
          premises: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Ids des jugements prémisses, de gauche à droite. Vide ou absent : feuille (axiome si une règle est donnée)." },
        },
        required: ["id", "judgment"],
      },
    },
    color: COLOR,
  }, ["id", "nodes"]),
  tool("draw_tree", "Dessine un arbre syntaxique (AST, arbre d'analyse, arbre d'expression) : la racine en haut, ses enfants dessous, reliés par des traits.", {
    id: ID,
    nodes: {
      type: Type.ARRAY,
      description: "Les nœuds de l'arbre (30 au plus). La racine est celui qui n'est l'enfant d'aucun autre.",
      items: {
        type: Type.OBJECT,
        properties: {
          id: str("Identifiant court du nœud, unique dans l'arbre, par ex. n1, let, x1."),
          label: str("Texte du nœud : un mot, un symbole ou un littéral (let, x, +, \"hello\", App…). Symboles Unicode autorisés, pas de TeX."),
          children: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Ids des enfants, de gauche à droite. Vide ou absent : feuille." },
        },
        required: ["id", "label"],
      },
    },
    color: COLOR,
  }, ["id", "nodes"]),
  tool("highlight", "Met en valeur un élément déjà au tableau : l'entoure, le souligne, le pointe d'une flèche ou le surligne au fluo, avec une note courte facultative.", {
    target_id: str("Id de l'élément visé."),
    kind: { type: Type.STRING, enum: [...MARK_KINDS], description: "circle = entourer (par défaut), underline = souligner, arrow = pointer, marker = surligner au fluo (posé derrière l'élément)." },
    color: { type: Type.STRING, enum: [...PEN_COLORS], description: "Couleur du marquage : orange par défaut pour entourer, souligner ou pointer ; jaune par défaut pour surligner (aussi green, blue, red, purple…)." },
    note: str("Courte annotation facultative."),
  }, ["target_id"]),
  tool("new_section", "Nouvel exercice ou nouvelle partie : rien n'est effacé, la suite s'écrit dans une nouvelle colonne. Les éléments précédents restent au tableau, renommés p1:<id>, p2:<id>…", {}, []),
];

type Parsed = { ok: true; command: BoardCommand } | { ok: false; error: string };

class Invalid extends Error {}

function field(args: Record<string, unknown>, key: string, kind: "string" | "integer", optional = false): any {
  const v = args[key];
  if (v === undefined || v === null) {
    if (optional) return undefined;
    throw new Invalid(`champ « ${key} » manquant`);
  }
  if (kind === "integer" ? !Number.isInteger(v) : typeof v !== "string" || v.trim() === "")
    throw new Invalid(`champ « ${key} » invalide : ${kind === "integer" ? "entier" : "texte non vide"} attendu`);
  return v;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], key: string, fallback?: T): T {
  if (value === undefined && fallback) return fallback;
  if (!allowed.includes(value as T)) throw new Invalid(`champ « ${key} » invalide : ${allowed.join(", ")} attendu`);
  return value as T;
}

const MAX_NODES = 20;
const MAX_EDGES = 40;

function parseDiagram(a: Record<string, unknown>): BoardCommand {
  const id = field(a, "id", "string");
  const rawNodes = Array.isArray(a.nodes) ? a.nodes : [];
  if (rawNodes.length === 0) throw new Invalid("schéma vide : donne au moins un nœud dans « nodes »");
  if (rawNodes.length > MAX_NODES) throw new Invalid(`schéma trop chargé : ${MAX_NODES} nœuds au plus, découpe-le en plusieurs schémas`);
  const nodes: DiagramNode[] = [];
  const seen = new Set<string>();
  for (const raw of rawNodes) {
    const n = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const nid = field(n, "id", "string");
    if (seen.has(nid)) throw new Invalid(`schéma : id de nœud « ${nid} » en double`);
    seen.add(nid);
    nodes.push({ id: nid, label: field(n, "label", "string"), shape: oneOf(n.shape, DIAGRAM_SHAPES, "shape", "box") });
  }
  const rawEdges = Array.isArray(a.edges) ? a.edges : [];
  if (rawEdges.length > MAX_EDGES) throw new Invalid(`schéma trop chargé : ${MAX_EDGES} flèches au plus`);
  const edges: DiagramEdge[] = rawEdges.map((raw) => {
    const e = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const from = field(e, "from", "string");
    const to = field(e, "to", "string");
    for (const end of [from, to]) {
      if (!seen.has(end)) throw new Invalid(`schéma : flèche vers un nœud inconnu « ${end} » (nœuds : ${[...seen].join(", ")})`);
    }
    const label = field(e, "label", "string", true);
    return label ? { from, to, label } : { from, to };
  });
  return { type: "draw_diagram", id, direction: oneOf(a.direction, ["LR", "TD"] as const, "direction", "LR"), nodes, edges };
}

const MAX_JUDGMENTS = 15;
const MAX_TREE_NODES = 30;

const DERIV_WORDS = { node: "jugement", kid: "prémisse", unknown: "prémisse inconnue", root: "une seule conclusion finale (jugement qui n'est la prémisse d'aucun autre)" };
const TREE_WORDS = { node: "nœud", kid: "enfant", unknown: "enfant inconnu", root: "une seule racine (nœud qui n'est l'enfant d'aucun autre)" };

/** Vérifie qu'une liste de nœuds forme un seul arbre : enfants connus, utilisés une fois, une racine, pas de cycle. */
function checkTreeShape(list: { id: string; kids: string[] }[], w: typeof DERIV_WORDS): void {
  const ids = new Set(list.map((n) => n.id));
  const used = new Map<string, number>();
  for (const n of list) for (const k of n.kids) {
    if (!ids.has(k)) throw new Invalid(`arbre : ${w.unknown} « ${k} » dans « ${n.id} » (${w.node}s : ${[...ids].join(", ")})`);
    used.set(k, (used.get(k) ?? 0) + 1);
  }
  if ([...used.values()].some((c) => c > 1)) throw new Invalid(`arbre : un ${w.node} est utilisé plusieurs fois comme ${w.kid} ; donne-lui un id différent à chaque endroit`);
  const roots = list.filter((n) => !used.has(n.id));
  if (roots.length !== 1) throw new Invalid(`arbre : il faut ${w.root}, il y en a ${roots.length}${roots.length ? " : " + roots.map((n) => n.id).join(", ") : " (cycle)"}`);
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const k of list.find((n) => n.id === id)!.kids) visit(k);
  };
  visit(roots[0].id);
  if (seen.size !== list.length) throw new Invalid(`arbre : cycle entre des ${w.node}s, chacun doit descendre de la racine`);
}

function parseTree(a: Record<string, unknown>): BoardCommand {
  const id = field(a, "id", "string");
  const raw = Array.isArray(a.nodes) ? a.nodes : [];
  if (raw.length === 0) throw new Invalid("arbre vide : donne au moins un nœud dans « nodes »");
  if (raw.length > MAX_TREE_NODES) throw new Invalid(`arbre trop grand : ${MAX_TREE_NODES} nœuds au plus, découpe-le en sous-arbres`);
  const nodes: TreeNode[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const n = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    const nid = field(n, "id", "string");
    if (seen.has(nid)) throw new Invalid(`arbre : id de nœud « ${nid} » en double`);
    seen.add(nid);
    nodes.push({ id: nid, label: field(n, "label", "string"), children: Array.isArray(n.children) ? n.children.map((c) => String(c)) : [] });
  }
  checkTreeShape(nodes.map((n) => ({ id: n.id, kids: n.children })), TREE_WORDS);
  return { type: "draw_tree", id, nodes };
}

function parseDerivation(a: Record<string, unknown>): BoardCommand {
  const id = field(a, "id", "string");
  const raw = Array.isArray(a.nodes) ? a.nodes : [];
  if (raw.length === 0) throw new Invalid("arbre vide : donne au moins un jugement dans « nodes »");
  if (raw.length > MAX_JUDGMENTS) throw new Invalid(`arbre trop grand : ${MAX_JUDGMENTS} jugements au plus, découpe-le (sous-arbres à part, puis l'arbre principal)`);
  const nodes: DerivNode[] = [];
  const ids = new Set<string>();
  for (const r of raw) {
    const n = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    const nid = field(n, "id", "string");
    if (ids.has(nid)) throw new Invalid(`arbre : id de jugement « ${nid} » en double`);
    ids.add(nid);
    const premises = Array.isArray(n.premises) ? n.premises.map((p) => String(p)) : [];
    const rule = field(n, "rule", "string", true);
    nodes.push(rule ? { id: nid, judgment: field(n, "judgment", "string"), rule, premises } : { id: nid, judgment: field(n, "judgment", "string"), premises });
  }
  checkTreeShape(nodes.map((n) => ({ id: n.id, kids: n.premises })), DERIV_WORDS);
  return { type: "write_derivation", id, nodes };
}

/** Couleur de stylo facultative : rien si absente. */
function color(a: Record<string, unknown>): { color?: (typeof PEN_COLORS)[number] } {
  return a.color === undefined || a.color === null ? {} : { color: oneOf(a.color, PEN_COLORS, "color") };
}

/** Valide un appel d'outil du modèle et le traduit en commande de tableau. */
export function parseToolCall(name: string, rawArgs: unknown): Parsed {
  const a = (rawArgs && typeof rawArgs === "object" ? rawArgs : {}) as Record<string, unknown>;
  try {
    switch (name) {
      case "write_step":
        return ok({ type: "write_step", id: field(a, "id", "string"), number: field(a, "number", "integer"), text: field(a, "text", "string"), ...color(a) });
      case "write_formula":
        return ok({ type: "write_formula", id: field(a, "id", "string"), latex: field(a, "latex", "string"), ...color(a) });
      case "write_text":
        return ok({ type: "write_text", id: field(a, "id", "string"), text: field(a, "text", "string"), style: oneOf(a.style, ["keyword", "note", "title"], "style"), ...color(a) });
      case "write_code":
        return ok({ type: "write_code", id: field(a, "id", "string"), code: field(a, "code", "string"), language: field(a, "language", "string") });
      case "draw_diagram":
        return ok({ ...parseDiagram(a), ...color(a) } as BoardCommand);
      case "write_derivation":
        return ok({ ...parseDerivation(a), ...color(a) } as BoardCommand);
      case "draw_tree":
        return ok({ ...parseTree(a), ...color(a) } as BoardCommand);
      case "highlight": {
        const note = field(a, "note", "string", true);
        return ok({
          type: "highlight",
          targetId: field(a, "target_id", "string"),
          kind: oneOf(a.kind, MARK_KINDS, "kind", "circle"),
          ...color(a),
          ...(note ? { note } : {}),
        });
      }
      case "new_section":
        return ok({ type: "new_section" });
      default:
        return { ok: false, error: `outil inconnu : ${name}` };
    }
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: `${name} : ${e.message}` };
    throw e;
  }
}

const ok = (command: BoardCommand): Parsed => ({ ok: true, command });
