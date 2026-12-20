# Prof IA

Un professeur particulier virtuel qui explique un exercice **à l'oral et au tableau en même temps**, en direct, et qu'on peut couper à tout moment.

- Un **cerveau** (modèle texte Gemini) prépare l'explication, phrase par phrase, avec ce qui s'écrit au tableau.
- La **voix** (Gemini Live) t'écoute, puis dit ces phrases.
- Le tableau (Excalidraw) n'affiche que l'essentiel : étapes, formules, schémas, mots-clés.
- Chaque dessin attend que la voix arrive au bon moment avant d'apparaître.
- Parle (ou écris) pendant l'explication : le prof s'arrête net et répond. « Arrête » ou « attends » suffit à le faire taire.

## Prérequis

- Node 26 ou plus récent
- Une ou plusieurs clés Gemini : dans l'appli (bouton **Clés API**), et/ou dans les variables d'environnement `GEMINI_API_KEY`, `GOOGLE_API_KEY` ou `GEMINI_API_KEYS` (plusieurs clés séparées par des virgules). Les clés restent sur le serveur local (`data/keys.json`, ignoré par Git) : le navigateur ne reçoit qu'un jeton temporaire et n'affiche que la fin des clés. Quand une clé est épuisée (quota, crédits) ou refusée, l'appli passe automatiquement à la suivante ; une clé épuisée est réessayée au bout d'une heure.
- Un navigateur récent (Chrome ou Edge). **Un casque est conseillé** pour éviter que le micro capte la voix du prof.

## Installer et lancer (Windows, Mac, Linux)

1. Installer [Node.js](https://nodejs.org) 26 ou plus récent (`node -v` affiche la version) et [Git](https://git-scm.com).
2. Dans un terminal :

   ```bash
   git clone https://github.com/Redone7777/prof-ia.git
   cd prof-ia
   npm install
   npm run dev
   ```

3. Ouvrir http://localhost:5173 dans Chrome ou Edge.
4. Créer sa propre clé gratuite sur [Google AI Studio](https://aistudio.google.com/apikey), puis la coller dans **Clés API**, en haut à droite. Chacun utilise la sienne : ne partage jamais ta clé ni ton dossier `data/`.
5. Pour parler au prof, cliquer sur le micro et accepter la demande du navigateur. Sur Mac, autoriser aussi le navigateur dans Réglages Système > Confidentialité et sécurité > Microphone.

Les fois suivantes, `npm run dev` suffit (`Ctrl+C` pour arrêter). Pour mettre à jour : `git pull`, puis `npm install`.

Si `npm install` signale des failles (« vulnerabilities »), ne lance pas `npm audit fix --force` : il remplacerait Excalidraw par une ancienne version.

| Adresse | Usage |
|---|---|
| `http://localhost:5173` | Session avec le prof |
| `http://localhost:5173/?demo` | Tableau seul : rejoue un exercice sans Gemini |
| `http://localhost:5173/?sync=150` | Retarde les dessins de 150 ms (négatif pour les avancer) si le tableau semble en avance ou en retard sur la voix |

## Modèles et quotas

| Rôle | Modèle | Où le changer |
|---|---|---|
| Voix | `gemini-4-live` | `LIVE_MODEL` dans `shared/liveConfig.ts` |
| Cerveau | `gemini-helium`, puis 3.8 Flash, 3.6 Flash et 3.5 Flash Lite si le précédent est épuisé ou muet | `BRAIN_MODELS` dans `server/lesson.ts` |

Chaque question utilise une requête du cerveau. En gratuit (relevé le 20/12/2026) : 20 par jour et par modèle, 500 pour Flash Lite, voix illimitée.

## Arrêter le prof

Bouton **Arrêter** (ou la touche **Échap**) pendant qu'il réfléchit ou parle, ou dis « arrête » au micro. Dis ensuite « continue » pour qu'il reprenne ce qui restait.

## Séances et tableau

- Le tableau ne s'efface jamais : tout s'écrit de haut en bas dans une seule bande, comme un webtoon. Un nouvel exercice continue plus bas, et la molette permet de remonter aux précédents.
- Chaque séance de révision s'enregistre toute seule dans `data/seances/` (un fichier JSON par séance, ignoré par Git : rien ne part sur GitHub).
- Bouton **Séances** en haut à droite : « Nouvelle séance » ouvre un tableau vierge, et un clic sur une séance passée la rouvre avec son tableau et sa conversation. Le prof reçoit alors l'historique et reprend là où vous en étiez. La corbeille à droite d'une séance la supprime définitivement, après confirmation.

## Tests

```bash
npm test             # tests unitaires (Vitest)
npm run typecheck    # TypeScript
```

Tests réels dans Edge (serveur de dev lancé, utilisent la vraie API Gemini) :

```bash
node scripts/shot-demo.mjs <dossier>       # captures de la démo du tableau
node scripts/e2e-text.mjs <dossier>        # question écrite → voix + tableau
node scripts/e2e-interrupt.mjs <dossier>   # interruption pendant l'explication
node scripts/e2e-errors.mjs                # micro refusé, jeton indisponible
```

Sans serveur lancé, et sans toucher à tes séances :

```bash
node scripts/e2e-lecon.mjs                 # leçon, interruptions, bascule de clé (fausse voix, faux cerveau)
node scripts/shot-board.mjs <dossier>      # captures de tableaux d'exemple, sans Gemini
node scripts/e2e-reel.mjs <dossier> "question"   # vraie leçon : consomme du quota Gemini
```

Le test à la voix se fait à la main : voir [docs/test-oral.md](docs/test-oral.md).

Test de l'historique des séances, sans appel à Gemini : `node scripts/e2e-seances.mjs [dossier de captures]` (sans serveur lancé, séances temporaires).

## Organisation

| Dossier | Rôle |
|---|---|
| `server/` | Serveur Hono : délivre les jetons Gemini temporaires (`GET /api/token`) et les leçons du cerveau (`POST /api/lesson`) |
| `shared/` | Configuration Gemini commune : prompts du cerveau et de la voix, outils de dessin, format des leçons |
| `src/live/` | Session Gemini Live |
| `src/audio/` | Micro (16 kHz) et lecture de la voix (24 kHz) |
| `src/sync/` | File qui cale chaque dessin sur la lecture audio |
| `src/board/` | Moteur du tableau : mise en page, rendu Excalidraw, MathJax, animations |
| `src/tutor/` | Hook qui relie le tout |
| `src/ui/` | Interface |
| `docs/` | Cahier des charges, design, plan, guide de test oral |
