param(
    [Parameter(Mandatory = $true)]
    [string]$FilePath
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $FilePath)) {
    throw "Arquivo não encontrado para assinatura: $FilePath"
}

$pfx = $env:ZORION_SIGN_PFX
$pfxPassword = $env:ZORION_SIGN_PFX_PASSWORD
$thumbprint = $env:ZORION_SIGN_THUMBPRINT
$timestampUrl = $env:ZORION_SIGN_TIMESTAMP_URL

if ([string]::IsNullOrWhiteSpace($timestampUrl)) {
    $timestampUrl = "http://timestamp.digicert.com"
}

if ([string]::IsNullOrWhiteSpace($pfx) -and [string]::IsNullOrWhiteSpace($thumbprint)) {
    Write-Warning "Assinatura ignorada: configure ZORION_SIGN_PFX + ZORION_SIGN_PFX_PASSWORD ou ZORION_SIGN_THUMBPRINT."
    return
}

if (-not [string]::IsNullOrWhiteSpace($pfx) -and -not (Test-Path -LiteralPath $pfx)) {
    throw "Certificado não encontrado: $pfx"
}

$signtoolPath = $null

$command = Get-Command "signtool.exe" -ErrorAction SilentlyContinue
if ($command) {
    $signtoolPath = $command.Source
}

if (-not $signtoolPath) {
    $kitsRoot = Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
    if (Test-Path -LiteralPath $kitsRoot) {
        $found = Get-ChildItem -LiteralPath $kitsRoot -Filter "signtool.exe" -Recurse -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match "\\x64\\" } |
            Sort-Object FullName -Descending |
            Select-Object -First 1
        if ($found) {
            $signtoolPath = $found.FullName
        }
    }
}

if (-not $signtoolPath) {
    throw "signtool.exe não encontrado. Instale o Windows SDK (Signing Tools)."
}

$signArgs = @(
    "sign",
    "/fd", "SHA256",
    "/td", "SHA256",
    "/tr", $timestampUrl,
    "/d", "ZORION Saúde"
)

if (-not [string]::IsNullOrWhiteSpace($thumbprint)) {
    $signArgs += @("/sha1", $thumbprint, $FilePath)
} else {
    $signArgs += @("/f", $pfx, "/p", $pfxPassword, $FilePath)
}

Write-Host "Assinando: $FilePath"
& $signtoolPath @signArgs
if ($LASTEXITCODE -ne 0) {
    throw "Falha ao assinar $FilePath (signtool exit $LASTEXITCODE)."
}

& $signtoolPath verify /pa /v $FilePath
if ($LASTEXITCODE -ne 0) {
    Write-Warning "Assinatura aplicada, mas a cadeia não foi validada. Verifique o certificado e o timestamp."
}

Write-Host "OK: $FilePath"
