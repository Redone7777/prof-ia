#!/bin/sh
# Installe ou met à jour Prof IA sur Mac ou Linux, puis le lance. Dans un terminal :
#   curl -fsSL https://raw.githubusercontent.com/Redone7777/prof-ia/main/install.sh | sh
# Dossier : ~/prof-ia (autre dossier : PROF_IA_DIR=/chemin). Tes clés et tes séances (data/) sont gardées.
set -eu

REPO="Redone7777/prof-ia"
MIN_NODE=26
DIR="${PROF_IA_DIR:-$HOME/prof-ia}"

fail() {
  printf '\n%s\n' "$1" >&2
  exit 1
}

node_major() {
  if command -v node >/dev/null 2>&1; then node -v | sed 's/^v//; s/\..*//'; else echo 0; fi
}

echo "Installation de Prof IA dans $DIR"

# 1. Node.js
if [ "$(node_major)" -lt "$MIN_NODE" ]; then
  if command -v brew >/dev/null 2>&1; then
    echo "Installation de Node.js avec Homebrew..."
    brew install node || brew upgrade node
  fi
  [ "$(node_major)" -ge "$MIN_NODE" ] || fail "Prof IA a besoin de Node.js $MIN_NODE ou plus : installe-le sur https://nodejs.org, puis relance cette commande."
fi

# 2. Le code : avec Git si le dossier vient de Git, sinon l'archive du dépôt.
if [ -d "$DIR/.git" ]; then
  echo "Mise à jour avec Git..."
  git -C "$DIR" pull --ff-only || fail "La mise à jour avec Git a échoué (des fichiers modifiés ?). Regarde dans $DIR."
else
  # On ne vide jamais un dossier qui n'est pas Prof IA.
  if [ -e "$DIR" ] && ! grep -qs '"name": *"prof-ia"' "$DIR/package.json"; then
    fail "Le dossier $DIR existe déjà et ce n'est pas Prof IA. Choisis un autre dossier : PROF_IA_DIR=/chemin"
  fi
  echo "Téléchargement de Prof IA..."
  TMP="$(mktemp -d)"
  URL="https://github.com/$REPO/archive/refs/heads/main.tar.gz"
  if command -v curl >/dev/null 2>&1; then curl -fsSL "$URL" | tar -xz -C "$TMP"; else wget -qO- "$URL" | tar -xz -C "$TMP"; fi
  SRC="$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  # Garde-fou : on ne supprime rien tant que le code téléchargé n'est pas bien Prof IA.
  if [ -z "$SRC" ] || ! grep -qs '"name": *"prof-ia"' "$SRC/package.json"; then
    rm -rf "$TMP"
    fail "Le téléchargement de Prof IA est vide ou illisible : rien n'a été modifié. Réessaie dans un moment."
  fi
  mkdir -p "$DIR"
  # Mise à jour : l'ancien code part, tes clés et tes séances (data) et les dépendances (node_modules) restent.
  find "$DIR" -mindepth 1 -maxdepth 1 ! -name data ! -name node_modules -exec rm -rf {} +
  (cd "$SRC" && tar -cf - .) | (cd "$DIR" && tar -xf -)
  rm -rf "$TMP"
fi

# 3. Lancement (installe les dépendances la première fois, puis ouvre le navigateur).
if [ -n "${PROF_IA_NO_LAUNCH:-}" ]; then
  echo "Prof IA est installé dans $DIR. Pour le lancer : sh $DIR/lancer.sh"
  exit 0
fi
echo "La prochaine fois, lance simplement : sh $DIR/lancer.sh"
cd "$DIR"
exec node scripts/lancer.mjs
