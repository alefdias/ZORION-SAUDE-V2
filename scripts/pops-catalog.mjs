// Catálogo completo de todos os 14 POPs (POP-ZORION-001 a POP-ZORION-014)
// Cobre 100% das abas operacionais de todas as edições do ZORION Saúde v2.

function passo(edition, section, selectedMod, id, hash, titulo, legenda, oQueVe, instrucoes, dica, extra = {}) {
  return { edition, section, selectedMod, id, hash, titulo, legenda, oQueVe, instrucoes, dica, ...extra };
}

export const POPS = [
  // ─── POP-ZORION-001: FARMÁCIA CENTRAL ──────────────────────────────────────
  {
    editionKey: "central",
    codigo: "POP-ZORION-001",
    arquivo: "POP-ZORION-001_Farmacia_Central.pdf",
    titulo: "Operação Completa do Módulo Farmácia Central (Almoxarifado e Distribuição)",
    setor: "Farmácia Central / Almoxarifado",
    versao: "3.5",
    objetivo:
      "Padronizar todas as rotinas da Farmácia Central no ZORION Saúde v2: monitoramento do painel gerencial, cadastro padronizado de medicamentos exclusivamente pelo Catálogo ANVISA, entrada de Notas Fiscais/lotes, atendimento aos pedidos da Satélite, transferências físicas, controle de estoque com Previsão de Ruptura e gestão de vencimentos.",
    responsaveis: "Farmacêuticos da Central, Auxiliares de Almoxarifado e Responsável Técnico (RT).",
    regrasSeguranca: [
      "O cadastro de novos medicamentos é feito exclusivamente a partir do Catálogo ANVISA oficial — não é permitido cadastro manual livre fora da base ANVISA.",
      "Conferir fisicamente lote, validade e quantidade antes de confirmar qualquer entrada de Nota Fiscal.",
      "Priorizar o envio à Satélite dos lotes com vencimento mais próximo (critério FEFO).",
      "Acompanhar semanalmente o alerta de Previsão de Ruptura (CMD 30 dias) e exportar a Lista de Compras (CSV).",
      "Em caso de erro, dúvida ou divergência de cadastro, acionar a equipe pelo botão 'Suporte TI' no topo da tela.",
    ],
    passos: [
      passo(
        "central", "estoque", "estoque_farmacia",
        "cen_dashboard", "#/Dashboard",
        "Passo 1 — Painel Geral da Farmácia Central",
        "Dashboard da Farmácia Central com indicadores em tempo real",
        "Os cartões superiores mostram o total de medicamentos cadastrados, saldo físico total em unidades, entradas e saídas do mês. Logo abaixo aparecem os alertas de estoque mínimo e lotes vencendo, seguidos pelos gráficos de movimentação.",
        [
          "Ao iniciar o expediente, abra o ZORION Central e acesse com seu usuário individual.",
          "Confira os alertas de estoque mínimo, lotes vencendo em 120 dias e lotes vencidos com saldo.",
          "Use os botões rápidos no canto superior direito (Nova Entrada, Ver Estoque e Vencimentos) para acessar as rotinas diárias.",
          "Clique em 'Plantão Hoje' na barra superior sempre que precisar confirmar quem está de plantão na Satélite ou nas Alas.",
        ],
        "Use o atalho Ctrl+K em qualquer tela para localizar e abrir rapidamente qualquer página do sistema."
      ),
      passo(
        "central", "estoque", "estoque_farmacia",
        "cen_medicamentos", "#/Medicamentos",
        "Passo 2 — Catálogo ANVISA e Gestão de Medicamentos",
        "Tela de Medicamentos com busca, edição e inclusão exclusiva pelo Catálogo ANVISA oficial",
        "Exibe a lista de medicamentos padronizados do hospital com código, nome, concentração, apresentação, selos MAV (Medicamento de Alta Vigilância) e Portaria 344. Novos itens são adicionados exclusivamente a partir do Catálogo ANVISA oficial para eliminar erros de digitação e cadastros duplicados.",
        [
          "No menu lateral esquerdo, clique em Medicamentos.",
          "Para incluir um medicamento ainda não cadastrado, acesse a aba Catálogo ANVISA e pesquise pelo princípio ativo, nome ou concentração.",
          "Selecione o item oficial da ANVISA, ajuste o estoque mínimo e marque as sinalizações regulatórias (Padronizado, Portaria 344, Alto Risco/MAV ou Antimicrobiano/CCIH).",
          "Confirme a inclusão — o medicamento já entra padronizado com agrupamento ANVISA e código-base pronto para a Etiquetadora.",
        ],
        "O preenchimento correto de MAV e Portaria 344 ativa automaticamente os selos de segurança na Satélite, na Prescrição Médica e no Livro 344."
      ),
      passo(
        "central", "estoque", "estoque_farmacia",
        "cen_entradas", "#/Movimentacoes?tab=entradas",
        "Passo 3 — Movimentações: Entradas de Notas Fiscais e Lotes",
        "Aba Entradas para registro de notas fiscais, fornecedores, lotes e validades",
        "Permite lançar o recebimento físico de medicamentos provenientes de compras, doações ou secretaria estadual, vinculando Nota Fiscal, número de lote, data de validade e quantidade recebida.",
        [
          "No menu lateral, acesse Movimentações → Entradas.",
          "Informe o número da Nota Fiscal, fornecedor/origem e a data de recebimento.",
          "Selecione o medicamento, digite exatamente o número do lote, a data de validade impressa na caixa e a quantidade total recebida.",
          "Confira os dados e confirme a entrada — o saldo do lote entra imediatamente no Estoque Central.",
        ],
        "Nunca agrupe lotes diferentes em um único lançamento: cada lote/validade deve ser lançado separadamente para garantir o controle FEFO."
      ),
      passo(
        "central", "estoque", "estoque_farmacia",
        "cen_movimentacoes", "#/Movimentacoes?tab=pedidos_satelite",
        "Passo 4 — Movimentações: Atendimento aos Pedidos da Satélite",
        "Aba Pedidos Satélite para separação, conferência e envio à Farmácia Satélite",
        "Concentra todos os pedidos enviados pela Satélite (normais, urgentes e pedidos automáticos de reposição 'AUTO-'), exibindo código, prioridade, solicitante e itens a separar.",
        [
          "Acesse Movimentações → Pedidos Satélite.",
          "Dê prioridade aos pedidos sinalizados como 'Urgente' ou com código 'AUTO-' (gerados pela Previsão de Ruptura).",
          "Abra o pedido, separe os itens seguindo o lote FEFO, ajuste a quantidade atendida se necessário e confirme o envio.",
          "Imprima a guia de separação quando necessário para conferência física na entrega.",
        ],
        "Confirmar o atendimento no ZORION transfere automaticamente o saldo do lote da Central para a Satélite, mantendo o inventário sempre exato."
      ),
      passo(
        "central", "estoque", "estoque_farmacia",
        "cen_transferencia", "#/Movimentacoes?tab=transferencia",
        "Passo 5 — Movimentações: Transferência Direta entre Estoques",
        "Aba Transferência para remanejamento direto da Central para Satélite ou Carrinhos",
        "Permite transferir fisicamente lotes específicos do estoque da Central para a Farmácia Satélite ou para o Estoque Central dos Carrinhos de Parada sem depender de pedido prévio.",
        [
          "Acesse Movimentações → Transferência.",
          "Escolha o destino (Farmácia Satélite ou Carrinho de Parada), selecione o medicamento e o lote disponível.",
          "Informe a quantidade exata a transferir e confirme a operação.",
        ],
        "Use a transferência direta para reforços preventivos de fim de semana, feriados ou reposição do carrinho de emergência."
      ),
      passo(
        "central", "estoque", "estoque_farmacia",
        "cen_estoque", "#/Estoque",
        "Passo 6 — Estoque Central, Lotes e Previsão de Ruptura (CMD 30d)",
        "Estoque Central com card de Previsão de Ruptura e exportação de Lista de Compras (CSV)",
        "No topo, o card 'Previsão de Ruptura de Estoque' calcula o Consumo Médio Diário (CMD) dos últimos 30 dias e estima em quantos dias o saldo vai acabar. Abaixo, cada medicamento pode ser expandido para consultar lotes e ajustar validades.",
        [
          "Clique em Estoque no menu lateral esquerdo.",
          "Analise o card de Previsão de Ruptura: itens em vermelho possuem cobertura ≤ 7 dias; em amarelo, de 8 a 15 dias.",
          "Clique em 'Lista de Compras (CSV)' para exportar a planilha de reposição pronta para o RT/Compras.",
          "Use a busca e os filtros (Estoque baixo, Próximo a vencer, Vencidos) para auditorias rápidas e impressão A4.",
        ],
        "Comunique imediatamente o RT sempre que um item essencial entrar na faixa crítica (≤ 7 dias)."
      ),
      passo(
        "central", "estoque", "estoque_farmacia",
        "cen_vencimentos", "#/CentralVencimentos",
        "Passo 7 — Controle de Vencimentos da Farmácia Central",
        "Painel de Vencimentos da Central organizado por prazo de validade",
        "Agrupa os lotes da Central por janela de vencimento (vencidos, ≤ 30 dias, ≤ 60 dias e ≤ 90 dias), facilitando ações de consumo prioritário, remanejamento ou descarte regulamentado.",
        [
          "No menu lateral, clique em Vencimentos.",
          "Revise semanalmente os lotes com vencimento em até 90 dias para priorizar sua expedição à Satélite.",
          "Segregue fisicamente em quarentena qualquer lote vencido e registre a baixa formal junto ao RT.",
        ],
        "Acompanhar esta tela toda segunda-feira reduz perdas financeiras e garante segurança sanitária."
      ),
    ],
  },

  // ─── POP-ZORION-002: FARMÁCIA SATÉLITE ─────────────────────────────────────
  {
    editionKey: "satelite",
    codigo: "POP-ZORION-002",
    arquivo: "POP-ZORION-002_Farmacia_Satelite.pdf",
    titulo: "Operação Completa do Módulo Farmácia Satélite (Dispensação, Estoque e Plantão)",
    setor: "Farmácia Satélite",
    versao: "3.5",
    objetivo:
      "Padronizar integralmente todas as rotinas da Farmácia Satélite: painel de acompanhamento, sazonalidade, dispensação por paciente/leito, pedidos à Central, devoluções, saídas, passagem de plantão, mapas de dispensação, Livro Portaria 344, estoque com pedido automático e balanço.",
    responsaveis: "Farmacêuticos da Satélite e Auxiliares de Farmácia.",
    regrasSeguranca: [
      "Respeitar sempre a etiqueta verde 'FEFO 1º' ao separar medicamentos por lote.",
      "Nunca dispensar fora da prescrição médica vigente — redobrar atenção em medicamentos MAV e Portaria 344.",
      "Registrar obrigatoriamente a temperatura da geladeira e o checklist completo em toda Passagem de Plantão.",
    ],
    passos: [
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_painel", "#/Satelite",
        "Passo 1 — Painel Geral da Farmácia Satélite",
        "Painel inicial da Farmácia Satélite com indicadores do turno e alertas",
        "Reúne o resumo em tempo real de pacientes ativos, dispensações, prescrições novas/alteradas, pedidos pendentes e atalhos para as rotinas do plantão.",
        [
          "Abra o ZORION Satélite e entre com seu login individual.",
          "Confira no painel os avisos de novas prescrições, alterações de dose ou altas médicas.",
          "Acompanhe o sino de notificações no topo para interromper imediatamente a separação de pacientes que receberam alta.",
        ],
        "O botão 'Plantão Hoje' no topo mostra em tempo real os médicos e enfermeiros de serviço no turno."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_evolucao", "#/SateliteEvolucao",
        "Passo 2 — Sazonalidade e Evolução de Consumo",
        "Gráficos de sazonalidade e histórico mensal de dispensação da Satélite",
        "Apresenta a curva histórica de consumo e dispensação por mês e medicamento, permitindo antecipar picos sazonais e planejar estoques de segurança.",
        [
          "Clique em Sazonalidade no menu lateral.",
          "Selecione o período ou medicamento desejado para comparar a evolução de consumo.",
          "Use os dados para alinhar a margem de segurança dos pedidos semanais com a Farmácia Central.",
        ],
        "Ideal para revisar antes de feriados prolongados ou mudanças climáticas que elevam o consumo de determinados grupos terapêuticos."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_pacientes", "#/PacientesMedicao",
        "Passo 3 — Pacientes e Dispensação por Leito",
        "Lista de pacientes internados com prescrições ativas, dispensação, troca de ala e impressão A4",
        "Exibe todos os pacientes internados filtráveis por ala, com suas prescrições ativas, ciclo de entrega, botão de dispensação, transferência de ala, impressão de etiquetas/prescrições, troca por validade (344) e estorno de baixa.",
        [
          "No menu lateral, clique em Pacientes (Lista de Pacientes).",
          "Filtre pela ala desejada ou pesquise pelo nome/prontuário do paciente.",
          "Abra a ficha do paciente para conferir as prescrições vigentes, realizar a dispensação baixando do lote FEFO e imprimir o checklist A4.",
          "Se houver transferência de ala, alta ou necessidade de estorno/troca de lote 344, utilize as ações rápidas no submenu de Pacientes.",
        ],
        "Confira sempre os selos de alergia, MAV e Portaria 344 antes de selar a tira ou kit de medicação do paciente."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_pedidos", "#/SateliteMovimentacoes?tab=pedidos_urgencia",
        "Passo 4 — Movimentações: Pedidos à Farmácia Central",
        "Aba Pedidos à Central para solicitar reposição normal ou urgente por ala/ciclo",
        "Calcula automaticamente a necessidade de medicamentos conforme as prescrições ativas das alas, descontando o estoque já existente na Satélite e enviando o pedido direto à fila da Central.",
        [
          "Acesse Movimentações → Pedidos à Central.",
          "Defina o número de dias de cobertura, margem de segurança e se deseja abater o estoque atual da Satélite.",
          "Revise as quantidades calculadas, escolha a prioridade (Normal ou Urgente) e clique em Enviar Pedido à Central.",
        ],
        "Pedidos enviados aparecem instantaneamente na tela da Farmácia Central com código rastreável."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_devolucoes", "#/SateliteMovimentacoes?tab=devolucoes",
        "Passo 5 — Movimentações: Devoluções das Alas",
        "Aba Devoluções para estorno ao estoque de medicamentos retornados intactos",
        "Registra o retorno de medicamentos não administrados (por alta, suspensão ou transferência) devolvendo o saldo ao lote correto na Satélite com rastreabilidade completa.",
        [
          "Acesse Movimentações → Devoluções.",
          "Inspecione fisicamente se o blíster/ampola está íntegro, lacrado e dentro da validade.",
          "Selecione o paciente/ala de origem, o medicamento, o lote e a quantidade devolvida e confirme o retorno ao estoque.",
        ],
        "Nunca reintegre ao estoque medicamentos violados, sem identificação de lote/validade ou com suspeita de quebra de cadeia de frio."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_saidas", "#/SateliteMovimentacoes?tab=saidas",
        "Passo 6 — Movimentações: Histórico de Saídas e Dispensações",
        "Aba Saídas com registro cronológico completo das baixas da Satélite",
        "Lista todas as saídas de estoque realizadas pela Satélite (dispensações a pacientes, cotas de alas e baixas avulsas), com filtros por data, ala e medicamento.",
        [
          "Acesse Movimentações → Saídas.",
          "Use a barra de busca ou filtro de período para auditar qualquer movimentação realizada no plantão.",
          "Verifique o lote baixado e o usuário responsável em caso de conferência de inventário.",
        ],
        "Os registros desta tela alimentam automaticamente o cálculo de CMD (30 dias) usado na Previsão de Ruptura."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_plantao", "#/SateliteMovimentacoes?tab=passagem_plantao",
        "Passo 7 — Movimentações: Passagem de Plantão da Satélite",
        "Formulário de Passagem de Plantão com turno, temperatura da geladeira, checklist e impressão A4",
        "Organiza a troca de turno com seleção Diurno/Noturno, faixa de pendências ao vivo, temperatura da geladeira, checklist de 5 itens, registro de ocorrências e campo do farmacêutico sucessor.",
        [
          "Acesse Movimentações → Passagem de Plantão.",
          "Escolha o turno, registre a temperatura da geladeira e marque todos os itens do checklist de conferência.",
          "Anote intercorrências usando os modelos rápidos, informe o farmacêutico sucessor e clique em Salvar.",
          "Utilize Imprimir A4 para arquivamento físico ou Copiar Resumo para repasse rápido.",
        ],
        "A conferência do armário de psicotrópicos e da temperatura da geladeira é obrigatória em toda troca de turno."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_mapa_mensal", "#/SateliteMovimentacoes?tab=mapa_mensal",
        "Passo 8 — Movimentações: Mapa Mensal de Dispensação (A4)",
        "Relatório consolidado mensal de dispensação por ala e paciente pronto para impressão A4",
        "Gera o mapa mensal consolidado das dispensações por ala/paciente no formato oficial A4, facilitando auditoria clínica e prestação de contas.",
        [
          "Acesse Movimentações → Mapa Mensal de Dispensação.",
          "Selecione o mês/ano e a ala desejada.",
          "Clique em Imprimir A4 para gerar o relatório oficial formatado.",
        ],
        "Ideal para fechamento mensal de consumo por enfermaria."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_livro344", "#/LivroRegistro",
        "Passo 9 — Portaria 344/98 (Livro de Registro de Controlados)",
        "Livro de Registro de medicamentos controlados pela Portaria 344/98",
        "Apresenta a movimentação completa de medicamentos psicotrópicos e controlados (entradas, saídas, saldo anterior e saldo atual), pronto para conferência de balanço e Vigilância Sanitária.",
        [
          "Clique em Portaria 344 no menu lateral.",
          "Selecione o medicamento controlado e o período para auditar todas as entradas e dispensações.",
          "Confronte o saldo final do sistema com a contagem física do armário trancado.",
        ],
        "Mantenha o armário de controlados sempre fechado à chave e restrito ao farmacêutico."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_estoque", "#/SateliteEstoque",
        "Passo 10 — Estoque Satélite, Previsão de Ruptura e Pedido Automático",
        "Estoque Satélite com cálculo de cobertura em dias e botão Gerar Pedido Automático",
        "No topo aparece o card 'Previsão de Ruptura de Estoque (CMD 30 dias)' destacando itens críticos (≤ 7 dias) e o botão 'Gerar Pedido Automático'. Abaixo, cada item mostra saldo Satélite vs Central e lotes FEFO.",
        [
          "Clique em Estoque no menu lateral.",
          "Observe os itens críticos no card de Previsão de Ruptura e clique em 'Gerar Pedido Automático' para enviar reposição urgente de 15 dias à Central com 1 clique.",
          "Expanda qualquer medicamento para verificar o lote marcado como 'FEFO 1º' e sua data de validade.",
        ],
        "Use os filtros rápidos ('Estoque Baixo', 'MAV', 'Portaria 344', 'Vencimentos Próximos') para checagens rápidas."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_balanco", "#/SateliteInventario",
        "Passo 11 — Balanço / Inventário da Farmácia Satélite",
        "Tela de Balanço para conferência física x sistema e registro de ajustes justificados",
        "Permite realizar contagens físicas cíclicas ou gerais da Satélite, comparando o estoque contado com o saldo do sistema e gravando justificativas auditáveis para qualquer divergência.",
        [
          "Clique em Balanço no menu lateral.",
          "Inicie uma conferência, conte fisicamente as prateleiras/armários e informe a quantidade real encontrada.",
          "Em caso de divergência, preencha obrigatoriamente o motivo/justificativa e salve o balanço para auditoria do RT.",
        ],
        "Realize balanços cíclicos semanais de psicotrópicos e MAV para manter 100% de acurácia."
      ),
      passo(
        "satelite", "satelite", "farmacia_satelite",
        "sat_mapa_disp", "#/MapaDispensacao",
        "Passo 12 — Mapa de Dispensação Diária",
        "Visão diária consolidada de dispensação por ala e horário",
        "Organiza visualmente as doses previstas e dispensadas no dia por ala e turno, facilitando a organização dos carrinhos e tiras de medicação.",
        [
          "Clique em Mapa de Dispensação no menu lateral.",
          "Filtre pela data e ala desejada para acompanhar o andamento das entregas do dia.",
          "Imprima o mapa diário como guia de conferência dupla na bancada de separação.",
        ],
        "A dupla checagem (quem separa vs quem confere) reduz drasticamente erros de dispensação."
      ),
    ],
  },

  // ─── POP-ZORION-003: RESPONSÁVEL TÉCNICO (RT) ──────────────────────────────
  {
    editionKey: "rt",
    codigo: "POP-ZORION-003",
    arquivo: "POP-ZORION-003_Responsavel_Tecnico.pdf",
    titulo: "Operação Completa do Módulo Responsável Técnico (RT, 344, Compras e Cadastros)",
    setor: "Responsável Técnico — Farmácia Hospitalar",
    versao: "3.5",
    objetivo:
      "Orientar o Farmacêutico Responsável Técnico (RT) na supervisão global da farmácia: Dashboard RT, Livro Portaria 344, Vencimentos & Perdas, planejamento de Compras (MMC), Cadastros de alas/fornecedores, Empréstimos inter-hospitalares e Configurações.",
    responsaveis: "Farmacêutico Responsável Técnico (RT) e Coordenação de Farmácia.",
    regrasSeguranca: [
      "Auditar periodicamente o Livro de Registro (Portaria 344/98) e os balanços da Satélite.",
      "Monitorar lotes com validade inferior a 90 dias para evitar perdas por vencimento.",
      "Validar relatórios de Compras (MMC) e Previsão de Ruptura antes de encaminhar pedidos à Diretoria.",
    ],
    passos: [
      passo(
        "rt", "rt", "responsavel_tecnico",
        "rt_dashboard", "#/ResponsavelTecnico",
        "Passo 1 — Dashboard do Responsável Técnico (RT)",
        "Painel executivo do RT com indicadores regulatórios e de estoques Central e Satélite",
        "Consolida indicadores de conformidade, rupturas iminentes, controlados (Portaria 344), vencimentos críticos e acesso direto a todas as ferramentas de gestão técnica.",
        [
          "Acesse o ZORION RT com seu login de Responsável Técnico.",
          "Verifique os alertas regulatórios e de abastecimento no topo do painel.",
          "Navegue pelo menu lateral para acessar auditoria 344, vencimentos, compras, estoques, cadastros e empréstimos.",
        ],
        "O RT tem visão unificada da Central e da Satélite no mesmo aplicativo."
      ),
      passo(
        "rt", "rt", "responsavel_tecnico",
        "rt_livro344", "#/LivroRegistro",
        "Passo 2 — Portaria 344/98 (Livro de Registro)",
        "Auditoria e impressão do Livro de Registro de medicamentos controlados",
        "Exibe a movimentação auditável de psicotrópicos e entorpecentes com filtros por substância e período, além de exportação/impressão oficial para Vigilância Sanitária.",
        [
          "Clique em Portaria 344 no menu lateral.",
          "Selecione o medicamento e o período desejado para conferência de entradas, saídas e saldos.",
          "Imprima o livro oficial para arquivamento regulatório ou fiscalização.",
        ],
        "Qualquer ajuste de balanço aparece registrado com usuário, data e justificativa."
      ),
      passo(
        "rt", "rt", "responsavel_tecnico",
        "rt_vencimentos", "#/Vencimentos",
        "Passo 3 — Vencimentos & Perdas",
        "Gestão preventiva de lotes próximos ao vencimento e registro de perdas",
        "Lista todos os lotes por janela de vencimento (vencidos, ≤ 30d, ≤ 60d, ≤ 90d) e permite registrar perdas ou descartes regulamentados.",
        [
          "Clique em Vencimentos & Perdas no menu lateral.",
          "Priorize ações de consumo ou permuta para lotes com vencimento em até 60 dias.",
          "Registre formalmente o descarte de itens vencidos após segregação física em quarentena.",
        ],
        "Revise semanalmente para manter o índice de perdas próximo de zero."
      ),
      passo(
        "rt", "rt", "responsavel_tecnico",
        "rt_compras", "#/Compras",
        "Passo 4 — Planejamento de Compras (MMC)",
        "Cálculo de Média Mensal de Consumo (MMC) e geração de lista de compras",
        "Calcula automaticamente o consumo histórico (MMC) e sugere as quantidades de compra conforme cobertura desejada, permitindo filtros por grupo terapêutico e exportação.",
        [
          "Clique em Compras (MMC) no menu lateral.",
          "Selecione o horizonte de cobertura desejado (ex.: 30, 60 ou 90 dias).",
          "Revise os itens sugeridos, ajuste quantidades críticas e exporte/imprima a requisição para a Diretoria.",
        ],
        "Cruze os dados do MMC com a Previsão de Ruptura do Estoque Central para priorizar compras emergenciais."
      ),
      passo(
        "rt", "rt", "responsavel_tecnico",
        "rt_cadastros", "#/Cadastros",
        "Passo 5 — Cadastros Gerais (Alas, Leitos e Fornecedores)",
        "Gestão de alas hospitalares, capacidade de leitos e fornecedores",
        "Centraliza o cadastro estrutural do hospital: alas de internação, quantidade de leitos e fornecedores utilizados em toda a suíte ZORION.",
        [
          "Clique em Cadastros no menu lateral.",
          "Cadastre ou edite alas informando o nome oficial e o número total de leitos ativos.",
          "Mantenha a base de fornecedores atualizada para agilizar lançamentos de Notas Fiscais na Central.",
        ],
        "Alterações de alas e leitos refletem imediatamente na Recepção, NIR, Enfermagem, Satélite e Sentinela."
      ),
      passo(
        "rt", "rt", "responsavel_tecnico",
        "rt_emprestimos", "#/Emprestimos",
        "Passo 6 — Empréstimos Inter-hospitalares",
        "Controle de medicamentos emprestados ou recebidos de outras unidades de saúde",
        "Registra solicitações, saídas e devoluções de empréstimos entre hospitais/municípios, evitando esquecimentos e garantindo rastreabilidade de lote.",
        [
          "Clique em Empréstimos no menu lateral.",
          "Clique em Novo Empréstimo informando a instituição parceira, medicamento, lote, quantidade e tipo (Concedido ou Recebido).",
          "Acompanhe pendências em aberto e dê baixa assim que a reposição física for concluída.",
        ],
        "Imprima o recibo de empréstimo para assinatura do responsável na entrega e devolução."
      ),
      passo(
        "rt", "rt", "responsavel_tecnico",
        "rt_configuracoes", "#/Configuracoes",
        "Passo 7 — Configurações do Sistema e Servidor",
        "Configuração de conexão PostgreSQL, parâmetros institucionais e manutenção",
        "Permite configurar o endereço do servidor PostgreSQL, nome do banco de dados, timbre institucional das impressões e diagnósticos do sistema.",
        [
          "Clique em Configurações no menu lateral.",
          "Verifique os dados de conexão com o servidor do hospital e teste a comunicação quando necessário.",
          "Atualize dados institucionais exibidos nos cabeçalhos A4 de receitas, termos e relatórios.",
        ],
        "Alterações de banco de dados devem ser feitas exclusivamente em conjunto com a equipe de TI."
      ),
    ],
  },

  // ─── POP-ZORION-004: DIRETORIA ─────────────────────────────────────────────
  {
    editionKey: "diretoria",
    codigo: "POP-ZORION-004",
    arquivo: "POP-ZORION-004_Diretoria.pdf",
    titulo: "Operação do Módulo Diretoria (Painel Executivo Somente Leitura)",
    setor: "Diretoria Hospitalar / Gestão",
    versao: "3.5",
    objetivo:
      "Orientar a Diretoria na consulta segura aos indicadores estratégicos do hospital (estoque, consumo, ocupação e equipe de plantão) em ambiente 100% somente leitura.",
    responsaveis: "Diretor Técnico, Diretor Administrativo e Assessores de Diretoria.",
    regrasSeguranca: [
      "O módulo Diretoria opera com credencial PostgreSQL somente leitura — nenhuma ação altera dados assistenciais.",
      "Ao compartilhar relatórios gerenciais externamente, respeitar rigorosamente a LGPD.",
    ],
    passos: [
      passo(
        "diretoria", "diretoria", "diretoria",
        "dir_painel", "#/Diretoria",
        "Passo 1 — Painel Executivo da Diretoria",
        "Painel da Diretoria com visão consolidada de estoque, consumo e indicadores hospitalares",
        "Reúne indicadores consolidados em tempo real de abastecimento, movimentação, alertas críticos e acesso direto ao botão 'Plantão Hoje' no topo.",
        [
          "Abra o ZORION Diretoria e informe seu usuário administrativo.",
          "Acompanhe os indicadores estratégicos de estoque, validades e movimentação da unidade.",
          "Clique em 'Plantão Hoje' na barra superior para visualizar médicos, enfermeiros e farmacêuticos escalados no turno atual.",
          "Imprima ou exporte os relatórios quando necessário para reuniões gerenciais ou prestação de contas à SES-SP.",
        ],
        "Por operar em modo somente leitura, você pode explorar todos os filtros e gráficos com total segurança."
      ),
    ],
  },

  // ─── POP-ZORION-005: RECURSOS HUMANOS (RH) ─────────────────────────────────
  {
    editionKey: "rh",
    codigo: "POP-ZORION-005",
    arquivo: "POP-ZORION-005_Recursos_Humanos.pdf",
    titulo: "Operação Completa do Módulo Recursos Humanos (Funcionários e Escalas)",
    setor: "Recursos Humanos (RH) / Gestão de Pessoas",
    versao: "3.5",
    objetivo:
      "Padronizar o cadastro de colaboradores, controle de situação funcional (Ativo, Férias, Afastado, Desligado) e a publicação de Escalas de Plantão que alimentam o botão 'Plantão Hoje' em todo o hospital.",
    responsaveis: "Analistas de RH, Coordenação Administrativa e Chefias de Plantão.",
    regrasSeguranca: [
      "Manter conselhos de classe (CRM/COREN/CRF/CRESS), cargos e status funcional sempre atualizados.",
      "Publicar as escalas com antecedência para manter o quadro 'Plantão Hoje' confiável em todos os setores.",
      "O módulo RH não cria perfis de Administrador e não realiza troca/reset de senhas — essas ações são exclusivas do ZORION TI.",
      "Desativar imediatamente o acesso de colaboradores desligados (ou acionar a TI pelo botão 'Suporte TI').",
    ],
    passos: [
      passo(
        "rh", "rh", "rh",
        "rh_funcionarios", "#/RH",
        "Passo 1 — Cadastro e Gestão de Funcionários",
        "Lista de funcionários com filtros por equipe, vínculo, status e botão Novo Funcionário",
        "Exibe os indicadores de pessoal (Total de Funcionários, Farmacêuticos, Enfermagem, Médicos, etc.), a tabela completa de colaboradores e o botão 'Novo Funcionário' para cadastro com perfil operacional.",
        [
          "Abra o ZORION RH e clique na aba Funcionários (padrão ao abrir para o RH).",
          "Clique em Novo Funcionário para cadastrar nome, cargo, perfil operacional, conselho profissional, vínculo (CLT/Temporário) e carga horária.",
          "Use os botões de edição para atualizar dados cadastrais e situação funcional (Ativo, Férias, Afastado ou Desligado).",
          "Para resetar ou alterar a senha de um colaborador já cadastrado, abra um chamado para a TI pelo botão 'Suporte TI' no topo da tela.",
        ],
        "O perfil atribuído aqui define automaticamente quais módulos do ZORION o profissional pode acessar.",
        { userPerfil: "rh", clickButtonText: "Funcionários" }
      ),
      passo(
        "rh", "rh", "rh",
        "rh_escalas", "#/RH",
        "Passo 2 — Escalas de Plantão e Integração 'Plantão Hoje'",
        "Gestão de escalas por equipe (Enfermagem, Médica, Farmácia, etc.) integradas à Topbar",
        "Permite criar, editar, imprimir e publicar escalas de trabalho por equipe e período, com detecção automática de conflitos de turno.",
        [
          "Clique na aba Escalas no topo da tela do RH.",
          "Clique em + Nova escala, selecione a equipe (Médica, Enfermagem, Farmácia, Serviço Social, NIR ou Administrativo) e o período.",
          "Defina os turnos (Manhã, Tarde, Diurno, Noite ou Folga) de cada profissional e salve com status 'Publicada'.",
          "Imediatamente após publicar, os plantonistas do dia passam a aparecer no botão 'Plantão Hoje' na barra superior de todos os módulos.",
        ],
        "O sistema alerta automaticamente caso um mesmo funcionário seja escalado em dois turnos conflitantes no mesmo dia.",
        { userPerfil: "rh", clickButtonText: "Escalas" }
      ),
    ],
  },

  // ─── POP-ZORION-006: MÓDULO MÉDICO ─────────────────────────────────────────
  {
    editionKey: "medico",
    codigo: "POP-ZORION-006",
    arquivo: "POP-ZORION-006_Modulo_Medico.pdf",
    titulo: "Operação Completa do Módulo Médico (Prescrição, Sentinela, Contenção e Visitas)",
    setor: "Corpo Clínico / Diretoria Clínica",
    versao: "3.5",
    objetivo:
      "Padronizar todas as rotinas médicas no ZORION Saúde v2: visão geral, gestão de pacientes internados, prescrição segura (alergias/duplicidade/interações), memorandos de compra, Alertas Sentinela, Protocolo de Contenção, Restrição de Visitas e notificações.",
    responsaveis: "Médicos Plantonistas, Psiquiatras e Clínicos.",
    regrasSeguranca: [
      "Avaliar sempre os alertas de alergia, duplicidade de classe e interação psiquiátrica antes de confirmar a prescrição.",
      "Registrar justificativa clínica obrigatória em todo Protocolo de Contenção / Intercorrência.",
      "Cadastrar restrições de visita por indicação clínica diretamente no sistema para bloqueio imediato na portaria.",
    ],
    passos: [
      passo(
        "medico", "medico", "medico",
        "med_painel", "#/Medico?tab=painel",
        "Passo 1 — Visão Geral do Módulo Médico",
        "Painel inicial do Médico com resumo de pacientes internados, prescrições e alertas",
        "Mostra o total de pacientes ativos, prescrições vigentes, notificações pendentes e atalhos rápidos para todas as abas clínicas no menu lateral.",
        [
          "Entre no ZORION Médico com seu login e CRM cadastrados.",
          "Confira no Painel os indicadores do dia e eventuais notificações enviadas pela Enfermagem ou Farmácia.",
          "Use o menu lateral para acessar Pacientes Internados, Prescrições, Memorandos, Alertas Sentinela, Contenção e Restrição de Visitas.",
        ],
        "Use o botão 'Plantão Hoje' no topo para consultar rapidamente a equipe de enfermagem e farmácia do turno."
      ),
      passo(
        "medico", "medico", "medico",
        "med_pacientes", "#/Medico?tab=pacientes",
        "Passo 2 — Pacientes Internados e Prontuário",
        "Lista de pacientes internados por ala/leito com acesso ao prontuário e alergias",
        "Lista todos os pacientes ativos por ala e leito, exibindo prontuário, idade, alergias conhecidas e botões para abrir o prontuário ou prescrever.",
        [
          "Clique em Pacientes Internados no menu lateral.",
          "Filtre pela ala desejada ou busque pelo nome/prontuário do paciente.",
          "Abra a ficha para consultar histórico, alergias registradas e evoluções antes de ajustar a conduta.",
        ],
        "Mantenha o campo de alergias sempre preenchido — ele dispara travas automáticas na prescrição."
      ),
      passo(
        "medico", "medico", "medico",
        "med_prescricoes", "#/Medico?tab=prescricoes",
        "Passo 3 — Prescrições Médicas e Motor de Segurança Clínica",
        "Tela de Prescrições com checagem automática de alergias, duplicidade e interações",
        "Permite criar, renovar, alterar ou suspender prescrições de pacientes internados, acionando checagem automática contra alergias, duplicidade terapêutica e interações psiquiátricas de alto risco.",
        [
          "Clique em Prescrições no menu lateral e selecione o paciente.",
          "Adicione o medicamento, via, dose, horários e duração — observe imediatamente qualquer aviso amarelo ou vermelho de segurança.",
          "Confirme a prescrição: ela aparece na hora na Enfermagem (com selo 'NOVO / ALTERADO') e na Farmácia Satélite.",
          "Utilize a impressão A4 de receita/prescrição unificada quando necessário.",
        ],
        "Sempre suspenda no sistema medicamentos descontinuados para evitar que a Satélite continue separando doses desnecessárias."
      ),
      passo(
        "medico", "medico", "medico",
        "med_memorandos", "#/Medico?tab=memorandos",
        "Passo 4 — Memorandos e Solicitações de Compra",
        "Aba Memorandos para solicitações formais de medicamentos não padronizados ou urgentes",
        "Permite formalizar memorandos clínicos solicitando aquisição especial ou comunicação oficial à Farmácia/RT/Diretoria com histórico rastreável.",
        [
          "Clique em Memorandos no menu lateral.",
          "Preencha o paciente (se aplicável), o medicamento solicitado, justificativa clínica e posologia prevista.",
          "Salve e imprima o memorando oficial em A4 para trâmite administrativo.",
        ],
        "Memorandos salvos ficam vinculados ao histórico para acompanhamento pelo RT e Diretoria."
      ),
      passo(
        "medico", "medico", "medico",
        "med_sentinela", "#/Medico?tab=sentinela",
        "Passo 5 — Alertas Sentinela (Gestão de Riscos na TV)",
        "Cadastro e reavaliação de alertas de risco exibidos no Painel TV Sentinela",
        "Permite ativar, editar ou encerrar os 8 alertas oficiais de segurança (Queda, Agitação, Abstinência, Evasão, Autoagressão, Observação Especial, Alergia Grave e Isolamento) exibidos na TV do posto.",
        [
          "Clique em Alertas Sentinela no menu lateral.",
          "Clique em Novo Alerta, selecione o paciente, escolha o tipo de risco e escreva a orientação clínica.",
          "Reavalie periodicamente alertas com mais de 24h e encerre os que não se aplicam mais.",
        ],
        "Novos alertas vermelhos interrompem imediatamente a rotação da TV Sentinela com anúncio de voz."
      ),
      passo(
        "medico", "medico", "medico",
        "med_contencao", "#/Medico?tab=contencao",
        "Passo 6 — Protocolo de Contenção / Intercorrência (CRM/COREN)",
        "Registro formal de contenção com monitoramento de sinais vitais a cada 30 min e impressão A4",
        "Centraliza os protocolos de crise psiquiátrica e contenção, com cronômetro de checagem a cada 30 minutos compartilhado em tempo real com a Enfermagem.",
        [
          "Clique em Contenção / Intercorrência no menu lateral.",
          "Abra um Novo Protocolo informando tipo de intercorrência, tipo de contenção e justificativa clínica obrigatória.",
          "Acompanhe as checagens de sinais vitais (PA, FC, SpO2 e perfusão) lançadas pela Enfermagem a cada 30 min.",
          "Ao encerrar o episódio, clique em Imprimir A4 para anexar ao prontuário físico.",
        ],
        "A checagem em atraso (> 30 min) é destacada automaticamente para pronta atuação da equipe."
      ),
      passo(
        "medico", "medico", "medico",
        "med_restricoes", "#/Medico?tab=restricoes",
        "Passo 7 — Restrição / Bloqueio de Visitas",
        "Cadastro de bloqueios de visitação integrados em tempo real à Recepção",
        "Permite registrar bloqueio total, bloqueio de pessoa específica ou liberação apenas para acompanhante autorizado, com efeito imediato na portaria.",
        [
          "Clique em Restrição de Visitas no menu lateral.",
          "Clique em Nova Restrição, selecione o paciente, defina o tipo de bloqueio e informe o motivo clínico.",
          "Salve para bloquear automaticamente a emissão da etiqueta na Recepção até que a restrição seja encerrada.",
        ],
        "Quando o paciente estiver estabilizado, clique em Encerrar para liberar novamente as visitas."
      ),
      passo(
        "medico", "medico", "medico",
        "med_notificacoes", "#/Medico?tab=notificacoes",
        "Passo 8 — Notificações Clínicas",
        "Central de notificações e comunicações recebidas da Enfermagem e Farmácia",
        "Agrupa avisos de intercorrências, solicitações de renovação de receita, alertas de estoque ou recados assistenciais enviados ao corpo médico.",
        [
          "Clique em Notificações no menu lateral.",
          "Leia os avisos pendentes e marque como lidos após tomar a conduta necessária.",
        ],
        "Verifique esta aba no início e no meio de cada plantão para não perder nenhuma solicitação urgente."
      ),
    ],
  },

  // ─── POP-ZORION-007: MÓDULO ENFERMAGEM ─────────────────────────────────────
  {
    editionKey: "enfermagem",
    codigo: "POP-ZORION-007",
    arquivo: "POP-ZORION-007_Modulo_Enfermagem.pdf",
    titulo: "Operação Completa do Módulo Enfermagem (Checagem, Sinais, Cuidados e Sentinela)",
    setor: "Enfermagem / Posto Assistencial",
    versao: "3.5",
    objetivo:
      "Padronizar todas as etapas da assistência de Enfermagem no ZORION Saúde v2: painel do posto, pacientes, medicações, folha de aprazamento, sinais vitais, balanço hídrico, cuidados, anotações, passagem de plantão, Alertas Sentinela e Protocolo de Contenção.",
    responsaveis: "Enfermeiros e Técnicos de Enfermagem.",
    regrasSeguranca: [
      "Seguir rigorosamente os 9 certos da medicação e observar o selo 'NOVO / ALTERADO' em prescrições recentes.",
      "Confirmar ciência nos Alertas Sentinela ativos no início de cada turno (Diurno 07h–19h / Noturno 19h–07h).",
      "Em pacientes sob contenção, lançar sinais vitais e perfusão rigorosamente a cada 30 minutos.",
    ],
    passos: [
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_painel", "#/Enfermagem?tab=painel",
        "Passo 1 — Painel Assistencial de Enfermagem",
        "Painel principal da Enfermagem com resumo das alas, pacientes e rotinas do turno",
        "Apresenta a visão geral do plantão: pacientes ativos por ala, medicações programadas, sinais vitais pendentes e atalhos para todas as abas assistenciais.",
        [
          "Acesse o ZORION Enfermagem com seu login e COREN.",
          "Filtre pela sua ala de atuação para acompanhar os pacientes sob sua responsabilidade.",
          "Navegue pelo menu lateral conforme a rotina do turno (Medicações, Aprazamento, Sinais Vitais, Cuidados, Anotações e Plantão).",
        ],
        "O botão 'Plantão Hoje' no topo permite consultar rapidamente o médico e o farmacêutico de plantão."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_pacientes", "#/Enfermagem?tab=pacientes",
        "Passo 2 — Lista de Pacientes Internados",
        "Listagem de pacientes por ala/leito com acesso rápido às rotinas assistenciais",
        "Exibe os pacientes ativos com leito, prontuário, alergias e atalhos para registrar sinais vitais, anotações e checagens.",
        [
          "Clique em Pacientes no menu lateral.",
          "Localize o paciente por nome, prontuário ou ala.",
          "Confira alertas de alergia e situação clínica antes de realizar qualquer procedimento.",
        ],
        "Mantenha a identificação do leito sempre conferida em conjunto com o Mapa de Leitos."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_medicacoes", "#/Enfermagem?tab=medicacoes",
        "Passo 3 — Checagem de Medicações",
        "Tela de administração e checagem de medicações prescritas com selo NOVO/ALTERADO",
        "Lista as prescrições médicas vigentes por paciente e horário, destacando automaticamente com o selo 'NOVO / ALTERADO' qualquer medicamento incluído ou modificado recentemente.",
        [
          "Clique em Medicações no menu lateral.",
          "Confira nome do paciente, medicamento, dose, via e horário prescrito.",
          "Após administrar a medicação, clique em Checar (ou registre o motivo caso não administrada/recusada).",
        ],
        "Atenção redobrada aos itens com selo 'NOVO / ALTERADO' para evitar administrar doses antigas."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_aprazamento", "#/Enfermagem?tab=aprazamento",
        "Passo 4 — Folha de Aprazamento",
        "Grade horária de aprazamento de prescrições pronta para acompanhamento e impressão",
        "Organiza visualmente os horários de administração de cada medicamento ao longo das 24 horas do dia.",
        [
          "Clique em Folha de Aprazamento no menu lateral.",
          "Selecione o paciente ou a ala para visualizar a grade completa de horários.",
          "Ajuste ou imprima a folha de aprazamento quando necessário para conferência no posto.",
        ],
        "O aprazamento bem organizado evita sobreposição de sedativos e facilita a troca de plantão."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_sinais", "#/Enfermagem?tab=sinais",
        "Passo 5 — Sinais Vitais (PA, FC, FR, Temp, SpO2 e Dor)",
        "Registro de sinais vitais com alertas automáticos de parâmetros alterados",
        "Permite lançar Pressão Arterial, Frequência Cardíaca, Frequência Respiratória, Temperatura, Saturação (SpO2) e Glicemia/Dor, sinalizando automaticamente valores fora da faixa normal.",
        [
          "Clique em Sinais Vitais no menu lateral.",
          "Selecione o paciente, preencha os parâmetros aferidos e salve o registro.",
          "Caso o sistema sinalize alteração crítica, comunique imediatamente o médico plantonista.",
        ],
        "Todo registro fica salvo com data, hora e profissional responsável."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_balanco", "#/Enfermagem?tab=balanco",
        "Passo 6 — Balanço Hídrico",
        "Controle de ganhos (ingestão/infusões) e perdas (diurese/vômitos) com saldo automático",
        "Calcula automaticamente o total de entradas, saídas e o saldo hídrico do paciente no período.",
        [
          "Clique em Balanço Hídrico no menu lateral.",
          "Selecione o paciente e registre volumes administrados (VO/EV) e eliminados (diurese, evacuações, vômitos).",
          "Acompanhe o saldo acumulado ao final do plantão.",
        ],
        "Essencial para pacientes em hidratação venosa, abstinência grave ou observação clínica."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_cuidados", "#/Enfermagem?tab=cuidados",
        "Passo 7 — Cuidados de Enfermagem",
        "Checklist de cuidados assistenciais (higiene, decúbito, curativos e vigilância)",
        "Registra a execução de cuidados prescritos pela enfermagem, como mudança de decúbito, curativos, banho, aceitação alimentar e medidas de segurança.",
        [
          "Clique em Cuidados no menu lateral.",
          "Selecione o paciente, marque os cuidados executados e adicione observações pertinentes.",
        ],
        "Documentar os cuidados garante continuidade assistencial e respaldo legal da equipe."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_anotacoes", "#/Enfermagem?tab=anotacoes",
        "Passo 8 — Anotações de Enfermagem",
        "Registro cronológico de evoluções, intercorrências e comportamento do paciente",
        "Permite redigir anotações de enfermagem detalhadas por paciente com carimbo automático de data, hora e profissional.",
        [
          "Clique em Anotações no menu lateral.",
          "Selecione o paciente, descreva de forma objetiva o estado geral, comportamento, queixas e condutas realizadas e salve.",
        ],
        "Escreva sempre de forma clara, objetiva e sem abreviações ambíguas."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_plantao", "#/Enfermagem?tab=plantao",
        "Passo 9 — Passagem de Plantão da Enfermagem",
        "Registro formal de troca de turno entre equipes de enfermagem",
        "Consolida as pendências da ala, intercorrências do turno, exames pendentes e recomendações para a equipe que assume o próximo plantão.",
        [
          "Clique em Passagem de Plantão no menu lateral.",
          "Selecione o turno e a ala, resuma os principais acontecimentos e pendências e salve o registro.",
        ],
        "Realize a passagem de plantão junto com a conferência dos Alertas Sentinela ativos."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_sentinela", "#/Enfermagem?tab=sentinela",
        "Passo 10 — Alertas Sentinela (Ciência por Turno e Reavaliação)",
        "Gestão de Alertas Sentinela com botão Confirmar Ciência no Turno e filtro > 24h",
        "Lista todos os alertas ativos exibidos na TV do ZORION Sentinela, permitindo criar novos riscos, confirmar ciência da equipe no turno atual e filtrar alertas com mais de 24h para reavaliação.",
        [
          "Clique em Alertas Sentinela no menu lateral.",
          "No início do plantão, revise todos os alertas ativos da sua ala e clique em Confirmar Ciência no Turno.",
          "Crie novos alertas sempre que identificar risco de queda, agitação, evasão, abstinência ou autoagressão.",
        ],
        "Qualquer alteração feita aqui reflete em segundos na TV do ZORION Sentinela."
      ),
      passo(
        "enfermagem", "enfermagem", "enfermagem",
        "enf_contencao", "#/Enfermagem?tab=contencao",
        "Passo 11 — Protocolo de Contenção / Intercorrência (30 em 30 min)",
        "Monitoramento de contenção com lançamento de sinais vitais e perfusão a cada 30 min",
        "Exibe os pacientes em contenção ativa com cronômetro regressivo de 30 minutos para cada checagem de sinais vitais e perfusão periférica.",
        [
          "Clique em Contenção / Intercorrência no menu lateral.",
          "Nos protocolos com status 'Em Monitoramento', clique em Adicionar Checagem a cada 30 minutos informando PA, FC, SpO2 e perfusão.",
          "Ao término, imprima o relatório A4 para assinatura e arquivo no prontuário.",
        ],
        "Nunca deixe o cronômetro ultrapassar 30 minutos sem registrar a checagem assistencial."
      ),
    ],
  },

  // ─── POP-ZORION-008: RECEPÇÃO & PORTARIA ───────────────────────────────────
  {
    editionKey: "recepcao",
    codigo: "POP-ZORION-008",
    arquivo: "POP-ZORION-008_Recepcao_e_Portaria.pdf",
    titulo: "Operação Completa do Módulo Recepção, Visitas, Pertences, Leitos e Alta Segura",
    setor: "Recepção / Portaria",
    versao: "3.5",
    objetivo:
      "Padronizar todas as 7 abas da Recepção no ZORION Saúde v2: Acolhimento com foto, Pertences & Valores, Alta Segura Integrada, Relatório de Tempos, Cadastro de Pacientes, Mapa de Leitos e Controle de Visitas com etiqueta adesiva e bloqueio automático.",
    responsaveis: "Recepcionistas e Auxiliares Administrativos da Portaria.",
    regrasSeguranca: [
      "Nunca liberar visita quando o sistema exibir alerta vermelho de Restrição de Visita ativa.",
      "Imprimir e entregar a etiqueta adesiva para todo visitante colar em local visível da roupa.",
      "Jamais liberar paciente de alta com Termo de Pertences em status 'Em Guarda' antes da devolução assinada.",
    ],
    passos: [
      passo(
        "recepcao", "recepcao", "recepcao",
        "rec_acolhimento", "#/Recepcao?tab=acolhimento",
        "Passo 1 — Acolhimento / Chegada do Paciente (com Foto)",
        "Fila de acolhimento com captura de foto pela webcam e cronômetro de espera",
        "No topo, 4 indicadores mostram Pacientes Ativos, Leitos Ocupados, Altas Hoje e Visitas em Andamento. Abaixo, o acolhimento registra a chegada, origem (SAMU/UPA/Espontânea) e foto do paciente.",
        [
          "Acesse Acolhimento / Chegada no menu lateral.",
          "Clique em Novo Acolhimento, informe nome, prontuário/documento e origem do encaminhamento.",
          "Capture a foto pela webcam (ou envie imagem) para identificação segura na Enfermagem e na TV Sentinela.",
          "Salve para notificar imediatamente o NIR e a Enfermagem.",
        ],
        "A foto capturada no acolhimento ajuda toda a equipe assistencial a evitar trocas de identificação."
      ),
      passo(
        "recepcao", "recepcao", "recepcao",
        "rec_pertences", "#/Recepcao?tab=pertences",
        "Passo 2 — Termo de Guarda de Pertences e Valores",
        "Custódia de pertences no banco de dados com status Em Guarda / Devolvido e impressão A4",
        "Registra celulares, documentos, dinheiro e objetos deixados sob guarda do hospital, separando o que está 'Em Guarda' do que já foi 'Devolvido'.",
        [
          "Clique em Pertences & Valores no menu lateral.",
          "Clique em Novo Termo, selecione o paciente, descreva cada item com quantidade e estado e salve.",
          "Clique em Imprimir A4 para emitir o termo oficial em 2 vias para assinatura.",
          "Na entrega ao paciente/familiar, clique em Registrar Devolução e informe quem retirou os bens.",
        ],
        "Todos os termos ficam salvos no PostgreSQL e travam automaticamente a Alta Segura enquanto estiverem 'Em Guarda'."
      ),
      passo(
        "recepcao", "recepcao", "recepcao",
        "rec_alta_segura", "#/Recepcao?tab=alta_segura",
        "Passo 3 — Checklist de Alta Segura Integrado na Portaria",
        "Painel integrado 4 etapas (Médico, Enfermagem, Farmácia e Pertences) com trava automática",
        "Mostra cada paciente em processo de alta com a barra de 4 etapas. Se houver pertences em guarda, exibe o alerta vermelho 'DEVOLVER PERTENCES ANTES DA SAÍDA' e bloqueia o botão de liberação.",
        [
          "Antes de liberar a saída de qualquer paciente de alta, abra a aba Alta Segura.",
          "Verifique se as 4 etapas (Médico/NIR, Enfermagem, Farmácia Satélite e Pertences) estão concluídas.",
          "Se houver pertences em guarda, conclua a devolução na aba Pertences primeiro.",
          "Com tudo OK, clique no botão verde 'Confirmar Liberação na Portaria'.",
        ],
        "Garante que nenhum paciente deixe o hospital esquecendo documentos, celulares ou valores no cofre."
      ),
      passo(
        "recepcao", "recepcao", "recepcao",
        "rec_relatorio", "#/Recepcao?tab=relatorio",
        "Passo 4 — Relatório de Tempos de Espera",
        "Indicadores de tempo médio de acolhimento e espera por período",
        "Apresenta os tempos entre chegada na recepção, acolhimento e internação, auxiliando a gestão de fluxo da porta de entrada.",
        [
          "Clique em Relatório de Tempos no menu lateral.",
          "Filtre o período desejado para consultar os tempos médios e imprimir/exportar quando solicitado pela Diretoria.",
        ],
        "Ajuda a identificar gargalos nos horários de pico da porta de entrada."
      ),
      passo(
        "recepcao", "recepcao", "recepcao",
        "rec_pacientes", "#/Recepcao?tab=pacientes",
        "Passo 5 — Cadastro e Lista de Pacientes",
        "Gestão de pacientes ativos e altas, edição de ficha, transferência e reinternação",
        "Lista todos os pacientes cadastrados com busca rápida, filtro de status (Ativo/Alta), edição de dados, transferência de ala/leito e registro de alta ou reinternação.",
        [
          "Clique em Pacientes no menu lateral.",
          "Pesquise pelo nome, prontuário, ala ou leito.",
          "Use os botões à direita para editar ficha (incluindo foto), transferir de ala/leito ou registrar alta/reinternação.",
        ],
        "Sempre verifique se o paciente já possui cadastro anterior antes de criar um novo para evitar duplicidade."
      ),
      passo(
        "recepcao", "recepcao", "recepcao",
        "rec_leitos", "#/Recepcao?tab=leitos",
        "Passo 6 — Mapa de Leitos da Recepção",
        "Visualização de leitos ocupados e livres por ala com admissão rápida",
        "Exibe cada ala com a contagem de leitos ocupados, livres e totais, listando quem ocupa cada leito e permitindo admitir diretamente na ala.",
        [
          "Clique em Mapa de Leitos no menu lateral.",
          "Consulte a disponibilidade de vagas antes de orientar a equipe ou admitir um novo paciente.",
          "Clique em 'Admitir nesta ala' para abrir o formulário já preenchido com a ala escolhida.",
        ],
        "Mantém Recepção e NIR sincronizados em tempo real sobre a ocupação do hospital."
      ),
      passo(
        "recepcao", "recepcao", "recepcao",
        "rec_visitas", "#/Recepcao?tab=visitas",
        "Passo 7 — Visitas, Bloqueio Automático e Etiqueta Adesiva",
        "Controle de visitantes com trava de restrição, impressão de etiqueta adesiva e saída",
        "Mostra visitas em andamento e finalizadas, com verificação automática de Restrição de Visitas e impressão da Etiqueta Adesiva (térmica 90×55 mm ou A4 pontilhado) para colar na roupa.",
        [
          "Clique em Visitas no menu lateral e depois em Nova visita.",
          "Selecione o paciente e informe nome, documento (RG/CPF) e parentesco do visitante.",
          "Se houver Restrição ativa (Médico ou Serviço Social), o sistema exibe alerta vermelho e bloqueia o envio ('Visita Bloqueada').",
          "Estando liberado, salve para abrir automaticamente a Etiqueta Adesiva — imprima e entregue para colar na blusa/camisa.",
          "Ao término da visita, clique em Registrar saída (enquanto ativa, o paciente exibe o selo 'EM VISITA' no Painel TV Sentinela).",
        ],
        "Para segunda via da etiqueta, clique no botão azul 'Etiqueta' na linha da visita."
      ),
    ],
  },

  // ─── POP-ZORION-009: NIR ───────────────────────────────────────────────────
  {
    editionKey: "nir",
    codigo: "POP-ZORION-009",
    arquivo: "POP-ZORION-009_NIR_Regulacao.pdf",
    titulo: "Operação Completa do Módulo NIR (Núcleo Interno de Regulação)",
    setor: "Núcleo Interno de Regulação (NIR)",
    versao: "3.5",
    objetivo:
      "Padronizar todas as rotinas do NIR no ZORION Saúde v2: painel de regulação, acolhimento integrado, pertences, mapa de leitos, solicitações de vaga, fila de espera, transferências, altas, alta segura, regulação externa e indicadores.",
    responsaveis: "Reguladores do NIR, Enfermeiros do NIR e Coordenação de Regulação.",
    regrasSeguranca: [
      "Manter bloqueios de leito (limpeza/isolamento) atualizados em tempo real.",
      "Acompanhar altas previstas diariamente para otimizar o giro de leitos.",
      "Conferir pendências na aba Alta Segura antes de encerrar o fluxo de saída.",
    ],
    passos: [
      passo(
        "nir", "nir", "nir",
        "nir_painel", "#/NIR?tab=painel",
        "Passo 1 — Painel do NIR",
        "Visão geral da ocupação hospitalar, solicitações pendentes e altas previstas",
        "Apresenta taxa de ocupação, leitos livres/bloqueados, solicitações pendentes ordenadas por prioridade e altas previstas do dia.",
        [
          "Abra o ZORION NIR com seu login de regulador.",
          "Avalie no Painel as solicitações urgentes e as altas previstas para liberar vagas rapidamente.",
        ],
        "Todas as abas do NIR sincronizam em tempo real com Recepção, Enfermagem e Médico."
      ),
      passo(
        "nir", "nir", "nir",
        "nir_acolhimento", "#/NIR?tab=acolhimento",
        "Passo 2 — Acolhimento Integrado (Recepção → NIR)",
        "Acompanhamento de pacientes recém-chegados na recepção aguardando leito",
        "Mostra os pacientes registrados no acolhimento da portaria com foto, origem e tempo de espera para definição de leito.",
        [
          "Clique em Acolhimento (Recepção) no menu lateral.",
          "Acompanhe os pacientes em espera e direcione para a ala/leito adequado.",
        ],
        "Evita ligações repetitivas entre portaria e NIR para saber quem acabou de chegar."
      ),
      passo(
        "nir", "nir", "nir",
        "nir_pertences", "#/NIR?tab=pertences",
        "Passo 3 — Pertences & Valores no NIR",
        "Registro e consulta de Termos de Pertences compartilhados com a Recepção",
        "Permite ao NIR cadastrar ou consultar termos de guarda de pertences de pacientes regulados, integrados diretamente à trava de Alta Segura.",
        [
          "Clique em Pertences & Valores no menu lateral.",
          "Registre bens sob guarda ou consulte termos já abertos pela Recepção.",
        ],
        "Qualquer termo aberto no NIR aparece automaticamente na Recepção na hora da alta."
      ),
      passo(
        "nir", "nir", "nir",
        "nir_leitos", "#/NIR?tab=leitos",
        "Passo 4 — Mapa de Leitos e Bloqueios",
        "Mapa detalhado de leitos ocupados, bloqueados (higienização/manutenção) e livres",
        "Exibe a ocupação por ala com contadores de total, ocupados, bloqueados e livres, permitindo gerenciar bloqueios de leito.",
        [
          "Clique em Mapa de Leitos no menu lateral.",
          "Verifique vagas disponíveis por ala e registre bloqueios temporários durante higienização ou isolamento.",
        ],
        "Liberar o bloqueio assim que a higienização terminar aumenta o giro de leitos."
      ),
      passo(
        "nir", "nir", "nir",
        "nir_solicitacoes", "#/NIR?tab=solicitacoes",
        "Passo 5 — Solicitações de Internação",
        "Gestão de pedidos de vaga vindos de UPA, PS, SAMU ou demanda interna",
        "Controla todas as solicitações de internação com prioridade, origem, especialidade, status (Pendente/Aprovada/Negada) e justificativa.",
        [
          "Clique em Solicitações no menu lateral.",
          "Registre novas solicitações ou atualize o status das pendentes após avaliação clínica e de leitos.",
        ],
        "Priorize sempre os pedidos marcados como 'Urgente'."
      ),
      passo(
        "nir", "nir", "nir",
        "nir_fila", "#/NIR?tab=fila",
        "Passo 6 — Fila de Espera",
        "Ordenação transparente de pacientes aguardando vaga por prioridade e tempo",
        "Mantém a fila organizada de pacientes aguardando leito de enfermaria ou observação, garantindo equidade e rastreabilidade.",
        [
          "Clique em Fila de Espera no menu lateral.",
          "Inclua pacientes aguardando vaga e atualize o status assim que forem alocados em um leito.",
        ],
        "Permite auditoria clara do tempo médio de espera por vaga."
      ),
      passo(
        "nir", "nir", "nir",
        "nir_transferencias", "#/NIR?tab=transferencias",
        "Passo 7 — Transferências entre Alas e Unidades",
        "Controle de solicitações e conclusões de transferências internas e externas",
        "Documenta origem, destino, motivo, prioridade e data de conclusão de cada transferência.",
        [
          "Clique em Transferências no menu lateral.",
          "Registre novas transferências e marque como concluídas assim que o paciente mudar de leito.",
        ],
        "Mantenha a ala do paciente atualizada para que a Farmácia Satélite entregue a medicação no local correto."
      ),
      passo(
        "nir", "nir", "nir",
        "nir_alta_segura", "#/NIR?tab=alta_segura",
        "Passo 8 — Altas e Checklist de Alta Segura Integrado",
        "Acompanhamento de altas com conferência Médico, Enfermagem, Farmácia e Pertences",
        "Cruza em tempo real o status da alta médica, prescrições ativas, baixa da farmácia e devolução de pertences antes da liberação final na portaria.",
        [
          "Use a aba Altas para lançar altas previstas/confirmadas e a aba Alta Segura para acompanhar as 4 etapas até a saída.",
          "Confirme que não há pertences em guarda antes de concluir a desocupação do leito.",
        ],
        "Integra totalmente NIR, Enfermagem, Satélite e Recepção no momento mais sensível da internação."
      ),
      passo(
        "nir", "nir", "nir",
        "nir_externa", "#/NIR?tab=externa",
        "Passo 9 — Regulação Externa (CROSS) e Indicadores",
        "Registro de regulação externa e painel de indicadores gerenciais do NIR",
        "Documenta pedidos externos de vaga/exames (ex.: CROSS/referências) e consolida indicadores na aba Indicadores.",
        [
          "Clique em Regulação Externa para acompanhar encaminhamentos fora da unidade.",
          "Use a aba Indicadores para consultar taxa de ocupação, tempo médio de permanência e giro de leitos.",
        ],
        "Os indicadores apoiam diretamente os relatórios mensais para a Diretoria e SES-SP."
      ),
    ],
  },

  // ─── POP-ZORION-010: SERVIÇO SOCIAL ────────────────────────────────────────
  {
    editionKey: "servico_social",
    codigo: "POP-ZORION-010",
    arquivo: "POP-ZORION-010_Servico_Social.pdf",
    titulo: "Operação Completa do Módulo Serviço Social (Estudo, Rede e Restrição de Visitas)",
    setor: "Serviço Social",
    versao: "3.5",
    objetivo:
      "Padronizar todas as rotinas do Serviço Social no ZORION Saúde v2: painel, pacientes, estudo social, atendimentos, visitas sociais, restrição de visitas integrada à portaria, encaminhamentos à rede, benefícios e alta social.",
    responsaveis: "Assistentes Sociais e Coordenação de Serviço Social.",
    regrasSeguranca: [
      "Registrar imediatamente qualquer medida protetiva ou restrição familiar na aba Restrição de Visitas.",
      "Garantir o sigilo ético-profissional nos registros de Estudo Social e atendimentos familiares.",
    ],
    passos: [
      passo(
        "servico_social", "servico_social", "servico_social",
        "ss_painel", "#/ServicoSocial?tab=painel",
        "Passo 1 — Painel do Serviço Social",
        "Painel inicial com indicadores de pacientes, atendimentos, encaminhamentos e benefícios",
        "Exibe o resumo mensal de atendimentos, visitas, encaminhamentos abertos, benefícios em andamento e altas sociais em preparação.",
        [
          "Acesse o ZORION Serviço Social com seu login e CRESS.",
          "Acompanhe no painel as pendências de encaminhamentos e altas sociais em preparação.",
        ],
        "A barra de abas no topo e o menu lateral permitem alternar rapidamente entre todas as frentes do setor."
      ),
      passo(
        "servico_social", "servico_social", "servico_social",
        "ss_pacientes", "#/ServicoSocial?tab=pacientes",
        "Passo 2 — Pacientes em Acompanhamento",
        "Lista de pacientes internados com acesso rápido ao histórico social",
        "Permite localizar qualquer paciente internado para iniciar estudo social, registrar atendimento ou consultar contatos familiares.",
        [
          "Clique em Pacientes no menu lateral.",
          "Busque o paciente pelo nome ou prontuário e visualize sua ala/leito atual.",
        ],
        "Facilita a busca ativa de pacientes recém-internados sem rede familiar identificada."
      ),
      passo(
        "servico_social", "servico_social", "servico_social",
        "ss_estudo", "#/ServicoSocial?tab=estudo",
        "Passo 3 — Estudo Social",
        "Cadastro estruturado de rede familiar, moradia, renda e vulnerabilidades",
        "Documenta o perfil socioeconômico, composição familiar, rede de apoio, documentação civil e demandas prioritárias do paciente.",
        [
          "Clique em Estudo Social no menu lateral.",
          "Selecione o paciente, preencha a avaliação sociofamiliar e salve o registro para consulta multiprofissional.",
        ],
        "Um estudo social completo agiliza a alta segura e a articulação com a rede municipal."
      ),
      passo(
        "servico_social", "servico_social", "servico_social",
        "ss_atendimentos", "#/ServicoSocial?tab=atendimentos",
        "Passo 4 — Atendimentos Sociais",
        "Registro de atendimentos individuais, familiares, grupais ou teleatendimentos",
        "Controla cada atendimento realizado (presencial, remoto ou institucional) com tipo, demanda, resumo e status.",
        [
          "Clique em Atendimentos no menu lateral e depois em Novo atendimento.",
          "Informe paciente, modalidade, demanda atendida e síntese da intervenção.",
        ],
        "Registre todos os contatos telefônicos com familiares para manter histórico rastreável."
      ),
      passo(
        "servico_social", "servico_social", "servico_social",
        "ss_visitas", "#/ServicoSocial?tab=visitas",
        "Passo 5 — Visitas Sociais (Domiciliares e Institucionais)",
        "Registro de visitas domiciliares ou institucionais realizadas pela equipe",
        "Documenta visitas externas realizadas para avaliação de moradia, articulação familiar ou acompanhamento na rede.",
        [
          "Clique em Visitas no menu lateral.",
          "Registre data, local/destino, participantes e relatório da visita realizada.",
        ],
        "Mantenha o registro organizado para relatórios mensais de produtividade."
      ),
      passo(
        "servico_social", "servico_social", "servico_social",
        "ss_restricoes", "#/ServicoSocial?tab=restricoes",
        "Passo 6 — Restrição / Bloqueio de Visitas",
        "Gestão de bloqueios de visitação com trava automática na Recepção",
        "Permite cadastrar bloqueio total, bloqueio de pessoa específica (ex.: medida protetiva) ou somente acompanhante autorizado, bloqueando imediatamente a portaria.",
        [
          "Clique em Restrição de Visitas no menu lateral.",
          "Clique em + Nova Restrição de Visita, selecione o paciente, informe o tipo de bloqueio, nome/documento (se específico) e o motivo.",
          "Salve para ativar o bloqueio automático na Recepção.",
        ],
        "Tanto o Serviço Social quanto o Médico visualizam todas as restrições ativas em tempo real."
      ),
      passo(
        "servico_social", "servico_social", "servico_social",
        "ss_encaminhamentos", "#/ServicoSocial?tab=encaminhamentos",
        "Passo 7 — Encaminhamentos à Rede (CAPS, CRAS, CREAS, MP)",
        "Controle de encaminhamentos externos com acompanhamento de retorno",
        "Registra encaminhamentos para CAPS, CRAS, CREAS, INSS, Defensoria Pública, Ministério Público e rede de saúde, acompanhando o status até a conclusão.",
        [
          "Clique em Encaminhamentos no menu lateral.",
          "Cadastre o destino, motivo e prazo, atualizando o status conforme a contrarreferência da rede.",
        ],
        "Imprima a guia de encaminhamento quando necessário para entregar à família."
      ),
      passo(
        "servico_social", "servico_social", "servico_social",
        "ss_beneficios", "#/ServicoSocial?tab=beneficios",
        "Passo 8 — Benefícios Previdenciários e Sociais",
        "Acompanhamento de BPC/LOAS, Auxílio-doença, Bolsa Família e documentação",
        "Controla o andamento de solicitações de benefícios (Avaliação, Solicitado, Deferido, Indeferido ou Concluído).",
        [
          "Clique em Benefícios no menu lateral.",
          "Registre o tipo de benefício, protocolo e situação atual para acompanhamento contínuo.",
        ],
        "Facilita a continuidade do processo mesmo quando há troca de plantão ou férias."
      ),
      passo(
        "servico_social", "servico_social", "servico_social",
        "ss_alta", "#/ServicoSocial?tab=alta",
        "Passo 9 — Alta / Desligamento Social",
        "Planejamento de desospitalização segura e articulação familiar na alta",
        "Documenta o preparo da família, transporte, encaminhamentos pós-alta e desligamento do acompanhamento social.",
        [
          "Clique em Alta / Desligamento no menu lateral.",
          "Registre a preparação da alta, responsáveis pelo acolhimento do paciente e recomendações finais.",
        ],
        "Alinhe a data de alta com o NIR e a Recepção para garantir saída segura e organizada."
      ),
    ],
  },

  // ─── POP-ZORION-011: TERAPIA OCUPACIONAL ───────────────────────────────────
  {
    editionKey: "terapia_ocupacional",
    codigo: "POP-ZORION-011",
    arquivo: "POP-ZORION-011_Terapia_Ocupacional.pdf",
    titulo: "Operação Completa do Módulo Terapia Ocupacional (Avaliação, PTS, Grupos e Alta)",
    setor: "Terapia Ocupacional",
    versao: "3.5",
    objetivo:
      "Padronizar todas as rotinas da Terapia Ocupacional no ZORION Saúde v2: painel, agenda, pacientes, avaliações iniciais, Plano Terapêutico Singular (PTS), atendimentos individuais, grupos/oficinas e alta terapêutica.",
    responsaveis: "Terapeutas Ocupacionais.",
    regrasSeguranca: [
      "Registrar a evolução de cada atendimento individual ou oficina no mesmo dia da realização.",
      "Verificar alertas de risco (evasão/agitação) junto à Enfermagem antes de conduzir pacientes para atividades externas.",
    ],
    passos: [
      passo(
        "terapia_ocupacional", "terapia_ocupacional", "terapia_ocupacional",
        "to_painel", "#/TerapiaOcupacional?tab=painel",
        "Passo 1 — Painel da Terapia Ocupacional",
        "Painel inicial com indicadores de agenda, pacientes, grupos e atendimentos",
        "Resume os atendimentos do mês, agenda do dia, planos terapêuticos ativos e acesso rápido a todas as abas no menu lateral.",
        [
          "Acesse o ZORION Terapia Ocupacional com seu login profissional.",
          "Consulte no Painel as prioridades do dia e navegue pelas abas laterais.",
        ],
        "Verifique o botão 'Plantão Hoje' no topo para alinhar atividades com a equipe da ala."
      ),
      passo(
        "terapia_ocupacional", "terapia_ocupacional", "terapia_ocupacional",
        "to_agenda", "#/TerapiaOcupacional?tab=agenda",
        "Passo 2 — Agenda de Atendimentos e Oficinas",
        "Programação diária e semanal de sessões individuais e grupos terapêuticos",
        "Organiza horários, salas/espaços e pacientes agendados para atendimentos de Terapia Ocupacional.",
        [
          "Clique em Agenda no menu lateral.",
          "Cadastre novos agendamentos e marque os realizados ao longo do expediente.",
        ],
        "Ajuda a coordenar horários sem conflitar com consultas médicas ou horários de medicação."
      ),
      passo(
        "terapia_ocupacional", "terapia_ocupacional", "terapia_ocupacional",
        "to_pacientes", "#/TerapiaOcupacional?tab=pacientes",
        "Passo 3 — Pacientes em Acompanhamento",
        "Lista de pacientes internados com status de acompanhamento em TO",
        "Exibe os pacientes ativos por ala/leito para seleção rápida e consulta do histórico terapêutico.",
        [
          "Clique em Pacientes no menu lateral.",
          "Filtre pela ala desejada e selecione o paciente para visualizar avaliações e metas.",
        ],
        "Facilita a triagem de novos internados para inclusão nas oficinas."
      ),
      passo(
        "terapia_ocupacional", "terapia_ocupacional", "terapia_ocupacional",
        "to_avaliacoes", "#/TerapiaOcupacional?tab=avaliacoes",
        "Passo 4 — Avaliações de Terapia Ocupacional",
        "Registro da avaliação funcional, rotina, autonomia e interesses do paciente",
        "Documenta habilidades de vida diária (AVDs/AIVDs), cognição, sociabilidade e interesses terapêuticos na admissão.",
        [
          "Clique em Avaliações no menu lateral e depois em Nova avaliação.",
          "Preencha os campos funcionais e salve como base para o Plano Terapêutico.",
        ],
        "Uma avaliação inicial bem registrada permite medir a evolução clínica até a alta."
      ),
      passo(
        "terapia_ocupacional", "terapia_ocupacional", "terapia_ocupacional",
        "to_plano", "#/TerapiaOcupacional?tab=plano",
        "Passo 5 — Plano Terapêutico Singular (PTS)",
        "Definição de objetivos terapêuticos, metas de autonomia e revisão periódica",
        "Estrutura as metas de curto e médio prazo do paciente alinhadas com a equipe multiprofissional.",
        [
          "Clique em Plano Terapêutico no menu lateral.",
          "Defina objetivos claros, estratégias de intervenção e reavalie o progresso periodicamente.",
        ],
        "Compartilhe as metas alcançadas nas reuniões de equipe multiprofissional."
      ),
      passo(
        "terapia_ocupacional", "terapia_ocupacional", "terapia_ocupacional",
        "to_atendimentos", "#/TerapiaOcupacional?tab=atendimentos",
        "Passo 6 — Atendimentos Individuais",
        "Registro evolutivo das sessões individuais de Terapia Ocupacional",
        "Controla cada sessão individual realizada com data, atividade aplicada, resposta do paciente e observações.",
        [
          "Clique em Atendimentos no menu lateral.",
          "Registre cada sessão individual concluída destacando ganhos de autonomia e comportamento.",
        ],
        "O histórico completo apoia os relatórios de alta e encaminhamento ao CAPS."
      ),
      passo(
        "terapia_ocupacional", "terapia_ocupacional", "terapia_ocupacional",
        "to_grupos", "#/TerapiaOcupacional?tab=grupos",
        "Passo 7 — Grupos e Oficinas Terapêuticas",
        "Gestão de oficinas coletivas, lista de participantes e registros de participação",
        "Permite cadastrar oficinas (artesanato, convivência, autonomia, música, etc.) e registrar a participação dos pacientes.",
        [
          "Clique em Grupos no menu lateral.",
          "Registre a oficina realizada, os participantes presentes e a evolução coletiva.",
        ],
        "Otimiza o registro quando vários pacientes participam da mesma atividade."
      ),
      passo(
        "terapia_ocupacional", "terapia_ocupacional", "terapia_ocupacional",
        "to_alta", "#/TerapiaOcupacional?tab=alta",
        "Passo 8 — Alta Terapêutica e Relatórios",
        "Síntese de evolução na alta e orientações de rotina para família/rede",
        "Consolida os resultados alcançados durante a internação e gera orientações de continuidade para família e CAPS.",
        [
          "Clique em Alta (e Relatórios) no menu lateral.",
          "Registre o resumo final da Terapia Ocupacional e imprima o relatório quando necessário.",
        ],
        "Orientações claras de rotina ajudam a prevenir reinternações."
      ),
    ],
  },

  // ─── POP-ZORION-012: ZORION SENTINELA (TV) ─────────────────────────────────
  {
    editionKey: "sentinela",
    codigo: "POP-ZORION-012",
    arquivo: "POP-ZORION-012_Zorion_Sentinela_TV.pdf",
    titulo: "Operação do Painel TV ZORION Sentinela (Segurança do Paciente)",
    setor: "Postos de Enfermagem / Monitoramento TV",
    versao: "3.5",
    objetivo:
      "Orientar equipes assistenciais e de TI na operação contínua do Painel TV ZORION Sentinela, garantindo visibilidade em tempo real dos alertas de risco clínico, modo LGPD, silêncio noturno e integração com visitas da Recepção.",
    responsaveis: "Enfermagem, Médicos e Equipe de TI (suporte da TV do posto).",
    regrasSeguranca: [
      "O ZORION Sentinela é 100% somente visualização — abre direto na TV sem pedir senha.",
      "Em locais com circulação de público/visitantes, manter o modo LGPD ativado (abreviação automática de nomes).",
      "Alertas vermelhos devem ser reavaliados no máximo a cada 24h por Médico ou Enfermagem.",
    ],
    passos: [
      passo(
        "sentinela", "sentinela", "sentinela",
        "sen_painel", "#/Sentinela",
        "Passo 1 — Monitoramento em Tempo Real, Modo TV e Avisos de Voz",
        "Painel TV ZORION Sentinela com alertas vermelhos/laranjas, destaque inferior e selo EM VISITA",
        "A barra superior exibe os contadores ao vivo (ALTO em vermelho, MÉDIO em laranja, ESTÁVEL em verde e EM VISITA em azul), filtros por ala, intervalo de rotação, controle de voz pt-BR, silêncio noturno (22h–06h), modo LGPD e botão 'Modo TV'.",
        [
          "Abra o ZORION Sentinela no computador conectado à TV do posto — ele entra direto sem tela de login.",
          "Selecione o filtro da ala desejada e confirme se o modo LGPD está ativado quando necessário.",
          "Clique em 'Modo TV' para exibir em tela cheia limpa (pressione ESC para sair da tela cheia).",
          "Novos alertas vermelhos interrompem a rotação imediatamente com aviso sonoro em português (respeitando silêncio noturno 22h–06h).",
          "Quando um familiar entra pela Recepção, o cartão do paciente exibe automaticamente o selo azul 'EM VISITA'.",
        ],
        "A gestão (criar, editar, dar ciência ou encerrar alertas) é feita exclusivamente nos módulos Médico e Enfermagem."
      ),
    ],
  },

  // ─── POP-ZORION-013: ZORION ETIQUETADORA ───────────────────────────────────
  {
    editionKey: "etiquetadora",
    codigo: "POP-ZORION-013",
    arquivo: "POP-ZORION-013_Etiquetadora.pdf",
    titulo: "Codificação Unitizada e Impressão de Etiquetas HL7 (ZORION Etiquetadora)",
    setor: "Farmácia Central / Unitização de Medicamentos",
    versao: "3.5",
    objetivo:
      "Padronizar a geração de códigos unitizados sequenciais (código-base + sequencial) e o envio de etiquetas de medicamentos via protocolo HL7 para o tracker na porta TCP 21000.",
    responsaveis: "Farmacêuticos, Auxiliares de Farmácia e Operadores de Etiquetadora.",
    regrasSeguranca: [
      "Conferir sempre o lote, a data de validade e a concentração antes de enviar o lote de etiquetas ao tracker.",
      "Medicamentos controlados (Portaria 344) e de Alta Vigilância (MAV) recebem sinalização destacada na tela e na etiqueta.",
      "Toda emissão ou reimpressão de etiqueta fica registrada na auditoria do sistema.",
    ],
    passos: [
      passo(
        "etiquetadora", "etiquetadora", "etiquetadora",
        "etiq_principal", "#/Etiquetadora",
        "Passo 1 — Listagem de Medicamentos com Estoque, Tracker HL7 e Emissão",
        "Tela principal da ZORION Etiquetadora com indicadores, busca de medicamentos e botão Tracker",
        "Exibe os medicamentos com saldo disponível, códigos-base, controlados e etiquetas emitidas recentemente. O botão 'Tracker' permite conferir o IP e a porta TCP (padrão 21000).",
        [
          "Abra o ZORION Etiquetadora e localize o medicamento desejado pela busca (nome, concentração ou código).",
          "Se necessário, marque 'Incluir estoque do satélite' para visualizar também lotes do satélite.",
          "Clique em 'Tracker' no topo direito para verificar/ajustar o IP e a porta TCP 21000.",
          "Clique em 'Etiquetar' na linha do medicamento, selecione o lote, informe a quantidade e envie para o tracker HL7.",
          "Na aba 'Etiquetas recentes', consulte o histórico e utilize a opção de reimpressão quando necessário.",
        ],
        "As consultas atualizam automaticamente em segundo plano para refletir novas entradas de estoque."
      ),
    ],
  },

  // ─── POP-ZORION-014: ZORION TI & SUPORTE ───────────────────────────────────
  {
    editionKey: "ti",
    codigo: "POP-ZORION-014",
    arquivo: "POP-ZORION-014_TI_e_Suporte.pdf",
    titulo: "Console de TI, Central de Chamados, Manutenção e Controle de Acessos",
    setor: "Tecnologia da Informação (TI)",
    versao: "3.5",
    objetivo:
      "Estabelecer os procedimentos da equipe de TI para atendimento de chamados abertos pelos módulos hospitalares, gestão da Base de Conhecimento, diagnósticos e correções auditadas, controle exclusivo de senhas/administradores e comunicação global de manutenção.",
    responsaveis: "Equipe de TI e Administradores do Sistema.",
    regrasSeguranca: [
      "Apenas a edição ZORION TI possui permissão de Administrador completo, criação de contas de administrador e reset/troca de senhas.",
      "O banner de senha provisória de primeiro acesso aparece exclusivamente no ZORION TI.",
      "Todas as correções de dados, exportações, resets de senha e limpezas de logs exigem confirmação e são gravadas na Auditoria.",
    ],
    passos: [
      passo(
        "ti", "ti", "ti",
        "ti_painel", "#/TI?tab=painel",
        "Passo 1 — Painel TI (Indicadores e SLA)",
        "Visão geral de chamados abertos, SLA estourado, prioridades Alta/Crítica e volume por módulo",
        "Apresenta em tempo real (atualização automática a cada 15s) os chamados ativos, alertas de SLA vencido e distribuição por módulo e categoria.",
        [
          "Acesse o ZORION TI — o Painel TI abre como tela inicial.",
          "Acompanhe os cartões de 'SLA Estourado' e 'Alta / Crítica' para priorizar atendimentos urgentes.",
        ],
        "Usuários de todos os outros módulos abrem chamados pelo botão 'Suporte TI' no topo da tela ou pelo canal 'Suporte TI' no chat."
      ),
      passo(
        "ti", "ti", "ti",
        "ti_chamados", "#/TI?tab=chamados",
        "Passo 2 — Fila de Chamados, Ciclo de Vida e Vínculo com Base de Conhecimento",
        "Fila de chamados com filtros, timeline de interações, notas internas e seletor de artigos da Base (KB)",
        "Permite filtrar por status/prioridade, assumir chamados, alternar status (Aberto → Em análise → Aguardando solicitante → Resolvido → Fechado / Reaberto) e responder com comentários públicos ou notas internas.",
        [
          "Clique em 'Chamados' no menu lateral e selecione um chamado na fila.",
          "Clique em 'Assumir' para atribuir o atendimento a você e atualize o status conforme o andamento.",
          "Use o seletor 'Inserir artigo da Base (KB)...' para anexar rapidamente um tutorial na resposta.",
          "Cada alteração de status ou comentário público envia notificação automática de volta ao solicitante.",
        ],
        "Notas internas (ícone de cadeado) ficam visíveis exclusivamente para a equipe de TI."
      ),
      passo(
        "ti", "ti", "ti",
        "ti_kb", "#/TI?tab=kb",
        "Passo 3 — Base de Conhecimento",
        "Biblioteca de guias e soluções passo a passo organizadas por módulo e tags",
        "Centraliza tutoriais ('como fazer') para reduzir chamados repetitivos e padronizar respostas.",
        [
          "Clique em 'Base de Conhecimento' no menu lateral.",
          "Clique em 'Novo Artigo' para publicar guias por módulo e categoria, ou edite artigos existentes.",
        ],
        "Os artigos publicados ficam disponíveis imediatamente no seletor dentro dos chamados."
      ),
      passo(
        "ti", "ti", "ti",
        "ti_manutencao", "#/TI?tab=manutencao",
        "Passo 4 — Manutenção do Sistema, Integridade e Aviso Global",
        "Diagnóstico PostgreSQL e Tracker HL7, checagem de integridade, exportação JSON e aviso global de manutenção",
        "Concentra testes de conectividade, validação de estoque x lotes, detecção de duplicados ANVISA, exportação de tabelas, limpeza de auditoria antiga e publicação de banner global/modo somente leitura.",
        [
          "Use 'Testar PostgreSQL' e 'Testar Tracker HL7' para diagnosticar latência e falhas de rede.",
          "Clique em 'Executar Checagem' para auditar contagens, saldos negativos, divergências de lotes e duplicados.",
          "Para janelas de manutenção, ative o banner global (e opcionalmente o modo somente leitura) no cartão 'Aviso Global & Modo Manutenção'.",
        ],
        "Quando o modo somente leitura está ativo, todos os outros módulos exibem o aviso e bloqueiam gravações até a TI desativar."
      ),
      passo(
        "ti", "ti", "ti",
        "ti_usuarios", "#/TI?tab=usuarios",
        "Passo 5 — Usuários & Acessos (Exclusivo TI)",
        "Gestão de contas, cadastro de administradores, reset de senha com troca obrigatória e bloqueio de acesso",
        "Permite à TI cadastrar usuários de qualquer perfil, gerar senhas provisórias seguras com cópia automática, forçar troca no próximo login e bloquear/desbloquear contas.",
        [
          "Clique em 'Usuários & Acessos' no menu lateral e busque o colaborador.",
          "Clique em 'Resetar Senha' para gerar uma senha provisória e forçar a troca no próximo login.",
          "Use 'Bloquear' para revogar imediatamente o acesso de colaboradores desligados.",
        ],
        "O módulo RH não pode alterar senhas nem criar contas de Administrador — essas ações são exclusivas desta tela."
      ),
      passo(
        "ti", "ti", "ti",
        "ti_auditoria", "#/TI?tab=auditoria",
        "Passo 6 — Auditoria & Logs (Filtro por Data)",
        "Consulta completa da trilha de auditoria do sistema com busca e filtro por intervalo de datas",
        "Exibe todas as ações registradas automaticamente pelas entidades do Zorion, com atualização automática e filtros por período e texto.",
        [
          "Clique em 'Auditoria & Logs' no menu lateral.",
          "Selecione a Data inicial, Data final ou digite um termo de busca (usuário, entidade ou ação).",
        ],
        "Ideal para rastrear movimentações críticas de estoque, prescrições e alterações de acesso."
      ),
      passo(
        "ti", "ti", "ti",
        "ti_config", "#/TI?tab=config",
        "Passo 7 — Configurações TI (SLA, Categorias e Plantão)",
        "Personalização dos prazos de SLA por prioridade, lista de categorias e contatos do plantão TI",
        "Define as regras operacionais da Central de Chamados persistidas no PostgreSQL.",
        [
          "Clique em 'Configurações TI' no menu lateral.",
          "Ajuste os prazos de SLA (em horas), adicione ou remova categorias e informe o plantonista atual.",
          "Clique em 'Salvar Configurações TI'.",
        ],
        "Todas as alterações de configuração ficam gravadas na auditoria do sistema."
      ),
    ],
  },
];

