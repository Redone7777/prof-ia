# Installe ou met à jour Prof IA sous Windows, puis le lance. Dans PowerShell :
#   irm https://raw.githubusercontent.com/Redone7777/prof-ia/main/install.ps1 | iex
# Dossier : $HOME\prof-ia (autre dossier : $env:PROF_IA_DIR). Tes clés et tes séances (data\) sont gardées.
# Compatible Windows PowerShell 5.1 : pas de ?? ni d'opérateur ternaire.
# Tout est dans une fonction : avec « irm | iex », un exit fermerait la fenêtre de l'utilisateur avant qu'il lise l'erreur,
# et les réglages ($ErrorActionPreference…) changeraient sa session.
function Install-ProfIA {
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = "Redone7777/prof-ia"
$MinNode = 26
$Dir = if ($env:PROF_IA_DIR) { $env:PROF_IA_DIR } else { Join-Path $HOME "prof-ia" }

function Stop-Install([string]$Message) {
  throw [System.Exception]::new($Message)
}

function Get-NodeMajor {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { return 0 }
  return [int](((& node -v) -replace '^v', '').Split('.')[0])
}

# Après une installation, le PATH de cette fenêtre n'est pas à jour : on le relit.
function Update-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

Write-Host "Installation de Prof IA dans $Dir" -ForegroundColor Cyan

# 1. Node.js
if ((Get-NodeMajor) -lt $MinNode) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Start-Process "https://nodejs.org"
    Stop-Install "Prof IA a besoin de Node.js $MinNode ou plus : installe-le sur https://nodejs.org, puis relance cette commande."
  }
  Write-Host "Installation de Node.js (Windows peut te demander d'accepter)..."
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  Update-Path
  if ((Get-NodeMajor) -lt $MinNode) {
    winget install -e --id OpenJS.NodeJS --accept-source-agreements --accept-package-agreements
    Update-Path
  }
  if ((Get-NodeMajor) -lt $MinNode) { Stop-Install "Node.js $MinNode ou plus n'a pas pu s'installer : installe-le sur https://nodejs.org, puis relance cette commande." }
}

# 2. Le code : avec Git si le dossier vient de Git, sinon l'archive du dépôt.
if (Test-Path (Join-Path $Dir ".git")) {
  Write-Host "Mise à jour avec Git..."
  git -C $Dir pull --ff-only
  if ($LASTEXITCODE -ne 0) { Stop-Install "La mise à jour avec Git a échoué (des fichiers modifiés ?). Regarde dans $Dir." }
} else {
  if (Test-Path $Dir) {
    # On ne vide jamais un dossier qui n'est pas Prof IA.
    $pkg = Join-Path $Dir "package.json"
    if (-not ((Test-Path -LiteralPath $pkg) -and ((Get-Content -LiteralPath $pkg -Raw) -match '"name":\s*"prof-ia"'))) {
      Stop-Install "Le dossier $Dir existe déjà et ce n'est pas Prof IA. Choisis un autre dossier : `$env:PROF_IA_DIR = 'C:\chemin'"
    }
  }
  Write-Host "Téléchargement de Prof IA..."
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("prof-ia-" + [Guid]::NewGuid())
  New-Item -ItemType Directory -Path $tmp | Out-Null
  $zip = Join-Path $tmp "prof-ia.zip"
  Invoke-WebRequest "https://github.com/$Repo/archive/refs/heads/main.zip" -OutFile $zip -UseBasicParsing
  # Décompression par .NET : Expand-Archive plante sur certains Windows PowerShell 5.1, sans arrêter le script.
  $out = Join-Path $tmp "code"
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory($zip, $out)
  $src = Get-ChildItem -LiteralPath $out -Directory | Select-Object -First 1
  # Garde-fou : on ne déplace ni ne supprime rien tant que le code téléchargé n'est pas bien Prof IA.
  if (-not $src) { Stop-Install "Le téléchargement de Prof IA est vide ou illisible : réessaie dans un moment." }
  $srcPkg = Join-Path $src.FullName "package.json"
  if (-not ((Test-Path -LiteralPath $srcPkg) -and ((Get-Content -LiteralPath $srcPkg -Raw) -match '"name":\s*"prof-ia"'))) {
    Stop-Install "Le téléchargement ne ressemble pas à Prof IA : rien n'a été modifié. Réessaie dans un moment."
  }
  New-Item -ItemType Directory -Force -Path $Dir | Out-Null
  # Mise à jour : l'ancien code part, tes clés et tes séances (data) et les dépendances (node_modules) restent.
  Get-ChildItem -LiteralPath $Dir -Force | Where-Object { $_.Name -ne "data" -and $_.Name -ne "node_modules" } | Remove-Item -Recurse -Force
  Get-ChildItem -LiteralPath $src.FullName -Force | Move-Item -Destination $Dir
  Remove-Item -LiteralPath $tmp -Recurse -Force
}

# 3. Raccourci sur le Bureau, pour les fois suivantes (sauf pendant les essais : PROF_IA_NO_SHORTCUT).
if (-not $env:PROF_IA_NO_SHORTCUT) { try {
  $desktop = [Environment]::GetFolderPath("Desktop")
  $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desktop "Prof IA.lnk"))
  $shortcut.TargetPath = Join-Path $Dir "lancer.bat"
  $shortcut.WorkingDirectory = $Dir
  $shortcut.Save()
  Write-Host "Raccourci « Prof IA » créé sur le Bureau."
} catch {
  Write-Host "Pas de raccourci sur le Bureau : la prochaine fois, double-clique sur $Dir\lancer.bat."
} }

# 4. Lancement (installe les dépendances la première fois, puis ouvre le navigateur).
if ($env:PROF_IA_NO_LAUNCH) {
  Write-Host "Prof IA est installé dans $Dir." -ForegroundColor Green
  return
}
Set-Location $Dir
& node (Join-Path $Dir "scripts\lancer.mjs")
}

try {
  Install-ProfIA
} catch {
  Write-Host ""
  Write-Host $_.Exception.Message -ForegroundColor Red
}
