# ZORION v2 — Arquitetura de Edições

Repositório: `https://github.com/alefdias/ZORION-SAUDE-V2`

Esta pasta é a base da v2 do ZORION. A ideia é ter **um código e um banco**, gerando **executáveis separados por edição**.

## Edições

| Edição | Página inicial | Perfil |
|---|---|---|
| `farmacia` | Dashboard | Farmácia Central + Satélite |
| `rt` | ResponsavelTecnico | Responsabilidade Técnica / Portaria 344 |
| `diretoria` | Dashboard | Somente leitura (indicadores e relatórios) |
| `rh` | RH | Funcionários, usuários, perfis e permissões |
| `carrinho` | CarrinhoParada | Desativado até o módulo ficar pronto |

A edição é definida por `VITE_ZORION_EDITION` no arquivo `.env.<edicao>`.

## Desenvolvimento

```bash
npm install

npm run dev:farmacia
npm run dev:rt
npm run dev:diretoria
npm run dev:rh
```

## Build do frontend

```bash
npm run build:farmacia
npm run build:rt
npm run build:diretoria
npm run build:rh
npm run build:carrinho
```

## Build do executável Tauri

```bash
npm run tauri:build:farmacia
npm run tauri:build:rt
npm run tauri:build:diretoria
npm run tauri:build:rh
# carrinho: não gerar enquanto estiver desativado
```

Cada comando usa um arquivo `src-tauri/tauri.<edicao>.conf.json` e gera um binário com nome próprio.

## GitHub Actions

O workflow `.github/workflows/build-edicoes.yml` compila as quatro edições em paralelo no Windows e publica um Release com:

- instalador `.exe` (NSIS);
- versão portátil `.exe`;
- `.msi`;
- `SHA256SUMS`.

A edição **Carrinho** não entra no build enquanto `enabled: false`.

## Estrutura principal

```text
src/config/editions.js          → definição das edições, páginas e seções
src/lib/EditionContext.jsx      → contexto global da edição
src/pages/RH.jsx                → base do ZORION RH
src-tauri/tauri.<edicao>.conf.json
.env.<edicao>
```

## O que já está funcionando

- Seleção da edição via `VITE_ZORION_EDITION`.
- Menu filtrado por edição e por seção.
- Bloqueio de rota para páginas fora da edição.
- Banner de “somente leitura” na edição Diretoria.
- Base do ZORION RH com:
  - listagem de funcionários;
  - indicadores;
  - busca;
  - cadastro de funcionário com perfil, conselho e módulos;
  - senha provisória e primeiro acesso.

## Próximos passos

1. Criar usuários PostgreSQL por edição:
   - `zorion_farmacia` → leitura/escrita.
   - `zorion_rt` → leitura + auditoria.
   - `zorion_diretoria` → somente SELECT.
   - `zorion_rh` → leitura/escrita de usuários.
2. Alterar a conexão Rust para aceitar `usuário` (hoje está fixo em `postgres`).
3. Criar views para a Diretoria.
4. Completar a matriz de permissões por ação (ver, criar, editar, excluir, aprovar, exportar).
5. Hash de senha (Argon2/bcrypt) e remoção da senha mestre `admin123`.
6. Criar o instalador/CI por edição.

## Observações

- O módulo **Carrinho de Parada** está desativado (`enabled: false`) e não deve ser gerado até estar funcional.
- O RH é o cadastro central. As outras edições apenas consultam esse cadastro.
- A Diretoria deve usar um usuário PostgreSQL **somente leitura** para que a proteção não seja apenas visual.
