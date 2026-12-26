import { Modality, ThinkingLevel, type LiveConnectConfig } from "@google/genai";
import { VOICE_PROMPT } from "./prompt.ts";

/** La voix. En gratuit, gemini-4-live est illimité alors que gemini-live-1 a 20 requêtes par jour (20/12/2026). */
export const LIVE_MODEL = "gemini-4-live";

/**
 * Mots que la transcription du micro doit reconnaître en priorité : sans eux, elle comprend
 * « l'instruction for » quand l'élève dit « sémaphore ». Termes de cours qu'un élève prononce souvent.
 */
export const SPEECH_VOCABULARY = [
  // Programmation et concurrence (souvent des mots anglais au milieu du français)
  "sémaphore", "mutex", "thread", "threads", "synchronized", "volatile", "wait", "notify", "notifyAll", "ReentrantLock",
  "Condition", "await", "signal", "lock", "unlock", "deadlock", "interblocage", "section critique", "race condition",
  "processus", "ordonnanceur", "récursivité", "récursif", "pointeur", "liste chaînée", "pile", "file", "tas",
  "arbre binaire", "graphe", "table de hachage", "complexité", "algorithme", "boucle for", "boucle while", "booléen",
  "chaîne de caractères", "méthode", "classe", "objet", "héritage", "polymorphisme", "interface", "encapsulation",
  "constructeur", "exception", "try catch", "Java", "Python", "JavaScript", "TypeScript", "OCaml", "SQL", "requête",
  "jointure", "clé primaire", "clé étrangère", "index", "Git", "commit", "API", "HTTP", "TCP", "UDP", "DNS",
  "adresse IP", "routeur", "lambda", "typage", "compilateur", "AST",
  // Maths
  "dérivée", "intégrale", "primitive", "discriminant", "polynôme", "inéquation", "logarithme", "exponentielle",
  "vecteur", "matrice", "déterminant", "probabilité", "espérance", "variance", "suite arithmétique",
  "suite géométrique", "asymptote", "cosinus", "sinus", "tangente", "Pythagore", "Thalès",
  // Physique et chimie
  "newton", "joule", "watt", "ohm", "tension", "intensité", "molécule", "atome", "mole", "oxydoréduction",
];

export function buildLiveConfig(): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: VOICE_PROMPT,
    // L'élève parle français, avec des mots de code en anglais.
    inputAudioTranscription: { languageCodes: ["fr-FR", "en-US"], customVocabulary: SPEECH_VOCABULARY },
    outputAudioTranscription: {},
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    speechConfig: { languageCode: "fr-FR" },
    // Sans fenêtre glissante, Gemini coupe une session audio au bout de 15 min.
    contextWindowCompression: { slidingWindow: {} },
  };
}
