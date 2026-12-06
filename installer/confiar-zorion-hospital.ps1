<#
.SYNOPSIS
  Configura confiança e exceções do ZORION Saúde no Windows (uso exclusivo da TI do hospital).
  Execute como Administrador em cada estação ou distribua via GPO / Active Directory.

.PARAMETER CertPath
  Caminho opcional para o certificado público (.cer) da assinatura interna do hospital.
  Se informado, será instalado em "Autoridades de Certificação Raiz Confiáveis" e "Editores Confiáveis",
  eliminando o aviso azul do SmartScreen em toda a rede do hospital.
#>
param(
  [string]$CertPath = ""
)

$ErrorActionPreference = "Stop"

# Verifica permissão de Administrador
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator
)
if (-not $isAdmin) {
  throw "Execute este script como Administrador (clique direito -> Executar como Administrador)."
}

Write-Host "=== Configurando exceções do Windows Defender para o ZORION Saúde ===" -ForegroundColor Cyan

$Paths = @(
  "$env:ProgramFiles\ZORION",
  "${env:ProgramFiles(x86)}\ZORION",
  "$env:LOCALAPPDATA\Programs\ZORION"
)

foreach ($p in $Paths) {
  try {
    Add-MpPreference -ExclusionPath $p -ErrorAction Stop
    Write-Host "  [+] Exceção adicionada: $p" -ForegroundColor Green
  } catch {
    Write-Warning "  [!] Não foi possível adicionar exceção em $p : $_"
  }
}

if ($CertPath -and (Test-Path $CertPath)) {
  Write-Host "=== Importando certificado institucional ZORION ($CertPath) ===" -ForegroundColor Cyan
  Import-Certificate -FilePath $CertPath -CertStoreLocation "Cert:\LocalMachine\Root" | Out-Null
  Import-Certificate -FilePath $CertPath -CertStoreLocation "Cert:\LocalMachine\TrustedPublisher" | Out-Null
  Write-Host "  [+] Certificado instalado em Raiz Confiável e Editores Confiáveis." -ForegroundColor Green
}

Write-Host "Concluído! Os módulos ZORION estão liberados nesta estação." -ForegroundColor Green

