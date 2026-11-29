# RH Completo — ZORION v2

**Versão:** 3.3.0
**Data:** 29/11/2026
**Status do módulo:** 🚧 Em construção (funcionalidades principais implementadas)

---

## 1. Objetivo

O RH centraliza:

- cadastro de funcionários;
- perfis e permissões;
- equipes de trabalho;
- gestores e coordenadores;
- escalas de plantão;
- vínculo, matrícula, admissão e situação;
- conselhos profissionais;
- acesso por módulo e nível.

---

## 2. Perfis

### Perfis ativos

| Perfil | Equipe | Módulo | Nível |
|---|---|---|---|
| Administrador | Administrativo | todos | gerenciar |
| Gestor | Administrativo | RH | gerenciar |
| Coordenador | Administrativo | RH | operar (escalas) |
| Farmacêutico | Farmácia | Central, Satélite, Pacientes/Medicação | gerenciar |
| Auxiliar de Farmácia | Farmácia | Central, Satélite, Pacientes/Medicação | ver/operar |
| Médico | Médica | Médico | operar |
| RT | Farmácia | RT | gerenciar |
| RH | Administrativo | RH | gerenciar |
| Diretoria | Administrativo | Diretoria | ver |
| Recepcionista | Administrativo | Recepção | operar |
| Enfermeiro | Enfermagem | Enfermagem | gerenciar |
| Técnico de Enfermagem | Enfermagem | Enfermagem | operar |
| Terapeuta Ocupacional | Terapia Ocupacional | Terapia Ocupacional | gerenciar |
| Coordenador de TO | Terapia Ocupacional | Terapia Ocupacional | gerenciar |

### Perfis adiados

Nenhum perfil ativo está adiado. O Carrinho de Parada permanece desativado até o
módulo estar funcional.

---

## 3. Cadastro de funcionário

Campos:

- nome;
- login (pode ser usuário ou matrícula);
- senha provisória;
- perfil;
- CRM / CRF / COREN conforme o perfil;
- UF do conselho;
- setor / ala;
- turno;
- matrícula do funcionário;
- matrícula da empresa;
- vínculo: CLT, PJ, Estágio, Temporário ou Autônomo;
- data de admissão;
- carga horária: 20h, 30h, 36h, 40h, 44h ou 12x36;
- situação: Ativo, Férias, Afastado ou Desligado;
- gestor;
- coordenador;
- observações do RH;
- módulos de acesso;
- permissões por módulo.

### Regras

- CRM obrigatório para médico.
- CRF obrigatório para farmacêutico e RT.
- COREN obrigatório para enfermeiro e técnico.
- Módulos são travados por perfil.
- Auxiliar não recebe `gerenciar`.
- Diretoria só recebe `ver`.
- Médico só recebe `operar`.
- Perfis adiados salvam com `modulos = []`.

---

## 4. Equipes

As escalas são organizadas por equipe:

| Equipe | Perfis |
|---|---|
| Enfermagem | Enfermeiro + Técnico de Enfermagem |
| Farmácia | Farmacêutico + Auxiliar de Farmácia + RT |
| Médica | Médicos |
| Administrativo | Gestor, Coordenador, RH, Diretoria e Recepção |

Regras principais:

- **Enfermeiro escala junto com técnicos.**
- **Farmacêutico escala junto com auxiliares.**
- O sistema filtra automaticamente os funcionários pela equipe escolhida.

---

## 5. Escalas

### Criação

A escala tem:

- nome;
- equipe;
- setor / ala;
- data inicial;
- data final;
- turno padrão;
- status: Rascunho, Publicada, Encerrada ou Cancelada;
- observações;
- funcionários selecionados;
- plantão por funcionário e por dia.

### Turnos

| Turno | Horário |
|---|---|
| Manhã | 07:00–13:00 |
| Tarde | 13:00–19:00 |
| Noite | 19:00–07:00 |
| Diurno | 07:00–19:00 |
| Folga | — |

### Funcionamento

1. Escolha a equipe.
2. Defina o período (máximo de 31 dias).
3. Selecione os funcionários.
4. O sistema preenche dias úteis com o turno padrão e fins de semana como folga.
5. Ajuste cada dia individualmente.
6. Salve a escala.

### Conflitos

O sistema bloqueia:

- o mesmo funcionário em duas escalas no mesmo dia;
- período final anterior ao inicial;
- período maior que 31 dias;
- escala sem funcionário;
- escala sem nenhum plantão.

### Impressão

A escala pode ser impressa em tabela:

- funcionários nas linhas;
- dias nas colunas;
- turno em cada célula;
- cabeçalho com equipe, período e setor.

---

## 6. Gestor e coordenador

### Gestor
- gerencia funcionários;
- gerencia escalas;
- organiza equipes;
- consulta indicadores.

### Coordenador
- acessa o RH;
- monta e edita escalas;
- consulta a equipe;
- **não** cria/edita funcionários;
- **não** altera permissões.

---

## 7. Banco de dados

### Novas colunas em `Usuario`

- `matricula`
- `equipe`
- `tipo_vinculo`
- `data_admissao`
- `data_desligamento`
- `status_funcionario`
- `carga_horaria`
- `gestor_id`
- `coordenador_id`
- `observacoes_rh`

### Novas tabelas

#### `Escala`

- `id`
- `nome`
- `equipe`
- `setor`
- `data_inicio`
- `data_fim`
- `turno_padrao`
- `status`
- `observacoes`
- `criado_por_id`
- `criado_por_nome`
- `created_at`
- `deleted_at`

#### `EscalaItem`

- `id`
- `escala_id`
- `funcionario_id`
- `funcionario_nome`
- `data`
- `turno`
- `hora_inicio`
- `hora_fim`
- `funcao`
- `status`
- `observacoes`
- `created_at`
- `deleted_at`

### Índices

- período por equipe;
- itens por escala e data;
- itens por funcionário e data;
- unicidade de funcionário/dia dentro da escala.

### Migração

```bash
psql -h IP -U postgres -d BANCO \
  -f database/migrations/2026_11_29_rh_escalas.sql
```

---

## 8. Telas do RH

### Funcionários
- busca;
- indicadores;
- tabela com nome, login, perfil, conselho, setor/equipe, módulos e situação;
- cadastro e edição;
- desativação.

### Escalas
- indicadores de escalas e plantões;
- busca e filtro por equipe;
- lista de escalas;
- criação e edição;
- seleção de funcionários;
- grade de plantões por dia;
- detecção de conflito;
- impressão;
- exclusão.

---

## 9. Testes

```bash
npm run test:rh
```

Cobrem:

- equipe por perfil;
- filtro por equipe;
- datas do período;
- turnos;
- chave de escala;
- conflito no mesmo dia;
- conflito na mesma escala;
- folga e item cancelado;
- resumo da escala.

---

## 10. O que falta

- aplicar o nível `ver/operar/gerenciar` botão a botão;
- validar permissões no backend;
- histórico/auditoria de alterações de escala;
- banco de horas e ponto;
- férias e ausências;
- relatório mensal de horas;
- exportação PDF/Excel;
- homologação com a equipe real;
- treinamento dos gestores e coordenadores.

---

## 11. Regra de status

O módulo RH permanece **EM CONSTRUÇÃO** até:

- homologação com dados reais;
- testes de permissão;
- validação das escalas;
- treinamento;
- aceite formal.
