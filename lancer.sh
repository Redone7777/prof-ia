#!/bin/sh
# Lance Prof IA : dans un terminal, tape « sh lancer.sh » depuis ce dossier.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Prof IA a besoin de Node.js 26 ou plus : installe-le sur https://nodejs.org puis relance."
  exit 1
fi
exec node scripts/lancer.mjs
