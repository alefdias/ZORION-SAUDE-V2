# Assinatura dos instaladores — ZORION Saúde

**Autor/publisher:** Alef de Araujo Dias  
**Copyright:** © 2026 Alef de Araujo Dias

## Situação

O projeto está configurado para assinar os executáveis e instaladores no build
do Tauri e no GitHub Actions. A assinatura criptográfica só é aplicada quando
existe um certificado de Code Signing configurado.

Sem certificado, os arquivos são gerados **sem assinatura** e o Windows mostra
“Editor desconhecido”.

## Onde a assinatura entra

1. O Tauri chama `scripts/sign/sign-windows.ps1` via
   `src-tauri/tauri.conf.json` (`bundle.windows.signCommand`).
2. O workflow do GitHub Actions prepara o PFX a partir do secret
   `ZORION_SIGN_PFX_BASE64`.
3. Depois do build, `scripts/sign/sign-artifacts.ps1` assina também os
   instaladores MSI/NSIS e os portáteis.
4. O Release publica os arquivos assinados e os checksums SHA-256.

## Configuração no GitHub

Cadastre em **Settings → Secrets and variables → Actions**:

| Secret | Conteúdo |
|---|---|
| `ZORION_SIGN_PFX_BASE64` | PFX em Base64 |
| `ZORION_SIGN_PFX_PASSWORD` | Senha do PFX |
| `ZORION_SIGN_TIMESTAMP_URL` | Opcional. Padrão: `http://timestamp.digicert.com` |
| `ZORION_SIGN_THUMBPRINT` | Alternativa: thumbprint SHA-1 do certificado no repositório Windows |

Converter PFX para Base64 no Windows:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\certs\zorion.pfx")) |
  Set-Clipboard
```

## Build local

```powershell
$env:ZORION_SIGN_PFX = "C:\certs\zorion.pfx"
$env:ZORION_SIGN_PFX_PASSWORD = "senha"
npm run tauri:build:central
```

Assinar artefatos já gerados:

```powershell
npm run sign:artifacts:win
```

## Verificar

```powershell
Get-AuthenticodeSignature .\Zorion-Central-3.4.0-setup.exe | Format-List
signtool verify /pa /v .\Zorion-Central-3.4.0-setup.exe
```

## Certificado

Para distribuição pública é necessário um certificado **OV** ou **EV Code
Signing** de uma autoridade certificadora reconhecida. Certificado autoassinado
não remove o alerta do SmartScreen.

Guia técnico completo: [`scripts/sign/README.md`](../scripts/sign/README.md).
