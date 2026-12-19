# Cahier des Charges Fonctionnel : Assistant IA de Révision Interactif en Temps Réel

Ce document définit les besoins fonctionnels, les comportements attendus et les contraintes du projet. Les choix techniques et d'architecture (stack, langages, bibliothèques, hébergement) sont laissés à la discrétion de l'IA/équipe chargée du développement.

## 1. Vision et Objectif du Produit

Concevoir un **professeur particulier virtuel interactif en direct**. Contrairement aux outils classiques de fiches ou de quiz, l'assistant doit être capable d'expliquer des exercices complexes **simultanément à l'oral et à l'écrit** sur un tableau blanc numérique, avec une réactivité la plus proche possible d'une conversation humaine.

## 2. Fonctionnalités Principales

### 2.1. Interaction en Temps Réel (Live)

* L'utilisateur peut poser une question à l'oral (microphone) ou par écrit à tout moment.

* L'assistant doit répondre avec une **latence minimale** (effet d'instantanéité, sans attendre la génération complète de la réponse pour commencer à parler ou dessiner).

* **Gestion des interruptions :** L'utilisateur doit pouvoir couper la parole à l'assistant en cours d'explication pour demander une précision ou poser une nouvelle question. L'assistant s'arrête alors immédiatement (audio et écriture) et prend en compte le nouvel élément.

### 2.2. Séparation des Flux (Principe du Double Canal)

L'un des besoins critiques du projet est que **le tableau blanc ne doit pas être une transcription mot à mot du discours oral**. Les deux canaux ont des rôles distincts et complémentaires :

* **Canal Audio (Voix) :** Porte le discours pédagogique complet, fluide, conversationnel et détaillé (explications, analogies, transitions).

* **Canal Visuel (Tableau blanc / Canvas) :** Affiche uniquement les éléments essentiels à la compréhension visuelle :

  * Formules mathématiques ou informatiques.

  * Schémas, graphes, arbres, tableaux.

  * Mots-clés, étapes de résolution numérotées et annotations (flèches, soulignements).

### 2.3. Synchronisation Audio / Visuel

* Les éléments visuels doivent apparaître progressivement sur le tableau blanc **au moment exact** où l'assistant les mentionne à l'oral.

* L'apparition du texte ou des schémas doit être animée (effet d'écriture ou de tracé en direct) pour guider le regard de l'utilisateur.

## 3. Parcours Utilisateur Type

1. L'utilisateur soumet un énoncé d'exercice (texte, photo ou question orale).

2. L'assistant commence immédiatement à expliquer la démarche à l'oral.

3. Tout en parlant, il écrit la première étape ou dessine le schéma de base sur le tableau blanc.

4. L'utilisateur l'interrompt pour dire : *"Attends, je n'ai pas compris comment tu es passé de la ligne 1 à la ligne 2."*

5. L'assistant s'interrompt, entoure ou pointe la zone concernée sur le tableau blanc et détaille la transition à l'oral avant de reprendre le fil de l'exercice.

## 4. Pistes d'Approche (Concepts)

Deux méthodes peuvent être envisagées pour faire évoluer le projet en deux temps :

* **Méthode 1 : Prototype (validation du concept)**
  * *L'idée :* Utiliser un agent de code en local (ex. Claude Code / Codex) couplé à un tableau blanc (Excalidraw ou tldraw via MCP) et une synthèse vocale basique.
  * *Objectif :* Valider l'ergonomie et la pédagogie (notamment la séparation oral/visuel) sans coût d'API, en acceptant un mode "tour par tour" avec de la latence.

* **Méthode 2 : Prof en live (version cible avec Gemini)**
  * *L'idée :* Utiliser une API temps réel voix-à-voix (type Gemini Live API) capable de gérer l'audio bidirectionnel natif, les vraies interruptions et l'envoi d'instructions de dessin vers le tableau blanc en simultané.
  * *Objectif :* Atteindre l'effet "instantané" d'un vrai cours particulier en direct.

## 5. Contraintes et Exigences Non-Fonctionnelles

* **Faible latence :** Le temps de réaction entre la fin de la question de l'utilisateur et le début de la réponse (audio + premier tracé) doit être le plus court possible.

* **Fluidité :** Aucun rechargement de page ne doit avoir lieu pendant les échanges ou les animations sur le tableau.

* **Clarté visuelle :** Le tableau blanc doit rester lisible et organisé (les éléments ne doivent pas se chevaucher).

* **Indépendance API :** Le système doit fonctionner de manière autonome pour gérer la synchronisation en temps réel (ne pas dépendre d'une interface web tierce fermée).

## 6. Critères d'Acceptation (MVP)

Le prototype sera considéré comme validé lorsque les points suivants seront fonctionnels :

* \[ \] L'utilisateur peut poser une question (voix ou texte) et recevoir une réponse vocale en streaming.

* \[ \] Le tableau blanc affiche des formules/schémas clés sans recopier tout le discours oral.

* \[ \] L'écriture sur le tableau est synchronisée avec l'explication vocale.

* \[ \] L'utilisateur peut interrompre l'assistant en plein milieu d'une explication.