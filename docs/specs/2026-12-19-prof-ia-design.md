# Prof IA — Design de la v1 (prototype live)

Date : 2026-12-19 · Source : `cahier_des_charges_assistant_ia.md` · Maquette validée : https://claude.ai/artifact/3fDVuvrvUtPQNqHoiq2xD8

> **Mise à jour du 2026-12-20 : cerveau et voix séparés.** Les §4, 5, 6.2, 6.4, 7 et 8 décrivent la première version, où Gemini Live raisonnait, parlait et dessinait. En vrai il oubliait ses outils ou les récitait à l'oral, et la réflexion `MEDIUM` donnait 4,7 s de latence et un tableau vide. Désormais :
> - **Cerveau** (`POST /api/lesson`, `server/lesson.ts`) : un modèle texte reçoit la question, la conversation, le tableau et la dernière image. Il renvoie au fil de l'eau un tableau JSON de « temps » `{ say, draw[] }`.
> - **Voix** (`gemini-4-live`, sans outil) : lit mot pour mot chaque phrase reçue (« DIS : … »).
> - **Une seule IA répond** : le cerveau. La voix ne dit rien d'elle-même (ses réponses spontanées au micro ne sont ni jouées ni affichées). Une leçon n'écrase jamais les éléments des précédentes (`FreshIds`).
> - **`LessonPlayer`** (navigateur) : dessine et fait dire un temps après l'autre. Un bruit met en pause puis la phrase est redite ; une nouvelle question remplace la leçon ; « arrête » l'annule.
> - `gemini-3.8-live-extended-thinking` seul (voix, réflexion et tableau), essayé 3 fois le 20/12/2026 avec une clé gratuite : il rend la main avec `interactionStatus: IN_PROGRESS`, réfléchit en arrière-plan, puis annonce souvent une « erreur système » (2 premières questions sur 2, 10 à 33 s) ; au mieux un titre au tableau. Écarté.
> - **Schémas** (remplace Mermaid, §5 et §7) : `draw_diagram` est placé par dagre (`src/board/diagram.ts`) et `draw_sequence` dessine les échanges dans le temps (`src/board/sequence.ts`). Règles de style tirées du guide du MCP officiel (github.com/excalidraw/excalidraw-mcp, outil `read_me`) : remplissages pastel selon le rôle, tailles régulières, texte de 16 px au moins, zones de fond, dessin progressif. Le prof les reçoit dans « Schémas propres » (`shared/prompt.ts`).
> - Approches écartées : réflexion plus forte en Live (essayée) ; outil « demander au cerveau » appelé par la voix (dépend encore de ses appels d'outils).

## 1. Intention

Un professeur particulier virtuel qui explique un exercice **à l'oral et au tableau en même temps**, en direct, et qu'on peut couper à tout moment. La v1 doit cocher les 4 critères MVP du cahier des charges (§6) :

1. Question voix ou texte → réponse vocale en streaming.
2. Le tableau montre formules / schémas / étapes, jamais la transcription du discours.
3. L'écriture au tableau est synchronisée avec la voix.
4. L'utilisateur peut interrompre en pleine explication.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs** : appli web locale, une seule page ; entrée micro, texte, photo d'énoncé ; tableau Excalidraw animé ; transcription visible ; latence affichée.

**Non-objectifs v1** : comptes, sauvegarde des sessions, mobile, déploiement en ligne, plan B en cascade (STT + LLM + TTS), multi-utilisateurs.

**Anti-objectifs** (échec même si « ça marche ») :
- le tableau recopie ce que dit la voix ;
- les éléments se chevauchent ou sortent de l'écran ;
- les dessins apparaissent nettement avant ou après la phrase qui les évoque ;
- après une interruption, le prof continue de parler ou de dessiner.

## 3. Contraintes

- Clé `GEMINI_API_KEY` dans l'environnement ; elle ne doit **jamais** atteindre le navigateur → jetons éphémères.
- Gemini Live : audio entrant PCM 16 bits 16 kHz, audio sortant PCM 24 kHz, appels d'outils non bloquants par défaut sur `gemini-live-1`.
- Aucun rechargement de page pendant une session.

## 4. Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **A. Gemini Live + outils de dessin (retenue)** | Latence minimale, interruptions natives, image d'énoncé acceptée, un seul fournisseur | Synchro approximative (dessin calé sur l'arrivée de l'appel d'outil) |
| B. Cascade STT → LLM texte avec balises → TTS horodaté | Synchro au mot près | +0,5 à 1 s de latence, interruptions à coder soi-même, 3 fournisseurs |
| C. Agent de code local + MCP Excalidraw (méthode 1 du CdC) | Rien à coder côté temps réel | Ne valide ni streaming, ni synchro, ni interruption |

Choix : **A**, validé avec l'utilisateur. B reste le plan de repli si la synchro de A est jugée insuffisante.

## 5. Stack

- **Front** : Vite + React 19 + TypeScript, `@excalidraw/excalidraw` 0.18, `@excalidraw/mermaid-to-excalidraw`, MathJax (rendu TeX → SVG), `@google/genai`.
- **Serveur** : Node + Hono, une seule route utile.
- **Tests** : Vitest (logique pure), test manuel guidé pour la voix.
- **Modèle** : `gemini-live-1`, réflexion `MINIMAL` (`MEDIUM` essayé : 4,7 s de latence, phrases d'attente, plus d'appels d'outils), voix française (`speechConfig.languageCode: "fr-FR"`).

## 6. Architecture

```
Navigateur                                                    Node (Hono)
┌──────────────────────────────────────────────────────┐     ┌──────────────────┐
│ Micro ─► capture (AudioWorklet, 16 kHz PCM) ─┐       │     │ GET /api/token   │
│ Texte / Photo ───────────────────────────────┤       │◄───►│ authTokens.create│
│                                              ▼       │     └──────────────────┘
│                      LiveSession (@google/genai) ◄──── WebSocket ────► Gemini Live
│                         │audio   │toolCall  │interrupted / transcriptions
│                         ▼        ▼          ▼
│                   AudioPlayer  DrawQueue ◄─ position de lecture
│                   (24 kHz)       │ exécute au bon moment
│                                  ▼
│                    BoardEngine : layout → rendu Excalidraw → animation
│                                  │ registre des éléments (ids)
│                                  └──► renvoyé au modèle dans la réponse d'outil
└──────────────────────────────────────────────────────┘
```

### 6.1 Serveur
- `GET /api/token` : crée un jeton éphémère (`uses: 1`, expiration 30 min, ouverture de session sous 1 min) verrouillé sur `gemini-live-1` via `liveConnectConstraints`. Renvoie `{ token, model }`.
- En dev, Vite proxifie `/api` vers le serveur.

### 6.2 LiveSession
Enveloppe `ai.live.connect` (API `v1beta`, jeton comme `apiKey`). Config : `responseModalities: [AUDIO]`, `inputAudioTranscription`, `outputAudioTranscription`, `systemInstruction`, `tools` (§7). Émet des événements typés : `audio`, `toolCall`, `interrupted`, `inputTranscript`, `outputTranscript`, `turnComplete`, `closed`, `error`. Envoie : audio micro, texte, image (JPEG ≤ 1024 px), réponses d'outils.

### 6.3 Audio
- **Capture** : `getUserMedia` avec `echoCancellation`, `noiseSuppression`, `autoGainControl` ; AudioWorklet qui rééchantillonne en 16 kHz PCM16 et envoie des paquets d'environ 40 ms.
- **Lecture** : `AudioContext` 24 kHz ; les morceaux sont programmés bout à bout. Expose `enqueuedEnd` (instant de fin de tout l'audio reçu), `currentTime`, `isPlaying`, `flush()`.

### 6.4 Synchronisation (DrawQueue)
- À la réception d'un appel d'outil, on lui attribue un horodatage `t = player.enqueuedEnd` : le dessin partira quand la voix aura fini de jouer tout ce qu'elle avait déjà reçu, donc au début de la phrase qui suit. Un décalage réglable (`syncOffsetMs`, 0 par défaut) permet d'ajuster.
- Si rien ne joue, exécution immédiate.
- Boucle `requestAnimationFrame` : exécute dans l'ordre les commandes dont l'horodatage est atteint.
- Réponse d'outil envoyée **tout de suite** (`scheduling: SILENT`) pour ne pas freiner le modèle, avec le registre du tableau à jour (éléments déjà dessinés + en attente).
- `serverContent.interrupted` → `player.flush()` + vidage de la file + arrêt de l'animation en cours (l'élément en cours est terminé instantanément pour garder un tableau cohérent).

### 6.5 Tableau (BoardEngine)
- **Layout** (fonction pure, testée) : une seule bande verticale de 760 px, sans limite de hauteur ; chaque bloc se place sous le précédent avec un espacement fixe, plus grand avant un nouvel exercice ; la vue descend vers le nouveau bloc sans bouger de gauche à droite. Les séances enregistrées en colonnes (avant le 20/12/2026) sont empilées à l'ouverture (`vertical.ts`). Les annotations (`highlight`) se placent par rapport à leur cible.
- **Rendu** : texte et étapes → éléments texte Excalidraw (police manuscrite) ; formules → MathJax SVG ajouté comme fichier image ; schémas → `parseMermaidToExcalidraw` puis translation vers la position calculée ; `highlight` → ellipse, soulignement ou flèche autour de la boîte de la cible.
- **Animation** : texte révélé caractère par caractère ; formules dévoilées de gauche à droite (recadrage progressif si l'API image le permet, sinon fondu) ; formes et flèches qui grandissent. Durée proportionnelle à la taille, bornée (300 ms à 2,5 s).
- **Registre** : `id → { kind, résumé, boîte }`, source de la liste « Ce que le prof voit du tableau ».

### 6.6 Interface (conforme à la maquette)
En-tête (matière, état : explique / interrompu / écoute, latence) ; tableau ; barre du bas (micro, onde, champ texte, photo, envoyer) ; colonne conversation (transcriptions, badge « Interruption ») + registre du tableau. Latence affichée = délai entre la dernière transcription de l'utilisateur et le premier morceau audio de la réponse (approximation assumée).

## 7. Outils exposés au modèle

| Outil | Paramètres | Effet |
|---|---|---|
| `write_step` | `id`, `number`, `text` (peut contenir du TeX entre `$…$`) | Étape numérotée |
| `write_formula` | `id`, `latex` | Formule centrée dans la colonne |
| `write_text` | `id`, `text`, `style: keyword \| note \| title` | Mot-clé encadré, note, titre |
| `write_code` | `id`, `code`, `language` | Bloc de code monospace |
| `draw_diagram` | `id`, `mermaid` | Arbre, graphe, organigramme |
| `highlight` | `target_id`, `kind: circle \| underline \| arrow`, `note?` | Entoure/souligne/pointe un élément existant |
| `clear_board` | — | Efface le tableau (nouvel exercice) |

Le modèle ne donne **jamais** de coordonnées.

## 8. Prompt système (lignes directrices)
- Rôle : prof particulier bienveillant, en français, tutoiement.
- La voix porte l'explication complète ; le tableau ne reçoit que formules, étapes courtes, mots-clés, schémas.
- Appeler l'outil de dessin **juste avant** de parler de l'élément.
- Identifiants stables (`step-1`, `formula-2`, `graph-1`) ; réutiliser le registre renvoyé pour désigner un élément.
- Quand l'élève demande « comment tu passes de la ligne X à Y », appeler `highlight` sur la cible puis expliquer.
- Ne jamais lire le tableau mot à mot.

## 9. Erreurs
Micro refusé → mode texte seul avec message ; jeton impossible → message clair (clé manquante ?) ; session fermée ou `goAway` → bandeau « Session terminée » + bouton Reconnecter ; commande de dessin invalide → ignorée, journalisée, erreur renvoyée au modèle dans la réponse d'outil.

## 10. Tests
- Vitest : layout (pas de chevauchement, changement de colonne), DrawQueue (horloge simulée : ordre, horodatage, vidage sur interruption), conversion commande → éléments, validation des paramètres d'outils.
- Manuel : script de test oral (poser l'exercice de la maquette, interrompre sur l'étape 2, envoyer une photo).

## 11. Laissé au développeur
Organisation des dossiers, noms internes, choix exact des polices, réglages fins d'animation et de mise en page.

## 12. Risques
- Moment d'arrivée des appels d'outils par rapport à la parole : à mesurer tôt (étape 3 du plan) ; si mauvais, plan B.
- Animation des images dans Excalidraw : vérifier le recadrage en 0.18, sinon fondu.
- Écho sans casque : annulation d'écho du navigateur, casque recommandé dans l'interface.
