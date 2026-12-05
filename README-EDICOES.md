# ZORION v2 — Arquitetura de Edições

> Status atual dos módulos: `docs/STATUS_MODULOS.md`.
> Somente a **Farmácia Central** está finalizada; as demais edições estão em construção.
> RH completo (funcionários, equipes e escalas): `docs/RH_COMPLETO.md`.
> Enfermagem (checagem, sinais, balanço, cuidados e plantão): `docs/ENFERMAGEM.md`.
> Terapia Ocupacional (implementação inicial): `docs/MODULO_TERAPIA_OCUPACIONAL.md`.
> Serviço Social (implementação inicial): `docs/MODULO_SERVICO_SOCIAL.md`.
> NIR (Núcleo Interno de Regulação): `docs/MODULO_NIR.md`.

Repositório: `https://github.com/alefdias/ZORION-SAUDE-V2`

Um código, um banco, **treze executáveis** separados.

## Edições

| Edição | Página inicial | Perfil |
|---|---|---|
| `central` | Dashboard | Farmácia Central |
| `satelite` | Satelite | Farmácia Satélite |
| `rt` | ResponsavelTecnico | Responsabilidade Técnica / Portaria 344 |
| `diretoria` | Dashboard | Somente leitura |
| `rh` | RH | Funcionários, usuários e permissões |
| `medico` | Medico | Prescrição, prontuário e acompanhamento clínico |
| `recepcao` | Recepcao | Admissão, alta, leitos, pacientes e visitas |
| `enfermagem` | Enfermagem | Checagem, sinais vitais, balanço, cuidados e plantão |
| `terapia_ocupacional` | Terapia Ocupacional | Avaliação, plano, metas, atendimentos e alta |
| `servico_social` | ServicoSocial | Estudo social, atendimentos, visitas, benefícios e alta |
| `nir` | NIR | Núcleo Interno de Regulação: leitos, fila, transferências e altas |
| `sentinela` | Sentinela | Painel TV de segurança do paciente e alertas em tempo real |
| `etiquetadora` | Etiquetadora | Codificação unitizada e etiquetas HL7 ao tracker |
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
npm run tauri:dev:medico
npm run tauri:dev:recepcao
npm run tauri:dev:enfermagem
npm run tauri:dev:to
npm run tauri:dev:ss
npm run tauri:dev:nir
npm run tauri:dev:sentinela
npm run tauri:dev:etiquetadora
```

Ou pelo atalho:

```bash
/home/alef/zorion-v2-dev.sh central
/home/alef/zorion-v2-dev.sh satelite
/home/alef/zorion-v2-dev.sh rt
/home/alef/zorion-v2-dev.sh diretoria
/home/alef/zorion-v2-dev.sh rh
/home/alef/zorion-v2-dev.sh medico
/home/alef/zorion-v2-dev.sh recepcao
/home/alef/zorion-v2-dev.sh enfermagem
/home/alef/zorion-v2-dev.sh to
/home/alef/zorion-v2-dev.sh ss
/home/alef/zorion-v2-dev.sh nir
/home/alef/zorion-v2-dev.sh sentinela
/home/alef/zorion-v2-dev.sh etiquetadora
```

> `tauri:dev` já inicia o Vite. Não rode `npm run dev:<edicao>` ao mesmo tempo.

## Banco — Módulo Médico

Depois de criar os usuários por edição, aplique a migração do módulo médico:

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_28_modulo_medico.sql
```

A migração cria `PrescricaoCiclo`, `PrescricaoEvento`, as colunas clínicas e os grants
do usuário `zorion_medico`. Ela é idempotente.

## Banco — RH e escalas

Depois da migração médica, aplique a migração do RH:

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_29_rh_escalas.sql
```

Ela adiciona matrícula, equipe, vínculo, admissão, carga horária, situação, gestor,
coordenador e as tabelas `Escala` e `EscalaItem`.

Testes do RH:

```bash
npm run test:rh
```

## Banco — Enfermagem

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_29_enfermagem.sql
```

Ela cria o usuário `zorion_enfermagem`, libera as tabelas assistenciais de
enfermagem e bloqueia estoque, prescrição médica e usuários.

## Banco — Terapia Ocupacional

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_30_terapia_ocupacional.sql
```

Ela cria as tabelas de TO, o usuário `zorion_to`, o campo CREFITO e os grants.

## Banco — Serviço Social

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_30_servico_social.sql
```

Ela cria as tabelas `SS*`, o usuário `zorion_ss`, o campo CRESS e os grants.

Verificação: `database/security/verificar_permissoes_ss.sql`.

## Banco — Separação do Carrinho

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_29_carrinho_divisao.sql
```

Ela completa as colunas das tabelas do Carrinho, cria índices e ajusta as
permissões:

- Satélite → escrita na parte Farmácia;
- Enfermagem → somente leitura da estrutura;
- Central e RT → leitura.

## Banco — Recepção

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_29_recepcao.sql
```

Ela cria o usuário `zorion_recepcao`, a matrícula da empresa e as permissões de
pacientes e visitas.

## Portas

| Edição | Porta |
|---|---:|
| Central | 5173 |
| Satélite | 5174 |
| RT | 5175 |
| Diretoria | 5176 |
| RH | 5177 |
| Médico | 5178 |
| Carrinho | 5179 |
| Recepção | 5180 |
| Enfermagem | 5181 |
| Terapia Ocupacional | 5182 |
| Serviço Social | 5183 |

## Build do frontend

```bash
npm run build:central
npm run build:satelite
npm run build:rt
npm run build:diretoria
npm run build:rh
npm run build:medico
npm run build:recepcao
npm run build:enfermagem
npm run build:to
npm run build:ss
```

## Build do executável Tauri

```bash
npm run tauri:build:central
npm run tauri:build:satelite
npm run tauri:build:rt
npm run tauri:build:diretoria
npm run tauri:build:rh
npm run tauri:build:medico
npm run tauri:build:recepcao
npm run tauri:build:enfermagem
npm run tauri:build:to
npm run tauri:build:ss
```

Cada comando usa `src-tauri/tauri.<edicao>.conf.json`.

## GitHub Actions

O workflow `.github/workflows/build-edicoes.yml` compila as dez edições no Windows e publica um Release com:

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
   - `zorion_medico` → leitura + prescrição e prontuário (sem estoque).
   - `zorion_recepcao` → leitura + pacientes e visitas (sem clínica/estoque).
   - `zorion_enfermagem` → leitura + checagem, sinais, balanço, cuidados e anotações.
   - `zorion_to` → leitura + avaliações, metas, sessões, grupos e adaptações.
   - `zorion_ss` → leitura + estudo social, atendimentos, visitas, encaminhamentos, benefícios e alta.
   - Script: `database/security/00_criar_usuarios_edicoes.sql`
2. Alterar o Rust para aceitar `usuário` na conexão (já implementado).
3. Criar views para a Diretoria.
4. Completar a matriz de permissões por ação.
5. Hash de senha (Argon2/bcrypt) e remoção da senha mestre `admin123`.
6. Criar o instalador/CI por edição (já iniciado).
