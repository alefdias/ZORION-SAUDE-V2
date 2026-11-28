# ZORION v2 — Arquitetura de Edições

Repositório: `https://github.com/alefdias/ZORION-SAUDE-V2`

Um código, um banco, **cinco executáveis** separados.

## Edições

| Edição | Página inicial | Perfil |
|---|---|---|
| `central` | Dashboard | Farmácia Central |
| `satelite` | Satelite | Farmácia Satélite |
| `rt` | ResponsavelTecnico | Responsabilidade Técnica / Portaria 344 |
| `diretoria` | Dashboard | Somente leitura |
| `rh` | RH | Funcionários, usuários e permissões |
| `carrinho` | CarrinhoParada | Desativado até o módulo ficar pronto |

A edição é definida por `VITE_ZORION_EDITION` no arquivo `.env.<edicao>`.

## Desenvolvimento

```bash
npm install

npm run tauri:dev:central
npm run tauri:dev:satelite
npm run tauri:dev:rt
npm run tauri:dev:diretoria
npm run tauri:dev:rh
```

Ou pelo atalho:

```bash
/home/alef/zorion-v2-dev.sh central
/home/alef/zorion-v2-dev.sh satelite
/home/alef/zorion-v2-dev.sh rt
/home/alef/zorion-v2-dev.sh diretoria
/home/alef/zorion-v2-dev.sh rh
```

> `tauri:dev` já inicia o Vite. Não rode `npm run dev:<edicao>` ao mesmo tempo.

## Portas

| Edição | Porta |
|---|---:|
| Central | 5173 |
| Satélite | 5174 |
| RT | 5175 |
| Diretoria | 5176 |
| RH | 5177 |
| Carrinho | 5178 |

## Build do frontend

```bash
npm run build:central
npm run build:satelite
npm run build:rt
npm run build:diretoria
npm run build:rh
```

## Build do executável Tauri

```bash
npm run tauri:build:central
npm run tauri:build:satelite
npm run tauri:build:rt
npm run tauri:build:diretoria
npm run tauri:build:rh
```

Cada comando usa `src-tauri/tauri.<edicao>.conf.json`.

## GitHub Actions

O workflow `.github/workflows/build-edicoes.yml` compila as cinco edições no Windows e publica um Release com:

- instalador `.exe` (NSIS);
- versão portátil `.exe`;
- `.msi`;
- `SHA256SUMS`.

O **Carrinho** não entra no build enquanto `enabled: false`.

## Próximos passos

1. Criar usuários PostgreSQL por edição:
   - `zorion_central` → leitura/escrita.
   - `zorion_satelite` → leitura/escrita.
   - `zorion_rt` → leitura + auditoria.
   - `zorion_diretoria` → somente SELECT.
   - `zorion_rh` → leitura/escrita de usuários.
   - Script: `database/security/00_criar_usuarios_edicoes.sql`
2. Alterar o Rust para aceitar `usuário` na conexão (já implementado).
3. Criar views para a Diretoria.
4. Completar a matriz de permissões por ação.
5. Hash de senha (Argon2/bcrypt) e remoção da senha mestre `admin123`.
6. Criar o instalador/CI por edição (já iniciado).
