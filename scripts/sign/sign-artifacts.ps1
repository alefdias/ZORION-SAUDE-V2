param(
    [Parameter(Mandatory = $true)]
    [string]$Path
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $Path)) {
    throw "Pasta/arquivo não encontrado: $Path"
}

$files = @()
if ((Get-Item -LiteralPath $Path).PSIsContainer) {
    $files = Get-ChildItem -LiteralPath $Path -Recurse -File |
        Where-Object { $_.Extension -in @(".exe", ".msi") }
} else {
    $files = @(Get-Item -LiteralPath $Path)
}

if ($files.Count -eq 0) {
    throw "Nenhum .exe ou .msi encontrado em $Path"
}

Write-Host "Arquivos para assinar: $($files.Count)"

foreach ($file in $files) {
    & (Join-Path $PSScriptRoot "sign-windows.ps1") -FilePath $file.FullName
}

Write-Host "Assinatura concluída."
