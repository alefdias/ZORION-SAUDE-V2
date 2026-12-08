# ZORION Saúde v2

Sistema integrado de gestão hospitalar psiquiátrica: farmácia central e satélite,
prescrição médica, prontuário, enfermagem, recepção, RH, terapia ocupacional,
responsabilidade técnica e diretoria.

**Autor e titular:** Alef de Araujo Dias

**Versão:** 3.4.0

**Plataforma:** Windows (instalador MSI, NSIS e portátil)

**Stack:** React + Vite + Tailwind + Tauri 2 + Rust + PostgreSQL

---

## Sumário

- [Visão geral](#visão-geral)
- [Módulos](#módulos)
- [Edições e executáveis](#edições-e-executáveis)
- [Requisitos](#requisitos)
- [Desenvolvimento](#desenvolvimento)
- [Banco de dados](#banco-de-dados)
- [Build dos instaladores](#build-dos-instaladores)
- [Assinatura dos instaladores](#assinatura-dos-instaladores)
- [Testes e qualidade](#testes-e-qualidade)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Documentação](#documentação)
- [Segurança](#segurança)
- [Licença e autoria](#licença-e-autoria)

---

## Visão geral

O ZORION é um sistema desktop com banco PostgreSQL compartilhado. Cada perfil
operacional usa uma edição própria, com menu, permissões e executável separados,
mas todos leem e escrevem no mesmo banco.

O foco é a operação de uma clínica/hospital psiquiátrico:

- controlar estoque, lotes, validade e dispensação;
- prescrever e acompanhar o prontuário;
- registrar checagem, sinais vitais, cuidados e plantão;
- admitir, transferir e dar alta ao paciente;
- organizar escalas, funcionários e permissões;
- acompanhar terapia ocupacional;
- emitir relatórios e documentos A4.

> **Status:** a Farmácia Central é o módulo mais maduro. Os demais módulos estão
> funcionais, mas seguem em construção e homologação. O NIR (Núcleo de
> Internação/Recepção pré-internação) ainda não faz parte desta versão. O
> Carrinho de Parada está desativado até concluir a implantação.

---

## Módulos

| Módulo | O que faz |
|---|---|
| **Farmácia Central** | Medicamentos, lotes, entradas, saídas, estoque, validade, inventário e compras |
| **Farmácia Satélite** | Pedidos, transferências, dispensação por leito, devoluções e mapa de dispensação |
| **Médico** | Prescrição, prontuário, evolução, exames, alergias, documentos e receita A4 |
| **Enfermagem** | Checagem beira-leito, sinais vitais, balanço hídrico, cuidados, anotações e passagem de plantão |
| **Recepção** | Admissão, alta, leitos, pacientes e visitantes |
| **RH** | Funcionários, perfis, módulos, conselhos, escalas e permissões |
| **Terapia Ocupacional** | Avaliação, escalas, plano, metas, atendimentos, grupos, visitas, adaptações, anexos e alta |
| **Serviço Social** | Estudo social, atendimentos, visitas, encaminhamentos, benefícios, alta e relatório CRESS |
| **NIR** | Núcleo Interno de Regulação: mapa de leitos, solicitações, fila, transferências, altas, regulação externa e indicadores |
| **Sentinela** | Painel TV de segurança do paciente e alertas em tempo real |
| **Etiquetadora** | Códigos unitizados por medicamento e envio das etiquetas ao tracker HL7 (TCP 21000) |
| **RT** | Responsabilidade técnica, Portaria 344, auditoria e relatórios |
| **Diretoria** | Indicadores e relatórios somente leitura |
| **Carrinho de Parada** | Em implantação; não liberado para produção |

---

## Edições e executáveis

| Edição | Executável | Porta dev | Usuário PostgreSQL |
|---|---|---:|---|
| Central | `zorion-central` | 5173 | `zorion_central` |
| Satélite | `zorion-satelite` | 5174 | `zorion_satelite` |
| RT | `zorion-rt` | 5175 | `zorion_rt` |
| Diretoria | `zorion-diretoria` | 5176 | `zorion_diretoria` |
| RH | `zorion-rh` | 5177 | `zorion_rh` |
| Médico | `zorion-medico` | 5178 | `zorion_medico` |
| Carrinho | `zorion-carrinho` | 5179 | `zorion_carrinho` |
| Recepção | `zorion-recepcao` | 5180 | `zorion_recepcao` |
| Enfermagem | `zorion-enfermagem` | 5181 | `zorion_enfermagem` |
| Terapia Ocupacional | `zorion-to` | 5182 | `zorion_to` |
| Serviço Social | `zorion-ss` | 5183 | `zorion_ss` |
| NIR | `zorion-nir` | 5184 | `zorion_nir` |
| Sentinela | `zorion-sentinela` | 5185 | `zorion_sentinela` |
| Etiquetadora | `zorion-etiquetadora` | 5186 | `zorion_etiquetadora` |

O Carrinho está desativado em `src/config/editions.js` e não entra na matriz de
build do GitHub Actions enquanto não estiver funcional.

---

## Requisitos

### Para rodar em desenvolvimento

- Node.js 20 ou superior
- npm 10 ou superior
- Rust 1.77.2 ou superior
- PostgreSQL 14 ou superior
- Dependências do Tauri para o sistema operacional
  ([guia oficial](https://v2.tauri.app/start/prerequisites/))

### Para gerar instaladores Windows

- Windows 10/11
- Visual Studio Build Tools com C++ e Windows SDK
- Rust com target `x86_64-pc-windows-msvc`
- WebView2 Runtime (o instalador trata a instalação)

---

## Desenvolvimento

Instale as dependências:

```bash
npm install
```

Rode a edição desejada:

```bash
npm run dev:central
npm run dev:satelite
npm run dev:rt
npm run dev:diretoria
npm run dev:rh
npm run dev:medico
npm run dev:recepcao
npm run dev:enfermagem
npm run dev:to
npm run dev:ss
npm run dev:nir
npm run dev:sentinela
npm run dev:etiquetadora
```

Ou use o Tauri com a edição:

```bash
npm run tauri:dev:central
npm run tauri:dev:satelite
npm run tauri:dev:medico
npm run tauri:dev:to
npm run tauri:dev:ss
npm run tauri:dev:nir
npm run tauri:dev:sentinela
npm run tauri:dev:etiquetadora
```

Também existe o atalho:

```bash
/home/alef/zorion-v2-dev.sh central
/home/alef/zorion-v2-dev.sh to
/home/alef/zorion-v2-dev.sh ss
```

> **Linux:** se a janela do Tauri abrir totalmente branca, veja
> [`docs/DESKTOP_LINUX_WEBKIT.md`](docs/DESKTOP_LINUX_WEBKIT.md). A causa mais
> comum no Tauri é o `freezePrototype` quebrando o `d3-color`/`recharts` no boot;
> o compositing do WebKitGTK é a segunda hipótese. No navegador
> (`npm run dev:central`) a interface funciona normalmente.

---

## Banco de dados

O sistema **não cria o banco de produção automaticamente**. O fluxo correto é:

1. Criar o banco no PostgreSQL.
2. Aplicar o schema base.
3. Aplicar as migrações da versão.
4. Criar os usuários por edição.
5. Configurar cada aplicativo com o usuário da sua edição.

### Schema base

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/001_initial_schema.sql
```

### Migrações

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_28_modulo_medico.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_29_rh_escalas.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_29_recepcao.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_29_enfermagem.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_30_terapia_ocupacional.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_30_servico_social.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_11_30_nir.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_12_08_etiquetadora_colunas.sql
```

### Usuários por edição

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/security/00_criar_usuarios_edicoes.sql
```

Antes de executar, troque todas as senhas `TROQUE_SENHA_...`.

### Conferência de permissões

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/security/verificar_permissoes_medico.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/security/verificar_permissoes_to.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/security/verificar_permissoes_ss.sql

psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/security/verificar_permissoes_nir.sql
```

### Backup

```bash
DBNAME=zorion PGHOST=127.0.0.1 PGUSER=postgres PGPASSWORD=... \
  ./scripts/f0/backup.sh /var/backups/zorion
```

Nunca versione a pasta `backups/`: ela contém dados de pacientes.

---

## Build dos instaladores

Build web por edição:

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
npm run build:nir
```

Build Tauri (gera MSI, NSIS e portátil):

```bash
npm run tauri:build:central
npm run tauri:build:satelite
npm run tauri:build:medico
npm run tauri:build:enfermagem
npm run tauri:build:to
npm run tauri:build:ss
npm run tauri:build:nir
```

Os artefatos ficam em:

```text
src-tauri/target/release/bundle/msi/
src-tauri/target/release/bundle/nsis/
src-tauri/target/release/
```

O workflow `.github/workflows/build-edicoes.yml` compila todas as edições ativas
no Windows e publica um Release com:

- instalador NSIS `.exe`;
- instalador MSI `.msi`;
- executável portátil `.exe`;
- checksums SHA-256.

Para disparar manualmente: **Actions → Compilar Edições Windows → Run workflow**.

---

## Assinatura dos instaladores

A assinatura de código é feita com `signtool` e um certificado **PFX** de
Code Signing. O pipeline já está configurado; para assinar de verdade, cadastre
os secrets no GitHub:

| Secret | Conteúdo |
|---|---|
| `ZORION_SIGN_PFX_BASE64` | Certificado PFX convertido para Base64 |
| `ZORION_SIGN_PFX_PASSWORD` | Senha do PFX |
| `ZORION_SIGN_TIMESTAMP_URL` | Opcional; padrão `http://timestamp.digicert.com` |
| `ZORION_SIGN_THUMBPRINT` | Alternativa ao PFX: thumbprint SHA-1 do certificado instalado |

Sem certificado, o build continua e gera instaladores **não assinados**. O
Windows exibirá “Editor desconhecido”.

O nome do autor já está configurado como publisher:

- **Publisher:** Alef de Araujo Dias
- **Copyright:** Copyright © 2026 Alef de Araujo Dias

Guia completo: [`scripts/sign/README.md`](scripts/sign/README.md).

> Um certificado autoassinado serve para teste, mas não é confiável para
> distribuição pública. Para produção, use um certificado OV/EV de uma AC
> reconhecida ou Azure Trusted Signing.

---

## Testes e qualidade

```bash
npm run lint
npm run typecheck
npm run test:medico
npm run test:rh
npm run test:enfermagem
```

Verificações atuais:

- build das 10 edições;
- `cargo check`;
- testes de utilitários médicos, escalas e enfermagem;
- ESLint sem avisos no código-fonte;
- auditoria de dependências de produção.

> O `typecheck` usa `checkJs: false`; ele valida a configuração, não os tipos do
> código JavaScript. A tipagem forte é uma evolução planejada.

---

## Estrutura do projeto

```text
.
├── database/
│   ├── 001_initial_schema.sql
│   ├── migrations/
│   └── security/
├── docs/
│   ├── MODULO_MEDICO_V2.md
│   ├── MODULO_TERAPIA_OCUPACIONAL.md
│   ├── MODULO_SERVICO_SOCIAL.md
│   ├── PERMISSOES_RH.md
│   ├── STATUS_MODULOS.md
│   └── pops/
├── scripts/
│   ├── f0/            # backup, restore, integridade
│   └── sign/          # assinatura Windows
├── src/
│   ├── api/
│   ├── components/
│   ├── config/
│   ├── lib/
│   ├── pages/
│   └── utils/
├── src-tauri/
│   ├── src/
│   ├── capabilities/
│   └── tauri.*.conf.json
├── .github/workflows/
├── package.json
└── README.md
```

---

## Documentação

- [`README-EDICOES.md`](README-EDICOES.md) — edições, portas, scripts e migrações.
- [`docs/STATUS_MODULOS.md`](docs/STATUS_MODULOS.md) — status de cada módulo.
- [`docs/PERMISSOES_RH.md`](docs/PERMISSOES_RH.md) — perfis e permissões.
- [`docs/MODULO_MEDICO_V2.md`](docs/MODULO_MEDICO_V2.md) — módulo médico.
- [`docs/MODULO_TERAPIA_OCUPACIONAL.md`](docs/MODULO_TERAPIA_OCUPACIONAL.md) — módulo TO.
- [`docs/MODULO_SERVICO_SOCIAL.md`](docs/MODULO_SERVICO_SOCIAL.md) — módulo Serviço Social.
- [`docs/MODULO_NIR.md`](docs/MODULO_NIR.md) — módulo NIR (Núcleo Interno de Regulação).
- [`docs/RH_COMPLETO.md`](docs/RH_COMPLETO.md) — RH, escalas e conselhos.
- [`docs/pops/`](docs/pops/) — procedimentos operacionais padrão.
- [`database/security/README.md`](database/security/README.md) — segurança do banco.

---

## Segurança

- Cada edição deve usar o seu usuário PostgreSQL; **nunca use `postgres` em
  produção**.
- O PostgreSQL não deve ficar exposto à internet. Use rede isolada, firewall ou
  VPN.
- Faça backup antes de qualquer migração.
- Restrinja o acesso físico às máquinas que guardam credenciais.
- A conexão atual com o banco é direta. TLS e um serviço de autenticação
  centralizado são evoluções recomendadas para produção.
- Não versione certificados, backups, dumps ou arquivos `.env` com senhas.

---

## Licença e autoria

**Copyright © 2026 Alef de Araujo Dias. Todos os direitos reservados.**

Este software é proprietário. O código-fonte, a documentação, a identidade
visual e os instaladores não podem ser copiados, redistribuídos, sublicenciados
ou vendidos sem autorização expressa e por escrito do autor.

Consulte [`LICENSE`](LICENSE).

**Autor:** Alef de Araujo Dias

**Projeto:** ZORION Saúde v2

**Repositório:** https://github.com/alefdias/ZORION-SAUDE-V2
