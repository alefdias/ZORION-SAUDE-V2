param(
  [string]$Edition = "all",
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$EditionsJson = Join-Path $PSScriptRoot "editions-installer.json"
$IssPath = Join-Path $PSScriptRoot "zorion-installer.iss"
$PackageJson = Get-Content (Join-Path $RootDir "package.json") -Raw | ConvertFrom-Json
$AppVersion = $PackageJson.version
$IconPath = Join-Path $RootDir "src-tauri\icons\icon.ico"

# Localiza ISCC.exe (Inno Setup 6)
$IsccCandidates = @(
  "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
  "${env:ProgramFiles}\Inno Setup 6\ISCC.exe",
  "ISCC.exe"
)
$Iscc = $IsccCandidates | Where-Object { Get-Command $_ -ErrorAction SilentlyContinue } | Select-Object -First 1
if (-not $Iscc) {
  throw "ISCC.exe (Inno Setup 6) não encontrado. Instale o Inno Setup 6 ou adicione-o ao PATH."
}

$EditionsMap = Get-Content $EditionsJson -Raw | ConvertFrom-Json
$TargetEditions = if ($Edition -eq "all") {
  $EditionsMap.PSObject.Properties.Name
} else {
  @($Edition)
}

New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot "output") | Out-Null
$TmpDir = Join-Path $PSScriptRoot "tmp"
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null

foreach ($ed in $TargetEditions) {
  $cfg = $EditionsMap.$ed
  if (-not $cfg) {
    throw "Edição '$ed' não encontrada em editions-installer.json"
  }

  Write-Host "=== Gerando instalador: $($cfg.name) ($ed) ===" -ForegroundColor Cyan

  if (-not $SkipBuild) {
    Push-Location $RootDir
    try {
      npm run "tauri:build:$ed"
      if ($LASTEXITCODE -ne 0) { throw "Falha no tauri:build:$ed" }
    } finally {
      Pop-Location
    }
  }

  $ExePath = Join-Path $RootDir "src-tauri\target\release\$($cfg.binary).exe"
  if (-not (Test-Path $ExePath)) {
    throw "Executável não encontrado: $ExePath"
  }

  $InfoBefore = Join-Path $TmpDir "LEIA-ME-ANTES-$ed.txt"
  $InfoAfter = Join-Path $TmpDir "LEIA-ME-DEPOIS-$ed.txt"

  @(
    "============================================================"
    "  $($cfg.name) (v$AppVersion)"
    "============================================================"
    ""
    $cfg.welcomeMessage
    ""
    "Este instalador configurará o módulo $($cfg.name) de forma"
    "independente no seu computador, com atalhos e ícone próprios."
  ) | Set-Content -Path $InfoBefore -Encoding UTF8

  @(
    "============================================================"
    "  Instalação concluída — $($cfg.name)"
    "============================================================"
    ""
    $cfg.finishMessage
    ""
    "Dica: Caso precise de suporte técnico, utilize o botão"
    "'Suporte TI' no topo do sistema para abrir um chamado."
  ) | Set-Content -Path $InfoAfter -Encoding UTF8

  & $Iscc `
    "/DAppEdition=$ed" `
    "/DAppName=$($cfg.name)" `
    "/DAppBinary=$($cfg.binary)" `
    "/DAppId=$($cfg.appId)" `
    "/DAppVersion=$AppVersion" `
    "/DWelcomeMsg=$($cfg.welcomeMessage)" `
    "/DFinishMsg=$($cfg.finishMessage)" `
    "/DExePath=$ExePath" `
    "/DIconPath=$IconPath" `
    "/DInfoBeforePath=$InfoBefore" `
    "/DInfoAfterPath=$InfoAfter" `
    $IssPath

  if ($LASTEXITCODE -ne 0) {
    throw "Falha ao compilar instalador Inno Setup para $ed"
  }
}

Write-Host "Instaladores gerados em: $(Join-Path $PSScriptRoot 'output')" -ForegroundColor Green

