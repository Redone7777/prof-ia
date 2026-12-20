import { Behavior, Type, type FunctionDeclaration, type Schema } from "@google/genai";
import { DIAGRAM_SHAPES, type BoardCommand, type DiagramEdge, type DiagramNode } from "../src/board/types.ts";

const str = (description: string): Schema => ({ type: Type.STRING, description });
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
  }, ["id", "number", "text"]),
  tool("write_formula", "Écrit une formule mathématique mise en valeur.", {
    id: ID,
    latex: str("Formule en LaTeX, sans délimiteurs $."),
  }, ["id", "latex"]),
  tool("write_text", "Écrit un mot-clé encadré, une courte note ou un titre.", {
    id: ID,
    text: str("Texte très court."),
    style: { type: Type.STRING, enum: ["keyword", "note", "title"], description: "keyword = encadré, note = annotation, title = titre." },
  }, ["id", "text", "style"]),
  tool("write_code", "Écrit un court bloc de code.", {
    id: ID,
    code: str("Le code, avec ses retours à la ligne."),
    language: str("Langage, par ex. python."),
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
  }, ["id", "nodes"]),
  tool("highlight", "Entoure, souligne ou pointe un élément déjà au tableau, avec une note courte facultative.", {
    target_id: str("Id de l'élément visé."),
    kind: { type: Type.STRING, enum: ["circle", "underline", "arrow"], description: "Type de marquage (circle par défaut)." },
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

/** Valide un appel d'outil du modèle et le traduit en commande de tableau. */
export function parseToolCall(name: string, rawArgs: unknown): Parsed {
  const a = (rawArgs && typeof rawArgs === "object" ? rawArgs : {}) as Record<string, unknown>;
  try {
    switch (name) {
      case "write_step":
        return ok({ type: "write_step", id: field(a, "id", "string"), number: field(a, "number", "integer"), text: field(a, "text", "string") });
      case "write_formula":
        return ok({ type: "write_formula", id: field(a, "id", "string"), latex: field(a, "latex", "string") });
      case "write_text":
        return ok({ type: "write_text", id: field(a, "id", "string"), text: field(a, "text", "string"), style: oneOf(a.style, ["keyword", "note", "title"], "style") });
      case "write_code":
        return ok({ type: "write_code", id: field(a, "id", "string"), code: field(a, "code", "string"), language: field(a, "language", "string") });
      case "draw_diagram":
        return ok(parseDiagram(a));
      case "highlight": {
        const note = field(a, "note", "string", true);
        return ok({
          type: "highlight",
          targetId: field(a, "target_id", "string"),
          kind: oneOf(a.kind, ["circle", "underline", "arrow"], "kind", "circle"),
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
