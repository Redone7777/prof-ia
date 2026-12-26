# CLAUDE.md : guide pour les IA qui codent sur Prof IA

Ce fichier explique le projet à une IA de code (Claude Code, Codex, Cursor…) qui aide quelqu'un à l'améliorer et à proposer une pull request. Lis-le en entier avant de modifier quoi que ce soit.

## Le projet en bref

Prof IA est un prof particulier virtuel, en français. L'élève pose une question au micro, par écrit ou avec une photo d'exercice. Le prof répond **à voix haute** et **écrit au tableau en même temps** : chaque dessin apparaît au moment où la voix en parle. L'élève peut couper le prof à tout moment.

Tout tourne en local, sur l'ordinateur de l'élève. Chaque utilisateur met ses propres clés Gemini, et l'appli passe toute seule à la clé suivante quand l'une est épuisée.

## Architecture : un cerveau et une voix

1. L'élève pose sa question. `src/tutor/useTutor.ts` envoie au serveur la question, la conversation et le contenu du tableau (`src/tutor/lessonPrompt.ts`).
2. **Le cerveau** répond en JSON, au fil de l'eau, par une liste de « temps » : `[{"say": "phrase à dire", "draw": [{"tool": "write_text", "args": {...}}]}]`. Son prompt est `BRAIN_PROMPT` dans `shared/prompt.ts`. Si Claude Code est installé et connecté, c'est lui (`server/claude.ts`) : une session reste ouverte par séance (`claude -p --input-format stream-json`), sans aucun outil ni réglage de l'utilisateur, et elle se reprend après un redémarrage. Modèle Sonnet ou Haiku au choix dans le menu Clés API (gardé dans `data/claude.json`), effort toujours moyen, jamais Opus. Sinon, ou s'il échoue, Gemini (`server/lesson.ts`) : si un modèle est saturé ou épuisé, le serveur passe à la clé suivante, puis au modèle suivant (`BRAIN_MODELS`). Gemini ne garde rien : il reçoit toute la conversation (`history`) à chaque question.
3. **La voix** (Gemini Live, `src/live/session.ts`, modèle `LIVE_MODEL` dans `shared/liveConfig.ts`) n'a aucun outil. On lui envoie `DIS : <phrase>` et elle la lit. Ses réactions spontanées au micro ne sont ni jouées ni affichées.
4. `src/tutor/lessonPlayer.ts` enchaîne les temps : il dessine, fait dire la phrase, attend que la voix ait fini, puis passe au temps suivant. Il gère aussi les interruptions et l'arrêt (bouton, Échap, « arrête »).
5. **Le tableau** (`src/board/`) valide chaque dessin, le place dans une bande qui descend et ne s'efface jamais (sur un écran large, un schéma ou du code se met à droite du texte qui l'annonce), puis le dessine dans Excalidraw avec un effet manuscrit. `src/sync/drawQueue.ts` cale les dessins sur la lecture audio.

Le navigateur ne voit jamais les clés : le serveur lui délivre seulement un jeton Gemini Live temporaire (`server/token.ts`).

## Carte des fichiers

| Dossier | Rôle |
|---|---|
| `server/` | Serveur Hono, uniquement sur 127.0.0.1 : jetons (`/api/token`), leçons du cerveau (`/api/lesson`), clés (`/api/keys`), séances (`/api/seances`). `guard.ts` refuse les requêtes qui ne viennent pas de l'appli locale. |
| `shared/` | Code commun au serveur et au navigateur : prompts (`prompt.ts`), outils de dessin et leur validation (`tools.ts`), configuration de la voix, format des leçons et des séances. |
| `src/tutor/` | Cœur de l'appli : `useTutor.ts` relie micro, voix, cerveau et tableau. `lessonPlayer.ts` enchaîne les temps, `speech.ts` repère « arrête », `transcript.ts` gère la conversation affichée, `toolGate.ts` refuse les dessins mal formés. |
| `src/board/` | Moteur du tableau : `BoardEngine.ts`, mise en page (`layout.ts`, `vertical.ts`), rendu (`render.ts`, `palette.ts`), schémas (`diagram.ts` avec dagre, `sequence.ts`, `tree.ts`, `derivation.ts`), formules (`math.ts` avec MathJax). |
| `src/audio/` | Micro en PCM 16 kHz (`capture.ts` et son worklet), lecture de la voix en 24 kHz (`player.ts`). |
| `src/ui/` | Interface React : barre du bas (`ControlBar.tsx`), menus Clés API et Séances, conversation (`Sidebar.tsx`). Styles dans `styles.css`. |
| `src/dev/` | Démo du tableau sans Gemini : http://localhost:5173/?demo |
| `tests/` | Tests Vitest, rangés comme `src/`, `server/` et `shared/`. |
| `scripts/` | Tests de bout en bout dans un vrai navigateur (Playwright avec Edge) et captures du tableau. |
| `docs/` | Détails techniques, guide de test à la voix, spécification et plan d'origine. |

Les outils de dessin du cerveau sont `write_text`, `write_step`, `write_formula`, `write_code`, `write_derivation`, `draw_tree`, `draw_diagram` (nœuds personnages compris), `draw_sequence`, `draw_mockup` (maquette d'écran), `highlight` et `new_section`. Pour en ajouter un, il faut toucher à la déclaration et la validation (`shared/tools.ts`), au type (`src/board/types.ts`), au rendu (`src/board/`), au prompt avec un exemple (`shared/prompt.ts`), et ajouter des tests.

## Commandes

```bash
npm install
npm run dev          # appli sur http://localhost:5173, serveur sur 127.0.0.1:8788
npm test             # tests unitaires (Vitest)
npm run typecheck    # TypeScript strict
npm run build        # typecheck + build Vite
```

L'installation en une commande passe par `install.ps1` (Windows, `irm … | iex`) et `install.sh` (Mac, Linux, `curl … | sh`) : Node.js si besoin, archive du dépôt dans `~/prof-ia` (en gardant `data/` et `node_modules` lors d'une mise à jour), raccourci sur le Bureau sous Windows. Garde-fou : rien n'est supprimé tant que le code téléchargé n'est pas vérifié. Pour les essayer sans lancer l'appli : `PROF_IA_DIR`, `PROF_IA_NO_LAUNCH=1` et `PROF_IA_NO_SHORTCUT=1`, depuis un dossier vide.

Pour les utilisateurs, `lancer.bat` (Windows) et `lancer.sh` (Mac, Linux) appellent `scripts/lancer.mjs` : vérification de Node.js, `npm install` la première fois ou après un changement de `package-lock.json`, `npm run dev`, puis ouverture du navigateur. Ce script reste en JavaScript simple, pour pouvoir signaler un Node.js trop ancien.

Sans clé Gemini et sans serveur lancé :

```bash
node scripts/e2e-lecon.mjs                 # leçon complète avec une fausse voix et un faux cerveau
node scripts/e2e-seances.mjs               # menu Séances, avec des séances temporaires
node scripts/shot-board.mjs <dossier>      # captures de tableaux d'exemple : regarde-les après toute modification du tableau
```

Ces scripts lancent Microsoft Edge avec Playwright. S'il n'est pas installé, dis-le à l'utilisateur au lieu de sauter la vérification.

`node scripts/e2e-reel.mjs <dossier> "question"` fait une vraie leçon et **consomme le quota Gemini de l'utilisateur** : ne le lance qu'avec son accord.

Pour utiliser un autre port pour le serveur : `PROF_IA_API_PORT=9000 npm run dev`.

## Conventions

- **Node 26 ou plus.** Le serveur et les scripts lancent les fichiers `.ts` directement, sans compilation. Les imports gardent l'extension : `import { x } from "./y.ts"`. Pas de `enum` ni de `namespace` TypeScript (`erasableSyntaxOnly`).
- **Tout est en français :** textes de l'interface, prompts, commentaires, noms des tests et messages de commit. Les identifiants du code restent en anglais.
- **Ton de l'interface :** tutoiement, phrases courtes, mots simples, jamais de jargon pour l'élève.
- **Tests d'abord.** Toute correction ou fonctionnalité arrive avec un test qui échouait avant. Les noms de tests décrivent le comportement attendu, en français.
- **Petites fonctions, commentaires utiles.** Un commentaire explique pourquoi, pas ce que fait la ligne.
- **Pas de nouvelle dépendance** sans raison forte, expliquée dans la pull request.
- **Commits** au format `feat: …`, `fix: …` ou `docs: …`, en français.

## Règles à ne jamais enfreindre

- **Les clés API ne vont jamais au navigateur**, ni dans les logs ni dans Git. Seuls des jetons temporaires sortent du serveur. N'affiche que la fin d'une clé.
- **Le serveur reste sur 127.0.0.1**, et `guard.ts` doit continuer à refuser les autres origines.
- **Ne commite jamais `data/`** : il contient les clés (`keys.json`) et les séances de l'utilisateur. Il est dans `.gitignore`.
- **Ne demande jamais à l'utilisateur de coller sa clé dans le chat.** Elle s'ajoute dans l'appli, bouton Clés API.
- **La voix n'a pas d'outils.** Ce que l'élève voit au tableau vient du cerveau. Ne redonne pas d'outils à la voix : deux IA se mettraient à répondre en même temps.
- **Claude Code tourne sans aucun outil** (`--tools ""`), sans les réglages, hooks ni serveurs MCP de l'utilisateur, dans un dossier hors du projet : la question d'un élève ne doit jamais pouvoir lire un fichier ou lancer une commande.
- **Le tableau ne s'efface jamais** : on écrit toujours à la suite, plus bas.
- **Après un changement de prompt**, fais un essai réel (avec l'accord de l'utilisateur, car il consomme du quota) : un prompt qui passe les tests peut quand même donner de mauvais tableaux.

## Proposer une pull request

1. Forke le dépôt et crée une branche : `git checkout -b fix/micro-firefox`.
2. Fais un seul changement par pull request.
3. Avant d'envoyer : `npm run typecheck`, `npm test` et `node scripts/e2e-lecon.mjs` doivent passer. Pour un changement du tableau, joins une capture de `shot-board.mjs`.
4. Dans la description, dis ce qui ne marchait pas ou ce qui manquait, ce que tu as changé et comment tu l'as vérifié. Indique ce que tu n'as pas pu tester, par exemple le vrai micro ou un essai avec Gemini.
5. Vérifie qu'aucune clé, aucun fichier de `data/` et aucune info personnelle n'est dans le diff.

## Limites connues

- Testé surtout sur Windows avec Chrome et Edge. Safari, Firefox, Linux et Mac ont peu servi.
- En gratuit, les meilleurs modèles du cerveau sont limités à environ 20 requêtes par jour et par clé. Le serveur passe alors à un modèle plus faible.
- `npm audit` signale des failles dans des dépendances d'Excalidraw. Ne lance pas `npm audit fix --force` : il installerait une vieille version d'Excalidraw et casserait le tableau.
