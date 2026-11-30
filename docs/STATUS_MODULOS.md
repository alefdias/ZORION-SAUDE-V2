# ZORION v2 — Status dos Módulos

**Versão do projeto:** 3.5.0
**Data:** 30/11/2026
**Regra deste documento:** somente a **Farmácia Central** está **FINALIZADA**. Todos os demais módulos estão **EM CONSTRUÇÃO**.

---

## 1. Visão geral

O ZORION v2 é um sistema único com:

- **um código-fonte**;
- **um banco PostgreSQL**;
- **executáveis separados por edição**;
- **permissões por perfil, módulo e nível**;
- **mesmo cadastro de funcionários** para todas as edições.

Cada edição é definida por:

- `VITE_ZORION_EDITION`;
- arquivo `.env.<edicao>`;
- configuração `src-tauri/tauri.<edicao>.conf.json`;
- porta própria de desenvolvimento;
- conjunto de páginas liberadas;
- usuário PostgreSQL próprio.

---

## 2. Painel de status

| Edição | Módulo | Status | Executável | Porta |
|---|---|---|---|---|
| Central | Farmácia Central | ✅ **FINALIZADO** | `zorion-central` | 5173 |
| Satélite | Farmácia Satélite | 🚧 Em construção | `zorion-satelite` | 5174 |
| RT | Responsabilidade Técnica | 🚧 Em construção | `zorion-rt` | 5175 |
| Diretoria | Painel Executivo | 🚧 Em construção | `zorion-diretoria` | 5176 |
| RH | Recursos Humanos | 🚧 Em construção | `zorion-rh` | 5177 |
| Médico | Prescrição e Prontuário | 🚧 Em construção | `zorion-medico` | 5178 |
| Carrinho | Carrinho de Parada | 🚧 Em construção (desativado) | `zorion-carrinho` | 5179 |
| Enfermagem | Assistência de Enfermagem | 🚧 Em construção | `zorion-enfermagem` | 5181 |
| Terapia Ocupacional | Avaliação e reabilitação | 🚧 Em construção | `zorion-to` | 5182 |
| Serviço Social | Proteção e direitos sociais | 🚧 Em construção | `zorion-ss` | 5183 |
| Recepção | Admissão, alta e leitos | 🚧 Em construção | `zorion-recepcao` | 5180 |

> **Somente a Farmácia Central está finalizada.** Os módulos abaixo têm funcionalidades implementadas, mas ainda não são considerados concluídos.

---

## 3. Arquitetura de edições

| Edição | `id` | `moduleKey` | Página inicial | `dbUser` |
|---|---|---|---|---|
| Central | `central` | `estoque_farmacia` | `Dashboard` | `zorion_central` |
| Satélite | `satelite` | `farmacia_satelite` | `Satelite` | `zorion_satelite` |
| RT | `rt` | `responsavel_tecnico` | `ResponsavelTecnico` | `zorion_rt` |
| Diretoria | `diretoria` | `diretoria` | `Diretoria` | `zorion_diretoria` |
| RH | `rh` | `rh` | `RH` | `zorion_rh` |
| Médico | `medico` | `medico` | `Medico` | `zorion_medico` |
| Recepção | `recepcao` | `recepcao` | `Recepcao` | `zorion_recepcao` |
| Enfermagem | `enfermagem` | `enfermagem` | `Enfermagem` | `zorion_enfermagem` |
| Terapia Ocupacional | `terapia_ocupacional` | `terapia_ocupacional` | `TerapiaOcupacional` | `zorion_to` |
| Serviço Social | `servico_social` | `servico_social` | `ServicoSocial` | `zorion_ss` |
| Carrinho | `carrinho` | `carrinho_parada` | `CarrinhoParada` | `zorion_carrinho` |

O Carrinho está com `enabled: false` e não entra no build de release.

---

## 4. Farmácia Central — ✅ FINALIZADO

### Páginas
- Dashboard
- Medicamentos
- Movimentações
- Entradas
- Estoque
- Central de Vencimentos

### O que está pronto
- cadastro e consulta de medicamentos;
- controle de estoque central;
- entradas de medicamentos;
- movimentações de estoque;
- consulta de validades e vencimentos;
- dashboard gerencial da farmácia central;
- navegação e layout próprios da edição;
- permissões de leitura e escrita para `zorion_central`;
- build e executável da edição.

### Status
**Finalizado e liberado para uso.**

---

## 5. Farmácia Satélite — 🚧 EM CONSTRUÇÃO

### Páginas
- Painel
- Sazonalidade
- Pacientes / Medicação
- Movimentações
- Estoque Satélite
- Balanço / Inventário
- Passagem de Plantão
- Livro de Registro / Portaria 344
- Mapa de Dispensação
- Adiantamento
- Carrinho de Parada — parte Farmácia

### O que já foi feito
- cadastro e gestão de pacientes internados;
- leitura de prescrições médicas;
- prescrições em modo **somente leitura** na Farmácia;
- programação de ciclo de **8 dias**, **15 dias** e **personalizado**;
- complemento de ciclo;
- cálculo de quantidade por dose diária × dias;
- separação por FEFO;
- baixa de estoque;
- atualização de cobertura do paciente;
- registro dos ciclos dispensados;
- controle de estoque da satélite;
- inventário e balanço;
- Portaria 344 e mapa de dispensação;
- notificações para o médico;
- **Carrinho de Parada — parte Farmácia** movida para dentro da Satélite;
- padronização, estoque central/físico, movimentações e reposição do carrinho.

### O que falta
- homologação completa do fluxo de ciclo com banco real;
- revisão das telas de inventário e balanço;
- testes de concorrência na dispensação;
- integração definitiva com o módulo de enfermagem;
- revisão de relatórios e impressões;
- validação com a rotina real da farmácia.

### Regra principal
A Satélite **não prescreve**. Ela apenas:
- lê a prescrição;
- define o ciclo;
- complementa a cobertura;
- separa;
- dispensa;
- dá baixa no estoque.

---

## 6. RT — Responsabilidade Técnica — 🚧 EM CONSTRUÇÃO

### Páginas
- Dashboard RT
- Portaria 344
- Vencimentos e Perdas
- Compras (MMC)
- Estoque Central
- Estoque Satélite
- Balanço Satélite
- Mapa de Dispensação
- Cadastros
- Empréstimos
- Configurações

### O que já foi feito
- dashboard de responsabilidade técnica;
- acesso ao livro de registro e Portaria 344;
- consulta de vencimentos e perdas;
- compras e mapa de compras;
- visão de estoque central e satélite;
- inventário da satélite;
- cadastros de apoio;
- empréstimos;
- configurações;
- permissões de leitura e escrita específicas para `zorion_rt`.

### O que falta
- homologação das rotinas de auditoria;
- revisão dos relatórios de perdas;
- testes de permissão;
- validação dos fluxos de compras e empréstimos;
- ajustes finais de usabilidade.

---

## 7. Diretoria — 🚧 EM CONSTRUÇÃO

### Páginas
- Painel da Diretoria

### O que já foi feito
- edição separada e somente leitura;
- dashboard executivo inicial;
- usuário PostgreSQL `zorion_diretoria` com **somente SELECT**;
- restrição de escrita por permissão.

### O que falta
- indicadores consolidados;
- relatórios gerenciais;
- filtros por período, unidade e módulo;
- exportação;
- validação dos números com a operação real.

---

## 8. RH — 🚧 EM CONSTRUÇÃO

### O que já foi feito
- cadastro de funcionários;
- edição e desativação;
- login e senha provisória;
- primeiro acesso com troca de senha;
- perfis;
- módulos de acesso;
- níveis `ver`, `operar` e `gerenciar`;
- validação de CRM, CRF e COREN;
- busca e filtros;
- indicadores de funcionários;
- **travamento de módulos por perfil**;
- **perfis adiados sem módulo**;
- separação entre perfis ativos e “em breve”;
- bloqueio de módulos ainda não implementados;
- mensagem de acesso bloqueado no login;
- matrícula, vínculo, admissão, carga horária e situação do funcionário;
- gestor e coordenador vinculados ao funcionário;
- equipes de Enfermagem, Farmácia, Médica, Serviço Social e Administrativo;
- cadastro de gestor e coordenador;
- escalas de trabalho por equipe;
- turnos Manhã, Tarde, Noite e Diurno;
- escala de até 31 dias;
- seleção de funcionários por equipe;
- grade de plantões por dia;
- bloqueio de conflito no mesmo dia;
- impressão de escala;
- testes unitários das regras de escala;
- perfil Coordenador com acesso somente a escalas.

### Perfis ativos

| Perfil | Módulos | Nível |
|---|---|---|
| Administrador | todos | gerenciar |
| Gestor | RH | gerenciar |
| Coordenador | RH (escalas) | operar |
| Farmacêutico | Central, Satélite, Pacientes/Medicação | gerenciar |
| Auxiliar de Farmácia | Central, Satélite, Pacientes/Medicação | ver/operar |
| Médico | Médico | operar |
| RT | RT | gerenciar |
| RH | RH | gerenciar |
| Diretoria | Diretoria | ver |
| Enfermeiro | Enfermagem | gerenciar |
| Técnico de Enfermagem | Enfermagem | operar |
| Recepcionista | Recepção | operar |
| Assistente Social | Serviço Social | gerenciar |
| Coordenador de Serviço Social | Serviço Social | gerenciar |

### Perfis adiados
Nenhum perfil ativo está adiado no momento. O Carrinho de Parada permanece
desativado até o módulo estar funcional.

### O que falta
- aplicar o nível `ver/operar/gerenciar` **botão a botão** nas telas;
- validar o nível também no banco/ações;
- auditoria de alterações de permissão;
- revisão da matriz com a direção;
- testes com perfis reais;
- banco de horas, ponto, férias e ausências;
- relatório mensal de horas e exportação;
- homologação das escalas com as equipes.

> O RH já trava **perfil + módulo**. O nível ainda é registrado, mas a aplicação por ação é uma etapa futura.

Documentos complementares: `docs/PERMISSOES_RH.md` e `docs/RH_COMPLETO.md`.

---

## 9. Médico — 🚧 EM CONSTRUÇÃO

### O que já foi feito
- edição Médico com executável próprio;
- login com perfil médico e CRM;
- painel do plantão;
- lista de pacientes;
- prontuário com abas:
  - Resumo
  - Evolução
  - Prescrições
  - Exames
  - Alergias
  - Documentos
  - Dispensação
- criação de prescrição;
- alteração versionada com motivo;
- suspensão e reativação;
- impressão de receita;
- notificações da farmácia;
- alertas de cobertura;
- leitura de ciclos e dispensação;
- tabelas `PrescricaoCiclo` e `PrescricaoEvento`;
- serviço `medicoService`;
- permissões `zorion_medico` sem escrita em estoque;
- testes unitários;
- script de verificação de permissões;
- documentação de homologação e release.

### O que falta
- homologação com banco real;
- testes com as roles PostgreSQL reais;
- testes de concorrência;
- empacotamento Windows;
- publicação da release;
- aplicação do nível de permissão por ação;
- validação clínica com os médicos.

Documentos complementares:
- `docs/MODULO_MEDICO_V2.md`
- `docs/HOMOLOGACAO_MEDICO.md`
- `docs/RELEASE_MEDICO.md`

---

## 10. Carrinho de Parada — 🚧 EM CONSTRUÇÃO (DESATIVADO)

### Situação
A edição standalone foi dividida:

- **Parte Farmácia** → dentro da Farmácia Satélite (`SateliteCarrinho`).
- **Parte Enfermagem** → dentro da Enfermagem (`EnfermagemCarrinho`).

A edição `carrinho` continua `enabled: false` e não entra no build.

### O que falta
- homologar as duas partes dentro das edições de destino;
- migrar os dados operacionais que ainda usam `localStorage`;
- testes de permissão;
- ativar a edição standalone somente se ainda fizer sentido.

---

## 11. Recepção — 🚧 EM CONSTRUÇÃO

### O que já foi feito
- edição `recepcao` com executável próprio;
- login por matrícula, matrícula da empresa ou usuário;
- painel com pacientes ativos, leitos, altas e visitas;
- cadastro e edição de pacientes;
- admissão por ala;
- mapa de leitos por ala com ocupados e livres;
- alta e reinternação;
- transferência de ala/leito;
- registro de entrada de visitantes;
- registro de saída de visitantes;
- usuário PostgreSQL `zorion_recepcao` sem acesso clínico ou estoque.

### O que falta
- homologação com a recepção real;
- histórico de admissões e altas;
- impressão de comprovantes;
- integração com leitos ocupados em tempo real;
- testes de permissão;
- relatórios administrativos.

---

## 11.1 Enfermagem — 🚧 EM CONSTRUÇÃO

### O que já foi feito
- edição `enfermagem` com executável próprio;
- perfis Enfermeiro e Técnico de Enfermagem ativos;
- painel com pendências de medicação, atrasos e alertas;
- lista de pacientes internados;
- checagem de medicação por horário;
- registro de medicação administrada, não administrada ou adiada;
- sinais vitais com alertas automáticos;
- balanço hídrico com entradas, saídas e saldo;
- prescrição de cuidados pelo enfermeiro;
- checagem/realização de cuidados pelo técnico ou enfermeiro;
- anotações e evolução de enfermagem;
- passagem de plantão por ala e turno;
- sinais vitais, balanço, cuidados e anotações visíveis no prontuário médico;
- resumo de enfermagem no prontuário do médico;
- **Carrinho de Parada — parte Enfermagem** movida para dentro da Enfermagem;
- checagem diária de lacre, checagem mensal e abertura em emergência;
- usuário PostgreSQL `zorion_enfermagem` sem estoque, prescrição médica ou usuários.

### O que falta
- homologação com a equipe de enfermagem;
- integração com escalas do RH;
- protocolos assistenciais;
- impressão de passagem de plantão;
- testes de permissão;
- relatórios de produtividade;
- homologação do Carrinho de Parada: parte Farmácia na Satélite e parte Enfermagem na Enfermagem.

---

## 11.2 Terapia Ocupacional — 🚧 EM CONSTRUÇÃO

### O que já foi feito
- edição `terapia_ocupacional` com executável próprio;
- perfis Terapeuta Ocupacional e Coordenador de TO;
- painel, agenda e pacientes;
- encaminhamentos;
- avaliação inicial;
- resultados de escalas;
- plano terapêutico e metas com progresso;
- atendimentos individuais, família, grupo, visita e teleatendimento;
- grupos e sessões;
- visitas domiciliares;
- adaptações e tecnologia assistiva;
- plano de alta;
- anexos e documentos com consentimento;
- impressão do resumo de TO em A4;
- resumo de TO no prontuário médico (somente leitura);
- relatórios e indicadores;
- role PostgreSQL `zorion_to` sem estoque, prescrição ou usuários;
- script `database/security/verificar_permissoes_to.sql`.

### O que falta
- homologação com a equipe de TO;
- upload binário de anexos (hoje só caminho/URL);
- gráficos de evolução;
- testes de permissão com a role real;
- treinamento.

---

## 11.3 Serviço Social — 🚧 EM CONSTRUÇÃO

### O que já foi feito
- edição `servico_social` com executável próprio;
- perfis Assistente Social e Coordenador de Serviço Social;
- cadastro no RH com campo **CRESS** obrigatório;
- equipe de Serviço Social nas escalas;
- painel e pacientes em acompanhamento;
- estudo social com histórico familiar, moradia, renda, rede e parecer;
- atendimentos individuais, familiares, grupos e orientação de direitos;
- visitas domiciliares e institucionais;
- encaminhamentos para CRAS, CREAS, CAPS, INSS, Conselho Tutelar e rede;
- benefícios e direitos sociais;
- alta / desligamento com rede de apoio;
- relatório social A4 com cabeçalho institucional e assinatura CRESS;
- canal de chat `modulo_ss`;
- role PostgreSQL `zorion_ss` sem estoque, prescrição ou usuários;
- script `database/security/verificar_permissoes_ss.sql`.

### O que falta
- homologação com a equipe de Serviço Social;
- validação dos encaminhamentos e da rede local;
- testes de permissão com a role real;
- treinamento.

---

## 12. Banco de dados e segurança

### Usuários PostgreSQL por edição

| Edição | Usuário | Permissão |
|---|---|---|
| Central | `zorion_central` | leitura + escrita operacional |
| Satélite | `zorion_satelite` | leitura + escrita operacional |
| RT | `zorion_rt` | leitura + auditoria/cadastros |
| Diretoria | `zorion_diretoria` | somente SELECT |
| RH | `zorion_rh` | leitura + escrita em `Usuario` |
| Médico | `zorion_medico` | leitura + prescrição/prontuário, sem estoque |
| Recepção | `zorion_recepcao` | leitura + pacientes e visitas, sem clínica/estoque |
| Enfermagem | `zorion_enfermagem` | leitura + checagem, sinais, balanço, cuidados e anotações |
| Terapia Ocupacional | `zorion_to` | leitura + avaliações, metas, sessões, grupos e adaptações |
| Serviço Social | `zorion_ss` | leitura + estudo social, atendimentos, visitas, encaminhamentos, benefícios e alta |
| Carrinho | `zorion_carrinho` | previsto, não criado |

### Scripts
- `database/security/00_criar_usuarios_edicoes.sql`
- `database/security/verificar_permissoes_medico.sql`
- `database/migrations/2026-11-28_rh_usuarios.sql`
- `database/migrations/2026-11-28_usuario_diretoria.sql`
- `database/migrations/2026_11_28_modulo_medico.sql`
- `database/migrations/2026_11_29_rh_escalas.sql`
- `database/migrations/2026_11_29_recepcao.sql`
- `database/migrations/2026_11_29_enfermagem.sql`
- `database/migrations/2026_11_29_carrinho_divisao.sql`
- `database/migrations/2026_11_30_terapia_ocupacional.sql`
- `database/migrations/2026_11_30_servico_social.sql`
- `database/security/verificar_permissoes_ss.sql`

### Regras
- um banco para todas as edições;
- cada edição usa seu usuário;
- médico nunca escreve em estoque, lote, entrada, saída ou usuários;
- Satélite não altera dose, medicamento, horário ou frequência;
- Diretoria não escreve;
- auditoria em ações críticas.

---

## 13. Build, testes e release

### Portas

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

### Comandos

```bash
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
```

### Build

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

### Testes

```bash
npm run test:medico
npm run test:rh
```

### Release
- versão atual: **3.5.0**;
- workflow: `.github/workflows/build-edicoes.yml`;
- dez edições no CI;
- instalador NSIS, portátil e MSI;
- checksums SHA256;
- release publicada no GitHub.

---

## 14. O que falta por módulo

| Módulo | Status | Principal pendência |
|---|---|---|
| Central | ✅ Finalizado | — |
| Satélite | 🚧 Em construção | homologação do ciclo/dispensação |
| RT | 🚧 Em construção | homologação de auditoria e compras |
| Diretoria | 🚧 Em construção | indicadores e relatórios |
| RH | 🚧 Em construção | aplicar nível por ação |
| Médico | 🚧 Em construção | homologação e release |
| Carrinho | 🚧 Em construção | homologar partes na Satélite e Enfermagem |
| Enfermagem | 🚧 Em construção | homologação e protocolos |
| Terapia Ocupacional | 🚧 Em construção | homologação e gráficos |
| Serviço Social | 🚧 Em construção | homologação e rede |
| Recepção | 🚧 Em construção | homologação e relatórios |

---

## 15. Arquivos principais

```text
src/config/editions.js
src/pages.config.js
src/components/layout/navigationConfig.js
src/lib/WelcomeScreen.jsx
src/lib/AppInitializer.jsx
src/Layout.jsx

src/pages/Dashboard.jsx
src/pages/Medicamentos.jsx
src/pages/Movimentacoes.jsx
src/pages/Entradas.jsx
src/pages/Estoque.jsx
src/pages/CentralVencimentos.jsx

src/pages/PacientesMedicao.jsx
src/components/SeparacaoLoteModal.jsx
src/components/AjusteDiasEntregaModal.jsx
src/components/CicloEntregaModal.jsx

src/pages/Medico.jsx
src/components/medico/ProntuarioMedicoModal.jsx
src/api/medicoService.js
src/utils/medicoUtils.js
src/utils/notificacaoUtils.js

src/pages/RH.jsx
src/pages/Diretoria.jsx
src/pages/ResponsavelTecnico.jsx
src/pages/Recepcao.jsx
src/pages/Enfermagem.jsx
src/pages/TerapiaOcupacional.jsx
src/pages/ServicoSocial.jsx
src/pages/CarrinhoParada.jsx
```

---

## 16. Como rodar

```bash
npm install
npm run tauri:dev:central
```

Para outra edição:

```bash
npm run tauri:dev:satelite
npm run tauri:dev:rh
npm run tauri:dev:medico
npm run tauri:dev:recepcao
npm run tauri:dev:enfermagem
npm run tauri:dev:to
npm run tauri:dev:ss
```

---

## 17. Critério para mudar de “Em construção” para “Finalizado”

Um módulo só deve ser marcado como finalizado quando cumprir:

- fluxo principal homologado com dados reais;
- permissões testadas com as roles PostgreSQL;
- telas de erro e exceção validadas;
- relatórios e impressões conferidos;
- backup e rollback definidos;
- build do executável aprovado;
- treinamento ou manual entregue;
- aceite formal da direção/RT.

A Farmácia Central já cumpriu esses critérios. Os demais ainda não.

---

## 18. Resumo executivo

- **Farmácia Central:** ✅ finalizada.
- **Farmácia Satélite:** 🚧 em construção, com ciclo e dispensação implementados.
- **RT:** 🚧 em construção.
- **Diretoria:** 🚧 em construção.
- **RH:** 🚧 em construção, com travamento de perfis e módulos implementado.
- **Médico:** 🚧 em construção, com prescrição e prontuário implementados.
- **Carrinho:** 🚧 em construção e desativado.
- **Enfermagem:** 🚧 em construção, com checagem, sinais, balanço, cuidados e plantão.
- **Terapia Ocupacional:** 🚧 em construção, com avaliação, metas, atendimentos, grupos e alta.
- **Serviço Social:** 🚧 em construção, com estudo social, atendimentos, visitas, encaminhamentos, benefícios e alta.
- **Recepção:** 🚧 em construção, com admissão, alta, leitos e visitas implementados.
