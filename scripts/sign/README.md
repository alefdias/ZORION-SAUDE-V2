# Assinatura de código — Windows

A assinatura autentica os instaladores e reduz o alerta do Windows SmartScreen.
Sem um certificado de code signing confiável, o Windows continuará exibindo
“Editor desconhecido”, mesmo que o arquivo tenha sido assinado com um
certificado autoassinado.

## O que é necessário

- Certificado **OV** ou **EV Code Signing** (PFX/P12) de uma autoridade
  certificadora reconhecida (DigiCert, Sectigo, GlobalSign, Certisign etc.);
- Senha do PFX;
- Windows SDK com `signtool.exe` (o runner `windows-latest` do GitHub já tem).

> Certificado autoassinado serve apenas para teste interno. Ele não é aceito
> pelo SmartScreen e não deve ser usado para distribuição pública.

## Configuração no GitHub Actions

Cadastre os secrets no repositório:

| Secret | Conteúdo |
|---|---|
| `ZORION_SIGN_PFX_BASE64` | PFX convertido para Base64 |
| `ZORION_SIGN_PFX_PASSWORD` | Senha do PFX |
| `ZORION_SIGN_TIMESTAMP_URL` | Opcional. Padrão: `http://timestamp.digicert.com` |

Converter o PFX para Base64 no Windows:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\certs\zorion.pfx")) |
  Set-Clipboard
```

O workflow decodifica o certificado antes do build. O Tauri usa o
`signCommand` configurado em `src-tauri/tauri.conf.json` e assina o executável
principal; depois o workflow assina também os instaladores e os portáteis.

## Build local no Windows

```powershell
$env:ZORION_SIGN_PFX = "C:\certs\zorion.pfx"
$env:ZORION_SIGN_PFX_PASSWORD = "senha-do-pfx"
npm run tauri:build:central
```

Para assinar todos os artefatos já gerados:

```powershell
npm run sign:artifacts:win
```

Ou diretamente:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File scripts/sign/sign-artifacts.ps1 `
  -Path release-artifacts
```

## Usando certificado instalado no repositório do Windows

```powershell
$env:ZORION_SIGN_THUMBPRINT = "THUMBPRINT_SHA1_DO_CERTIFICADO"
```

O script usa `/sha1` em vez de `/f` + senha.

## Verificar

```powershell
Get-AuthenticodeSignature .\Zorion-Central-3.4.0-setup.exe | Format-List
```

Ou:

```powershell
signtool verify /pa /v .\Zorion-Central-3.4.0-setup.exe
```

## Onde o nome do autor aparece

- `bundle.publisher`: **Alef de Araujo Dias**
- `bundle.copyright`: **Copyright © 2026 Alef de Araujo Dias**
- Metadados do executável e dos instaladores MSI/NSIS
- `package.json`, `Cargo.toml` e `LICENSE`

## Limitações

- EV Code Signing em token físico não funciona no GitHub Actions sem HSM/cloud.
  Nesse caso, use Azure Trusted Signing ou assine localmente.
- O certificado e a senha nunca devem ser commitados. O `.gitignore` bloqueia
  `*.pfx`, `*.p12` e `certs/`.
