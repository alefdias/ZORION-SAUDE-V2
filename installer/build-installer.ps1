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

# Suporte opcional a Code Signing (quando ZORION_SIGN_CERT_BASE64 e ZORION_SIGN_CERT_PASSWORD estiverem definidos)
$SignCertPath = $null
$SignTool = $null
if ($env:ZORION_SIGN_CERT_BASE64 -and $env:ZORION_SIGN_CERT_PASSWORD) {
  $SignCertPath = Join-Path $TmpDir "zorion-codesign.pfx"
  [IO.File]::WriteAllBytes($SignCertPath, [Convert]::FromBase64String($env:ZORION_SIGN_CERT_BASE64))
  $SignTool = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
  if (-not $SignTool) {
    $SignTool = (Get-Command "signtool.exe" -ErrorAction SilentlyContinue)?.Source
  }
  if ($SignTool) {
    Write-Host "Code Signing habilitado via $SignTool" -ForegroundColor Green
  } else {
    Write-Warning "Certificado fornecido, mas signtool.exe não foi encontrado."
  }
}

function Invoke-CodeSign([string]$FilePath) {
  if (-not $SignTool -or -not $SignCertPath -or -not (Test-Path $FilePath)) { return }
  Write-Host "Assinando digitalmente: $(Split-Path -Leaf $FilePath)" -ForegroundColor Yellow
  & $SignTool sign /f $SignCertPath /p $env:ZORION_SIGN_CERT_PASSWORD /fd SHA256 /tr "http://timestamp.digicert.com" /td SHA256 $FilePath
  if ($LASTEXITCODE -ne 0) {
    throw "Falha ao assinar $FilePath"
  }
}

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
  Invoke-CodeSign $ExePath

  $InfoBefore = Join-Path $TmpDir "LEIA-ME-ANTES-$ed.txt"
  $InfoAfter = Join-Path $TmpDir "LEIA-ME-DEPOIS-$ed.txt"

  @(
    "============================================================"
    "  $($cfg.name) — Versão $AppVersion"
    "  ZORION Saúde · Gestão Hospitalar Integrada"
    "============================================================"
    ""
    $cfg.welcomeMessage
    ""
    "O QUE SERÁ INSTALADO:"
    "  • Aplicativo dedicado $($cfg.name) ($($cfg.binary).exe)"
    "  • Atalho no Menu Iniciar e na Área de Trabalho"
    "  • Desinstalador próprio no Painel de Controle do Windows"
    ""
    "REQUISITOS E ACESSO:"
    "  • Windows 10 ou Windows 11 (64 bits)"
    "  • Conexão de rede com o servidor PostgreSQL do hospital"
    "  • Credenciais de acesso fornecidas pela equipe de TI"
    ""
    "SEGURANÇA E AUDITORIA:"
    "  • Todas as operações realizadas no sistema são registradas"
    "    automaticamente na trilha de auditoria institucional."
    ""
    "Desenvolvido por Alef de Araujo Dias — ZORION Saúde."
  ) | Set-Content -Path $InfoBefore -Encoding UTF8

  @(
    "============================================================"
    "  Instalação concluída — $($cfg.name)"
    "============================================================"
    ""
    $cfg.finishMessage
    ""
    "PRIMEIROS PASSOS:"
    "  1. Abra o $($cfg.name) pelo atalho na Área de Trabalho."
    "  2. Na primeira execução, informe o IP/servidor PostgreSQL."
    "  3. Entre com seu usuário e senha fornecidos pela TI."
    ""
    "SUPORTE TÉCNICO:"
    "  • Caso precise de ajuda, clique no botão 'Suporte TI'"
    "    no topo do sistema para abrir um chamado direto."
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

  $SetupExe = Join-Path $PSScriptRoot "output\$($cfg.binary)-$AppVersion-Setup.exe"
  Invoke-CodeSign $SetupExe
}

if ($SignCertPath -and (Test-Path $SignCertPath)) {
  Remove-Item -Force $SignCertPath -ErrorAction SilentlyContinue
}

Write-Host "Instaladores gerados em: $(Join-Path $PSScriptRoot 'output')" -ForegroundColor Green

