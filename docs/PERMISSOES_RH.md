# Permissões do RH — ZORION v2

**Versão:** 3.4.0
**Última atualização:** 28/11/2026

---

## 1. Como o RH decide o acesso

O cadastro do funcionário tem três camadas:

1. **Perfil** — o que a pessoa é.
2. **Módulos** — em quais edições/telas ela entra.
3. **Nível** — `ver`, `operar` ou `gerenciar`.

O RH agora **trava** os módulos permitidos por perfil. Não é mais possível montar
combinações indevidas, como médico com estoque ou auxiliar com prescrição.

---

## 2. Perfis ativos

### Administrador
- **Módulos:** todos os ativos.
- **Nível:** gerenciar.
- **Faz:** configuração geral, RH e todas as edições.
- **Não faz:** nada é bloqueado.

### Gestor
- **Módulos:** RH.
- **Nível:** gerenciar.
- **Faz:** cadastro de funcionários, equipes, escalas, indicadores e organização do RH.
- **Não faz:** prescrever, dispensar ou mexer em estoque.

### Coordenador
- **Módulos:** RH.
- **Nível:** operar (escalas).
- **Faz:** monta e edita escalas, define plantões e consulta a equipe.
- **Não faz:** criar/editar funcionários ou alterar permissões.

### Farmacêutico
- **Módulos:** Farmácia Central, Farmácia Satélite, Pacientes/Medicação.
- **Nível:** gerenciar.
- **Faz:** recebe prescrição, define ciclo 8/15/personalizado, complementa,
  separa, dispensa, gerencia estoque, pedidos, inventário e relatórios.
- **Não faz:** prescrever, alterar dose, suspender prescrição ou gerenciar usuários.

### Auxiliar de Farmácia
- **Módulos:** Farmácia Central, Farmácia Satélite, Pacientes/Medicação.
- **Nível:** ver ou operar.
- **Faz:** separa, confere, dispensa, inventário e movimentações sob supervisão.
- **Não faz:** prescrever, alterar prescrição, definir ciclo sozinho ou gerenciar usuários.

### Médico
- **Módulos:** somente Médico.
- **Nível:** operar.
- **Faz:** prescreve, altera, suspende, reativa, evolui, solicita exames, registra
  alergias/documentos e imprime receita.
- **Não faz:** estoque, lote, entrada, saída, ciclo, dispensação ou usuários.

### Responsável Técnico (RT)
- **Módulos:** somente RT.
- **Nível:** gerenciar.
- **Faz:** auditoria, Portaria 344, compras, estoque, cadastros, empréstimos e vencimentos.
- **Não faz:** prescrever ou dispensar como farmácia.

### RH
- **Módulos:** somente RH.
- **Nível:** gerenciar.
- **Faz:** cadastra funcionários, perfis, módulos, conselhos, turnos e senhas.
- **Não faz:** ações clínicas ou de estoque.

### Diretoria
- **Módulos:** somente Diretoria.
- **Nível:** ver.
- **Faz:** consulta indicadores e relatórios.
- **Não faz:** qualquer escrita.

### Recepcionista
- **Módulos:** somente Recepção.
- **Nível:** operar.
- **Faz:** admissão, alta, cadastro de pacientes, mapa de leitos e visitas.
- **Não faz:** prescrever, prontuário clínico, estoque ou usuários.

### Enfermeiro
- **Módulos:** somente Enfermagem.
- **Nível:** gerenciar.
- **Faz:** checagem, sinais vitais, balanço, prescrição de cuidados, anotações,
  passagem de plantão e supervisão da equipe.
- **Não faz:** prescrever medicamentos, mexer em estoque ou usuários.

### Técnico de Enfermagem
- **Módulos:** somente Enfermagem.
- **Nível:** operar.
- **Faz:** checagem beira-leito, sinais vitais, balanço, realização de cuidados e
  anotações.
- **Não faz:** prescrever cuidados, prescrever medicamentos, estoque ou usuários.

### Terapeuta Ocupacional
- **Módulos:** somente Terapia Ocupacional.
- **Nível:** gerenciar.
- **Faz:** avaliação ocupacional, plano, metas, atendimentos, grupos, visitas,
  adaptações e alta.
- **Não faz:** prescrever medicamentos, estoque ou usuários.

### Coordenador de TO
- **Módulos:** somente Terapia Ocupacional.
- **Nível:** gerenciar.
- **Faz:** coordenação da equipe, agenda, metas e indicadores.
- **Não faz:** prescrever, estoque ou usuários.

---

## 3. Perfis adiados

Nenhum perfil ativo está adiado no momento. O Carrinho de Parada permanece
desativado até o módulo estar funcional.

---

## 4. Regras aplicadas pelo RH

1. Médico só recebe o módulo Médico.
2. Farmacêutico e auxiliar só recebem Central, Satélite e Pacientes/Medicação.
3. Auxiliar não recebe nível `gerenciar`.
4. Diretoria só recebe `ver`.
5. Médico só recebe `operar`.
6. Enfermeiro e técnico recebem somente Enfermagem; recepção somente Recepção.
7. O Carrinho permanece desativado e não é liberado pelo RH.
8. CRM, CRF e COREN são validados conforme o perfil.
9. Módulos ainda não implementados aparecem como **“Em breve — sem acesso”**.
10. O sistema não deixa selecionar módulo incompatível com o perfil.

---

## 5. O que ainda falta para o nível valer nas ações

O RH grava `ver`, `operar` e `gerenciar`, mas a aplicação ainda **não bloqueia
cada botão por nível**. Hoje o bloqueio efetivo é por **perfil + módulo**.

Para aplicar o nível em cada ação, será necessário, módulo a módulo:

- esconder/desabilitar botões de escrita quando o nível for `ver`;
- bloquear exclusões e configurações quando o nível for `operar`;
- liberar exclusões e configurações apenas para `gerenciar`;
- validar também no backend/PostgreSQL, não só na tela.

Isso deve ser feito depois, junto com a revisão de permissões de cada módulo.

---

## 6. Combinações permitidas

| Perfil | Central | Satélite | Pacientes/Medicação | Médico | RT | RH | Diretoria | Recepção | Enfermagem | Terapia Ocupacional |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Administrador | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Gestor | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Coordenador | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Farmacêutico | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Auxiliar de Farmácia | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Médico | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| RT | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| RH | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Diretoria | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Enfermeiro | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Técnico de Enfermagem | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Recepcionista | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Terapeuta Ocupacional | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Coordenador de TO | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
