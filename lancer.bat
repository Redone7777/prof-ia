@echo off
chcp 65001 >nul
rem Double-clique sur ce fichier pour lancer Prof IA.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Prof IA a besoin de Node.js 26 ou plus : installe-le sur https://nodejs.org puis relance.
  start https://nodejs.org
  pause
  exit /b 1
)
node scripts\lancer.mjs
if errorlevel 1 pause
