import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "docs", "pops");
const SHOTS_DIR = path.join(OUT_DIR, "screenshots");
const BASE_PORT = 5199;

fs.mkdirSync(SHOTS_DIR, { recursive: true });

// ─── Dados fictícios (100% LGPD-safe) para ilustrar todas as 12 edições ──────
const HOJE = new Date().toISOString().slice(0, 10);
const AGORA = new Date().toISOString();
const ONTEM = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const HA_5_DIAS = new Date(Date.now() - 5 * 86400000).toISOString();
const VAL_60D = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
const VAL_20D = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);

const MOCK_TABLES = {
  Ala: [
    { id: "ala-1", nome: "Ala A — Clínica Masculina", leitos: 20, descricao: "Internação Psiquiátrica Masculina" },
    { id: "ala-2", nome: "Ala B — Clínica Feminina", leitos: 18, descricao: "Internação Psiquiátrica Feminina" },
    { id: "ala-3", nome: "Ala C — Observação / Agudos", leitos: 10, descricao: "Cuidados Intensivos Psiquiátricos" },
  ],
  Paciente: [
    {
      id: "pac-1",
      nome: "MARIA APARECIDA DA SILVA (EXEMPLO)",
      prontuario: "2026-00412",
      data_nascimento: "1978-05-14",
      idade: 48,
      sexo: "Feminino",
      alaId: "ala-2",
      alaNome: "Ala B — Clínica Feminina",
      leito: "04",
      status: "Ativo",
      alergias: "Dipirona",
    },
    {
      id: "pac-2",
      nome: "JOAO CARLOS PEREIRA (EXEMPLO)",
      prontuario: "2026-00389",
      data_nascimento: "1985-11-02",
      idade: 41,
      sexo: "Masculino",
      alaId: "ala-1",
      alaNome: "Ala A — Clínica Masculina",
      leito: "11",
      status: "Ativo",
      alergias: "",
    },
    {
      id: "pac-3",
      nome: "ANA LUCIA FERREIRA (EXEMPLO)",
      prontuario: "2026-00455",
      data_nascimento: "1991-02-20",
      idade: 35,
      sexo: "Feminino",
      alaId: "ala-3",
      alaNome: "Ala C — Observação / Agudos",
      leito: "02",
      status: "Alta",
      dataAlta: HOJE,
    },
  ],
  RecepcaoAcolhimento: [
    {
      id: "aco-1",
      paciente_id: "pac-1",
      paciente_nome: "MARIA APARECIDA DA SILVA (EXEMPLO)",
      prontuario: "2026-00412",
      origem: "SAMU / UPA Lins",
      data_chegada: AGORA,
      status: "Aguardando Enfermagem",
      prioridade: "Alta",
      recepcionista_nome: "Equipe Recepção (Exemplo)",
      created_at: AGORA,
    },
    {
      id: "aco-2",
      paciente_id: "pac-2",
      paciente_nome: "JOAO CARLOS PEREIRA (EXEMPLO)",
      prontuario: "2026-00389",
      origem: "Demanda Espontânea",
      data_chegada: AGORA,
      status: "Internado",
      prioridade: "Normal",
      recepcionista_nome: "Equipe Recepção (Exemplo)",
      created_at: AGORA,
    },
  ],
  Visita: [
    {
      id: "vis-1",
      pacienteId: "pac-1",
      pacienteNome: "MARIA APARECIDA DA SILVA (EXEMPLO)",
      visitanteNome: "CARLOS EDUARDO SILVA (EXEMPLO)",
      tipoDocumento: "RG",
      documentoNumero: "34.567.890-1",
      parentesco: "Filho",
      dataHoraEntrada: AGORA,
      status: "Em Andamento",
      observacoes: "Etiqueta adesiva emitida na portaria.",
      created_at: AGORA,
    },
    {
      id: "vis-2",
      pacienteId: "pac-2",
      pacienteNome: "JOAO CARLOS PEREIRA (EXEMPLO)",
      visitanteNome: "SANDRA REGINA PEREIRA (EXEMPLO)",
      tipoDocumento: "CPF",
      documentoNumero: "123.456.789-00",
      parentesco: "Esposa",
      dataHoraEntrada: AGORA,
      dataHoraSaida: AGORA,
      status: "Finalizada",
      created_at: AGORA,
    },
  ],
  RestricaoVisita: [
    {
      id: "res-1",
      paciente_id: "pac-2",
      paciente_nome: "JOAO CARLOS PEREIRA (EXEMPLO)",
      tipo_restricao: "Pessoa Específica",
      visitante_bloqueado_nome: "ROBERTO ALVES (EXEMPLO)",
      visitante_bloqueado_doc: "44.112.900-X",
      motivo: "Medida protetiva / orientação do Serviço Social durante estabilização clínica.",
      origem: "Serviço Social",
      status: "Ativa",
      data_inicio: ONTEM,
      registrado_por: "Assistente Social (Exemplo)",
      created_at: AGORA,
    },
    {
      id: "res-2",
      paciente_id: "pac-1",
      paciente_nome: "MARIA APARECIDA DA SILVA (EXEMPLO)",
      tipo_restricao: "Somente Acompanhante Autorizado",
      visitante_bloqueado_nome: "",
      motivo: "Avaliação psiquiátrica inicial — liberar apenas familiares cadastrados no prontuário.",
      origem: "Médico",
      status: "Ativa",
      data_inicio: HOJE,
      registrado_por: "Dr. Carlos Mendes (Exemplo)",
      created_at: AGORA,
    },
  ],
  TermoPertences: [
    {
      id: "per-1",
      paciente_id: "pac-3",
      paciente_nome: "ANA LUCIA FERREIRA (EXEMPLO)",
      prontuario: "2026-00455",
      origem: "Recepção",
      itens_json: JSON.stringify([
        { descricao: "Celular Samsung preto c/ capa", quantidade: 1, estado: "Funcionando" },
        { descricao: "Carteira com RG e Cartão SUS", quantidade: 1, estado: "Íntegro" },
        { descricao: "Relógio analógico prateado", quantidade: 1, estado: "Bom estado" },
      ]),
      status: "Em Guarda",
      recebido_por: "Recepcionista Plantão",
      data_recebimento: AGORA,
      observacoes: "Lacrado no envelope nº 042 — cofre da portaria.",
      created_at: AGORA,
    },
    {
      id: "per-2",
      paciente_id: "pac-1",
      paciente_nome: "MARIA APARECIDA DA SILVA (EXEMPLO)",
      prontuario: "2026-00412",
      origem: "NIR",
      itens_json: JSON.stringify([
        { descricao: "Óculos de grau com estojo", quantidade: 1, estado: "Íntegro" },
      ]),
      status: "Devolvido",
      recebido_por: "Equipe NIR",
      devolvido_por: "Recepcionista Plantão",
      retirado_por: "Carlos Eduardo Silva (Filho)",
      data_recebimento: HA_5_DIAS,
      data_devolucao: AGORA,
      created_at: HA_5_DIAS,
    },
  ],
  NIRAlta: [
    {
      id: "alta-1",
      paciente_id: "pac-3",
      paciente_nome: "ANA LUCIA FERREIRA (EXEMPLO)",
      tipo: "Hospitalar",
      data_prevista: HOJE,
      status: "Confirmada",
      resumo: "Alta médica assinada após estabilização. Aguardando devolução de pertences na portaria.",
      created_at: AGORA,
    },
    {
      id: "alta-2",
      paciente_id: "pac-2",
      paciente_nome: "JOAO CARLOS PEREIRA (EXEMPLO)",
      tipo: "Hospitalar",
      data_prevista: HOJE,
      status: "Prevista",
      resumo: "Previsão de alta após avaliação da tarde.",
      created_at: AGORA,
    },
  ],
  NIRSolicitacao: [
    {
      id: "nsol-1",
      paciente_id: "pac-1",
      paciente_nome: "MARIA APARECIDA DA SILVA (EXEMPLO)",
      prontuario: "2026-00412",
      origem: "Pronto-socorro / UPA",
      tipo: "Internação de urgência",
      prioridade: "Urgente",
      ala_solicitada: "Ala B — Clínica Feminina",
      status: "Pendente",
      data_solicitacao: HOJE,
      created_at: AGORA,
    },
  ],
  PrescricaoPaciente: [
    {
      id: "pr-1",
      pacienteId: "pac-1",
      paciente_id: "pac-1",
      medicamentoId: "med-1",
      medicamento_id: "med-1",
      medicamentoNome: "HALOPERIDOL 5MG",
      posologia: "1 cp VO 12/12h",
      horarios_json: JSON.stringify([{ hora: "08:00", dose: 1 }, { hora: "20:00", dose: 1 }]),
      status: "Ativo",
      medico_nome: "Dr. Carlos Mendes (Exemplo)",
      created_at: AGORA,
    },
    {
      id: "pr-2",
      pacienteId: "pac-2",
      paciente_id: "pac-2",
      medicamentoId: "med-2",
      medicamento_id: "med-2",
      medicamentoNome: "DIAZEPAM 10MG",
      posologia: "1 cp VO à noite",
      horarios_json: JSON.stringify([{ hora: "22:00", dose: 1 }]),
      status: "Ativo",
      medico_nome: "Dr. Carlos Mendes (Exemplo)",
      created_at: AGORA,
    },
  ],
  Medicamento: [
    {
      id: "med-1",
      codigo: "MED-0104",
      nome: "HALOPERIDOL 5MG",
      principio_ativo: "Haloperidol",
      concentracao: "5mg",
      apresentacao: "Comprimido",
      unidade_medida: "CP",
      categoria: "Psicotrópicos",
      estoque_atual: 420,
      estoque_satelite: 24,
      estoque_minimo: 60,
      padronizado: true,
      portaria_344: true,
      is_mav: false,
      ativo: true,
    },
    {
      id: "med-2",
      codigo: "MED-0218",
      nome: "DIAZEPAM 10MG",
      principio_ativo: "Diazepam",
      concentracao: "10mg",
      apresentacao: "Comprimido",
      unidade_medida: "CP",
      categoria: "Psicotrópicos",
      estoque_atual: 180,
      estoque_satelite: 18,
      estoque_minimo: 50,
      padronizado: true,
      portaria_344: true,
      is_mav: true,
      ativo: true,
    },
    {
      id: "med-3",
      codigo: "MED-0302",
      nome: "DIPIRONA SODICA 500MG",
      principio_ativo: "Dipirona",
      concentracao: "500mg",
      apresentacao: "Comprimido",
      unidade_medida: "CP",
      categoria: "Analgésicos",
      estoque_atual: 950,
      estoque_satelite: 160,
      estoque_minimo: 100,
      padronizado: true,
      portaria_344: false,
      is_mav: false,
      ativo: true,
    },
  ],
  Lote: [
    {
      id: "lot-1",
      medicamento_id: "med-1",
      numero_lote: "HAL-2026A",
      data_validade: VAL_60D,
      quantidade_atual: 420,
      quantidade_satelite: 24,
    },
    {
      id: "lot-2",
      medicamento_id: "med-2",
      numero_lote: "DZP-2026B",
      data_validade: VAL_20D,
      quantidade_atual: 180,
      quantidade_satelite: 18,
    },
    {
      id: "lot-3",
      medicamento_id: "med-3",
      numero_lote: "DIP-2026C",
      data_validade: VAL_60D,
      quantidade_atual: 950,
      quantidade_satelite: 160,
    },
  ],
  Entrada: [
    {
      id: "ent-1",
      medicamento_id: "med-1",
      medicamento_nome: "HALOPERIDOL 5MG",
      quantidade: 500,
      numero_lote: "HAL-2026A",
      nota_fiscal: "NF-004821",
      data_entrada: HA_5_DIAS,
      created_at: HA_5_DIAS,
    },
  ],
  Saida: [
    { id: "sai-1", medicamento_id: "med-1", medicamento_nome: "HALOPERIDOL 5MG", quantidade: 180, data_saida: HA_5_DIAS, created_at: HA_5_DIAS },
    { id: "sai-2", medicamento_id: "med-2", medicamento_nome: "DIAZEPAM 10MG", quantidade: 150, data_saida: HA_5_DIAS, created_at: HA_5_DIAS },
    { id: "sai-3", medicamento_id: "med-3", medicamento_nome: "DIPIRONA SODICA 500MG", quantidade: 240, data_saida: HA_5_DIAS, created_at: HA_5_DIAS },
  ],
  PedidoSatelite: [
    {
      id: "ped-1",
      codigo: "PED-842910",
      ala_nome: "Ala B — Clínica Feminina",
      status: "Pendente",
      prioridade: "Urgente",
      solicitante: "Farmácia Satélite",
      data_solicitacao: AGORA,
      itens_json: JSON.stringify([
        { medicamento_id: "med-1", medicamento_nome: "HALOPERIDOL 5MG", qtd_solicitada: 60, qtd_atendida: 60 },
        { medicamento_id: "med-2", medicamento_nome: "DIAZEPAM 10MG", qtd_solicitada: 40, qtd_atendida: 40 },
      ]),
      observacao: "Pedido de reposição de ciclo semanal.",
      created_at: AGORA,
    },
  ],
  PassagemPlantao: [
    {
      id: "pp-1",
      data_plantao: HOJE,
      turno: "Diurno",
      farmaceutico_responsavel: "Dra. Juliana Costa (Exemplo)",
      farmaceutico_sucessor: "Dr. Rafael Lima (Exemplo)",
      temperatura_geladeira: "4.8",
      observacoes: "Estoque de psicotrópicos conferido e lacrado. Sem intercorrências graves.",
      created_at: AGORA,
    },
  ],
  AlertaRiscoPaciente: [
    {
      id: "sen-1",
      paciente_id: "pac-1",
      paciente_nome: "MARIA APARECIDA DA SILVA (EXEMPLO)",
      prontuario: "2026-00412",
      ala_id: "ala-2",
      ala_nome: "Ala B — Clínica Feminina",
      leito: "04",
      tipo_risco: "queda",
      nivel: "vermelho",
      orientacao: "Paciente em ajuste de medicação sedativa — manter grades elevadas e acompanhar locomoção.",
      ativo: true,
      status: "Ativo",
      avaliado_por: "Enf. Patrícia Souza (Exemplo)",
      avaliado_em: AGORA,
      created_at: AGORA,
    },
    {
      id: "sen-2",
      paciente_id: "pac-2",
      paciente_nome: "JOAO CARLOS PEREIRA (EXEMPLO)",
      prontuario: "2026-00389",
      ala_id: "ala-1",
      ala_nome: "Ala A — Clínica Masculina",
      leito: "11",
      tipo_risco: "fuga_evasao",
      nivel: "vermelho",
      orientacao: "Solicitou saída sem alta médica — vigilância reforçada nas áreas comuns e portaria.",
      ativo: true,
      status: "Ativo",
      avaliado_por: "Dr. Carlos Mendes (Exemplo)",
      avaliado_em: AGORA,
      created_at: AGORA,
    },
    {
      id: "sen-3",
      paciente_id: "pac-1",
      paciente_nome: "MARIA APARECIDA DA SILVA (EXEMPLO)",
      prontuario: "2026-00412",
      ala_id: "ala-2",
      ala_nome: "Ala B — Clínica Feminina",
      leito: "04",
      tipo_risco: "alergia_grave",
      nivel: "laranja",
      orientacao: "Alergia confirmada a Dipirona — conferir pulseira vermelha antes de qualquer medicação.",
      ativo: true,
      status: "Ativo",
      avaliado_por: "Dr. Carlos Mendes (Exemplo)",
      avaliado_em: AGORA,
      created_at: AGORA,
    },
  ],
  ProtocoloContencao: [
    {
      id: "cont-1",
      paciente_id: "pac-2",
      paciente_nome: "JOAO CARLOS PEREIRA (EXEMPLO)",
      prontuario: "2026-00389",
      ala_nome: "Ala A — Clínica Masculina",
      leito: "11",
      tipo_intercorrencia: "Agitação Psicomotora",
      tipo_contencao: "Contenção Verbal + Química",
      justificativa_clinica: "Risco iminente de auto e heteroagressão após recusa de manejo verbal inicial.",
      medico_responsavel: "Dr. Carlos Mendes — CRM/SP 123456",
      status: "Em Monitoramento",
      data_inicio: AGORA,
      checagens_json: JSON.stringify([
        { horario: AGORA, pa: "120x80", fc: "84", spo2: "98%", perfusao: "Normal", responsavel: "Enf. Patrícia" },
      ]),
      created_at: AGORA,
    },
  ],
  Escala: [
    { id: "esc-1", nome: "Escala Enfermagem — Dezembro", equipe: "enfermagem", setor: "Alas A/B/C", data_inicio: ONTEM, data_fim: VAL_20D, status: "Publicada", created_at: AGORA },
    { id: "esc-2", nome: "Escala Médica — Dezembro", equipe: "medica", setor: "Plantão Clínico", data_inicio: ONTEM, data_fim: VAL_20D, status: "Publicada", created_at: AGORA },
    { id: "esc-3", nome: "Escala Farmácia — Dezembro", equipe: "farmacia", setor: "Farmácia Satélite", data_inicio: ONTEM, data_fim: VAL_20D, status: "Publicada", created_at: AGORA },
  ],
  EscalaItem: [
    { id: "ei-1", escala_id: "esc-1", funcionario_id: "usr-2", funcionario_nome: "Enf. Patrícia Souza (Exemplo)", funcao: "Enfermeira Responsável", data: HOJE, turno: "diurno", status: "Ativo" },
    { id: "ei-2", escala_id: "esc-2", funcionario_id: "usr-3", funcionario_nome: "Dr. Carlos Mendes (Exemplo)", funcao: "Médico Plantonista", data: HOJE, turno: "diurno", status: "Ativo" },
    { id: "ei-3", escala_id: "esc-3", funcionario_id: "usr-4", funcionario_nome: "Dra. Juliana Costa (Exemplo)", funcao: "Farmacêutica Satélite", data: HOJE, turno: "diurno", status: "Ativo" },
  ],
  Usuario: [
    { id: "usr-1", nome: "Equipe CAIS (Exemplo)", perfil: "coordenador", cargo: "Coordenador Geral", status: "Ativo", vinculo: "CLT", carga_horaria: "40h" },
    { id: "usr-2", nome: "Enf. Patrícia Souza (Exemplo)", perfil: "enfermeiro", cargo: "Enfermeira", coren: "COREN-SP 412890", status: "Ativo", vinculo: "CLT", carga_horaria: "12x36" },
    { id: "usr-3", nome: "Dr. Carlos Mendes (Exemplo)", perfil: "medico", cargo: "Médico Psiquiatra", crm: "CRM-SP 123456", status: "Ativo", vinculo: "CLT", carga_horaria: "20h" },
    { id: "usr-4", nome: "Dra. Juliana Costa (Exemplo)", perfil: "farmaceutico", cargo: "Farmacêutica", crf: "CRF-SP 78412", status: "Ativo", vinculo: "CLT", carga_horaria: "36h" },
    { id: "usr-5", nome: "Mariana Oliveira (Exemplo)", perfil: "assistente_social", cargo: "Assistente Social", status: "Ativo", vinculo: "CLT", carga_horaria: "30h" },
  ],
  SSAtendimento: [
    {
      id: "ssa-1",
      paciente_id: "pac-1",
      paciente_nome: "MARIA APARECIDA DA SILVA (EXEMPLO)",
      tipo: "Atendimento Familiar",
      data: HOJE,
      resumo: "Contato realizado com o filho Carlos para alinhamento de visitas e documentação previdenciária.",
      responsavel: "Mariana Oliveira (Exemplo)",
      status: "Concluído",
      created_at: AGORA,
    },
  ],
  TOAtendimento: [
    {
      id: "toa-1",
      paciente_id: "pac-2",
      paciente_nome: "JOAO CARLOS PEREIRA (EXEMPLO)",
      tipo: "Oficina Terapêutica",
      data: HOJE,
      resumo: "Participação ativa em atividade grupal de organização de rotina e autonomia diária.",
      responsavel: "Terapeuta Ocupacional (Exemplo)",
      status: "Realizado",
      created_at: AGORA,
    },
  ],
};

// ─── Catálogo completo: 1 POP oficial dedicado para cada uma das 12 edições ──
export const POPS = [
  {
    editionKey: "central",
    codigo: "POP-ZORION-001",
    arquivo: "POP-ZORION-001_Farmacia_Central.pdf",
    titulo: "Operação do Módulo Farmácia Central (Almoxarifado e Distribuição)",
    setor: "Farmácia Central / Almoxarifado",
    versao: "3.5",
    objetivo:
      "Estabelecer o procedimento padrão para operação do módulo Farmácia Central no ZORION Saúde v2, abrangendo o acompanhamento do painel gerencial, recebimento de notas fiscais, atendimento aos pedidos da Farmácia Satélite, controle de lotes FEFO e prevenção de ruptura de estoque.",
    responsaveis: "Farmacêuticos da Central, Auxiliares de Almoxarifado e Responsável Técnico (RT).",
    regrasSeguranca: [
      "Conferir fisicamente lote, validade e quantidade antes de confirmar qualquer entrada de Nota Fiscal.",
      "Priorizar o envio à Farmácia Satélite dos lotes com vencimento mais próximo (critério FEFO).",
      "Acompanhar semanalmente o alerta de Previsão de Ruptura (CMD 30 dias) e exportar a Lista de Compras (CSV) para o setor de Compras/RT.",
    ],
    passos: [
      {
        id: "cen_dashboard",
        edition: "central",
        section: "estoque",
        selectedMod: "estoque_farmacia",
        hash: "#/Dashboard",
        titulo: "Passo 1 — Painel Geral da Farmácia Central",
        legenda: "Dashboard da Farmácia Central com indicadores em tempo real",
        oQueVe:
          "Os cartões superiores mostram o total de medicamentos cadastrados, saldo físico total em unidades, entradas e saídas do mês. Logo abaixo aparecem os alertas clicáveis de estoque mínimo e lotes próximos do vencimento, seguidos pelos gráficos de movimentação dos últimos 6 meses.",
        instrucoes: [
          "Ao iniciar o expediente, abra o ZORION Central e faça login com seu usuário individual.",
          "Observe os 3 alertas coloridos no meio da tela: itens no estoque mínimo, lotes vencendo em 120 dias e lotes vencidos com saldo.",
          "Utilize os botões rápidos no canto superior direito (Nova Entrada, Ver Estoque e Vencimentos) para ir direto às rotinas diárias.",
          "Na barra superior, clique em 'Plantão Hoje' sempre que precisar confirmar quem está escalado na Satélite ou nas Alas.",
        ],
        dica: "Use o atalho Ctrl+K em qualquer tela para pesquisar e abrir rapidamente qualquer página do sistema sem precisar navegar pelo menu.",
      },
      {
        id: "cen_estoque",
        edition: "central",
        section: "estoque",
        selectedMod: "estoque_farmacia",
        hash: "#/Estoque",
        titulo: "Passo 2 — Estoque Central, Lotes e Previsão de Ruptura (CMD 30d)",
        legenda: "Estoque Central com painel de Previsão de Ruptura e exportação de Lista de Compras",
        oQueVe:
          "No topo da tela, o card de Previsão de Ruptura calcula o Consumo Médio Diário (CMD) dos últimos 30 dias e estima em quantos dias o saldo atual vai acabar. Abaixo, a lista de medicamentos permite expandir cada item para consultar lotes, validades e efetuar ajustes.",
        instrucoes: [
          "No menu lateral esquerdo, clique em Estoque.",
          "Verifique o card Previsão de Ruptura de Estoque: itens com badge vermelho possuem cobertura igual ou inferior a 7 dias; em amarelo, de 8 a 15 dias.",
          "Clique em 'Ver itens' para inspecionar o CMD, saldo atual e a sugestão de compra para 15 dias, ou clique em 'Lista de Compras (CSV)' para gerar a planilha pronta para encaminhar ao setor de compras.",
          "Use o campo de busca ou o filtro de status (Estoque baixo, Próximo a vencer, Vencidos) para localizar lotes específicos e imprimir relatórios em A4.",
        ],
        dica: "Sempre que um medicamento entrar na faixa crítica (≤ 7 dias), comunique imediatamente o Responsável Técnico (RT) para priorizar a reposição.",
      },
      {
        id: "cen_movimentacoes",
        edition: "central",
        section: "estoque",
        selectedMod: "estoque_farmacia",
        hash: "#/Movimentacoes?tab=pedidos_satelite",
        titulo: "Passo 3 — Atendimento aos Pedidos da Farmácia Satélite",
        legenda: "Tela de Movimentações com aba Pedidos Satélite para separação e envio",
        oQueVe:
          "Esta tela concentra os pedidos enviados pela Farmácia Satélite (incluindo pedidos urgentes e pedidos automáticos de reposição). Cada pedido exibe o código, prioridade, setor solicitante e itens a separar.",
        instrucoes: [
          "No menu lateral, passe o mouse em Movimentações e clique em Pedidos Satélite (ou Entradas para registrar novas notas fiscais).",
          "Localize os pedidos com status 'Pendente' — pedidos com selo 'Urgente' ou código 'AUTO-' têm prioridade de separação.",
          "Abra o pedido, confira a quantidade solicitada, selecione o lote FEFO e confirme o atendimento para transferir o saldo automaticamente para o estoque da Satélite.",
        ],
        dica: "Nunca entregue medicamentos fisicamente para a Satélite sem confirmar o atendimento no ZORION, pois isso garante a rastreabilidade do lote e a acurácia do inventário.",
      },
    ],
  },
  {
    editionKey: "satelite",
    codigo: "POP-ZORION-002",
    arquivo: "POP-ZORION-002_Farmacia_Satelite.pdf",
    titulo: "Operação do Módulo Farmácia Satélite (Dispensação, Ruptura e Plantão)",
    setor: "Farmácia Satélite",
    versao: "3.5",
    objetivo:
      "Padronizar a rotina diária da Farmácia Satélite no ZORION Saúde v2: monitoramento do painel de dispensação, controle de estoque satélite com pedido automático de reposição à Central e registro formal da Passagem de Plantão.",
    responsaveis: "Farmacêuticos da Satélite e Auxiliares de Farmácia.",
    regrasSeguranca: [
      "Respeitar sempre a etiqueta verde 'FEFO 1º' ao separar medicamentos por lote.",
      "Nunca fracionar ou dispensar doses fora da prescrição médica vigente (atenção aos medicamentos MAV e Portaria 344).",
      "Registrar obrigatoriamente a temperatura da geladeira e o checklist completo em toda Passagem de Plantão.",
    ],
    passos: [
      {
        id: "sat_painel",
        edition: "satelite",
        section: "satelite",
        selectedMod: "farmacia_satelite",
        hash: "#/Satelite",
        titulo: "Passo 1 — Painel Geral da Farmácia Satélite",
        legenda: "Painel principal da Farmácia Satélite com indicadores operacionais",
        oQueVe:
          "O Painel da Satélite reúne os principais indicadores do turno: pacientes ativos, dispensações, alertas de prescrições novas/alteradas e acesso rápido às movimentações e à Portaria 344.",
        instrucoes: [
          "Abra o ZORION Satélite e valide sua entrada com login individual.",
          "Confira no topo os avisos de novas prescrições, alterações de dose ou altas médicas notificadas pela equipe clínica.",
          "Utilize o menu lateral para acessar Pacientes (dispensação por leito), Movimentações (saídas e passagem de plantão), Portaria 344, Estoque e Balanço.",
        ],
        dica: "Mantenha atenção ao sino de notificações na barra superior: toda alta médica ou alteração urgente gera um alerta imediato para suspender a separação desnecessária.",
      },
      {
        id: "sat_estoque",
        edition: "satelite",
        section: "satelite",
        selectedMod: "farmacia_satelite",
        hash: "#/SateliteEstoque",
        titulo: "Passo 2 — Estoque Satélite, Previsão de Ruptura e Pedido Automático",
        legenda: "Estoque Satélite com cálculo de cobertura em dias e botão Gerar Pedido Automático",
        oQueVe:
          "No topo aparece o card 'Previsão de Ruptura de Estoque (CMD 30 dias)' com a contagem exata de itens críticos (≤ 7 dias) e o botão azul 'Gerar Pedido Automático'. Abaixo, cada medicamento mostra o saldo na Satélite comparado ao saldo disponível na Central, com selos MAV e Portaria 344.",
        instrucoes: [
          "Clique em Estoque no menu lateral esquerdo.",
          "Observe o card de Previsão de Ruptura: clique em 'Ver itens' para visualizar os dias restantes de estoque e a sugestão de reposição para 15 dias.",
          "Para repor os itens críticos com 1 clique, clique em 'Gerar Pedido Automático' — o sistema cria imediatamente um pedido urgente (código AUTO-XXXXXX) na fila da Farmácia Central.",
          "Clique sobre qualquer medicamento na lista para expandir seus lotes e confirmar qual lote está marcado como 'FEFO 1º'.",
        ],
        dica: "Use os botões de filtro rápido ('Estoque Baixo', 'MAV', 'Portaria 344', 'Vencimentos Próximos') para fazer auditorias rápidas de prateleira em segundos.",
      },
      {
        id: "sat_plantao",
        edition: "satelite",
        section: "satelite",
        selectedMod: "farmacia_satelite",
        hash: "#/SateliteMovimentacoes?tab=passagem_plantao",
        titulo: "Passo 3 — Passagem de Plantão da Farmácia Satélite",
        legenda: "Tela de Passagem de Plantão com turno, temperatura da geladeira, checklist e impressão A4",
        oQueVe:
          "A tela organiza a troca de turno em blocos claros: seleção de turno (Diurno/Noturno), faixa ao vivo de pendências, checklist de 5 verificações obrigatórias + temperatura da geladeira, registro de ocorrências com modelos rápidos e identificação do farmacêutico sucessor.",
        instrucoes: [
          "No menu lateral, acesse Movimentações → Passagem de Plantão.",
          "Selecione o turno que está sendo encerrado (Diurno 07h–19h ou Noturno 19h–07h) e registre a temperatura atual da geladeira de termolábeis.",
          "Marque cada item do checklist de conferência (armário de psicotrópicos, pedidos pendentes, validades e pendências das alas).",
          "Registre qualquer intercorrência relevante, preencha o nome do farmacêutico que está assumindo o plantão e clique em Salvar.",
          "Se desejar arquivar fisicamente ou enviar no grupo interno, utilize os botões Imprimir A4 ou Copiar Resumo.",
        ],
        dica: "Os modelos rápidos de ocorrência agilizam o preenchimento nos plantões mais corridos e padronizam a linguagem técnica entre turnos.",
      },
    ],
  },
  {
    editionKey: "rt",
    codigo: "POP-ZORION-003",
    arquivo: "POP-ZORION-003_Responsavel_Tecnico.pdf",
    titulo: "Operação do Módulo Responsável Técnico (RT, Portaria 344 e Compras)",
    setor: "Responsável Técnico — Farmácia Hospitalar",
    versao: "3.5",
    objetivo:
      "Orientar o Farmacêutico Responsável Técnico (RT) na supervisão global da farmácia, auditoria do Livro de Registro da Portaria 344/98, gestão de vencimentos/perdas e planejamento de compras por MMC.",
    responsaveis: "Farmacêutico Responsável Técnico (RT) e Coordenação de Farmácia.",
    regrasSeguranca: [
      "Conferir periodicamente o Livro de Registro (Portaria 344/98) garantindo rastreabilidade integral de psicotrópicos e entorpecentes.",
      "Monitorar lotes com vencimento inferior a 90 dias para remanejamento, empréstimo inter-hospitalar ou plano de consumo prioritário.",
      "Validar os relatórios de MMC e Previsão de Ruptura antes de encaminhar requisições de compra à Diretoria.",
    ],
    passos: [
      {
        id: "rt_dashboard",
        edition: "rt",
        section: "rt",
        selectedMod: "responsavel_tecnico",
        hash: "#/ResponsavelTecnico",
        titulo: "Passo 1 — Dashboard do Responsável Técnico (RT)",
        legenda: "Painel executivo do RT com indicadores regulatórios e de estoque",
        oQueVe:
          "O Dashboard RT consolida a saúde dos estoques Central e Satélite, alertas sanitários, medicamentos controlados (Portaria 344), vencimentos críticos e atalhos diretos para auditoria e compras.",
        instrucoes: [
          "Acesse o ZORION RT com seu login de Responsável Técnico.",
          "Analise os indicadores de conformidade, rupturas iminentes e itens próximos ao vencimento.",
          "Pelo menu lateral, navegue entre Portaria 344, Vencimentos & Perdas, Compras (MMC), Estoque Central, Estoque Satélite e Empréstimos.",
        ],
        dica: "O módulo RT oferece visão simultânea da Farmácia Central e da Satélite sem precisar trocar de aplicativo.",
      },
      {
        id: "rt_livro344",
        edition: "rt",
        section: "rt",
        selectedMod: "responsavel_tecnico",
        hash: "#/LivroRegistro",
        titulo: "Passo 2 — Livro de Registro (Portaria 344/98)",
        legenda: "Livro de Registro de medicamentos sujeitos a controle especial (Portaria 344)",
        oQueVe:
          "Exibe toda a movimentação auditável (entradas, saídas, balanços e perdas) de medicamentos controlados pela Portaria 344/98, com filtros por período, substância e opção de impressão oficial.",
        instrucoes: [
          "No menu lateral do RT, clique em Portaria 344.",
          "Selecione o medicamento controlado e o intervalo de datas desejado para auditoria.",
          "Verifique os saldos anteriores, entradas por nota fiscal, saídas por dispensação e o saldo final físico.",
          "Gere a impressão oficial sempre que necessário para conferência de Vigilância Sanitária ou balanço trimestral/anual.",
        ],
        dica: "Qualquer divergência encontrada no balanço físico da Satélite deve ser registrada com justificativa formal para manter a integridade do Livro 344.",
      },
      {
        id: "rt_vencimentos",
        edition: "rt",
        section: "rt",
        selectedMod: "responsavel_tecnico",
        hash: "#/Vencimentos",
        titulo: "Passo 3 — Controle de Vencimentos & Perdas",
        legenda: "Painel de Vencimentos e gestão preventiva de lotes próximos da validade",
        oQueVe:
          "Lista todos os lotes classificados por janela de vencimento (vencidos, ≤ 30 dias, ≤ 60 dias e ≤ 90 dias), permitindo atuação preventiva para zerar perdas financeiras e sanitárias.",
        instrucoes: [
          "Clique em Vencimentos & Perdas no menu lateral.",
          "Filtre inicialmente por lotes vencendo em 30 e 60 dias para definir ações de consumo prioritário ou permuta/empréstimo.",
          "Lotes já vencidos devem ser segregados fisicamente em área de quarentena e baixados com registro formal de perda/descarte.",
        ],
        dica: "Acompanhe esta tela toda segunda-feira para evitar surpresas no fechamento do mês.",
      },
    ],
  },
  {
    editionKey: "diretoria",
    codigo: "POP-ZORION-004",
    arquivo: "POP-ZORION-004_Diretoria.pdf",
    titulo: "Operação do Módulo Diretoria (Painel Executivo Somente Leitura)",
    setor: "Diretoria Hospitalar / Gestão",
    versao: "3.5",
    objetivo:
      "Orientar a Diretoria na consulta rápida e segura aos indicadores estratégicos do hospital (estoque, consumo, ocupação de leitos e equipe de plantão) em ambiente 100% somente leitura.",
    responsaveis: "Diretor Técnico, Diretor Administrativo e Assessores de Diretoria.",
    regrasSeguranca: [
      "O módulo Diretoria opera com credencial PostgreSQL somente leitura — nenhuma visualização altera dados operacionais.",
      "Dados de pacientes exibidos em relatórios gerenciais devem respeitar rigorosamente a LGPD ao serem compartilhados externamente.",
    ],
    passos: [
      {
        id: "dir_painel",
        edition: "diretoria",
        section: "diretoria",
        selectedMod: "diretoria",
        hash: "#/Diretoria",
        titulo: "Passo 1 — Painel Executivo da Diretoria",
        legenda: "Painel da Diretoria com visão consolidada de estoque, consumo e operação hospitalar",
        oQueVe:
          "Apresenta visão consolidada em tempo real dos principais números do hospital, gráficos de evolução, alertas de abastecimento e acesso rápido ao quadro 'Plantão Hoje' no topo da tela.",
        instrucoes: [
          "Abra o ZORION Diretoria e informe seu usuário administrativo.",
          "Consulte os cards de resumo no topo para acompanhar imediatamente a situação geral da unidade.",
          "Clique no botão 'Plantão Hoje' na barra superior para visualizar rapidamente médicos, enfermeiros e farmacêuticos escalados no turno atual.",
          "Utilize os botões de impressão ou exportação quando precisar levar indicadores para reuniões de gestão ou prestação de contas à Secretaria de Saúde.",
        ],
        dica: "Por ser somente leitura, você pode navegar livremente por todos os indicadores e filtros sem risco de alterar registros assistenciais.",
      },
    ],
  },
  {
    editionKey: "rh",
    codigo: "POP-ZORION-005",
    arquivo: "POP-ZORION-005_Recursos_Humanos.pdf",
    titulo: "Operação do Módulo Recursos Humanos (Funcionários e Escalas de Plantão)",
    setor: "Recursos Humanos (RH) / Gestão de Pessoas",
    versao: "3.5",
    objetivo:
      "Padronizar o cadastro de colaboradores, o controle de situação funcional (Ativo, Férias, Afastado) e a publicação de Escalas de Plantão no ZORION Saúde v2, alimentando automaticamente o quadro 'Plantão Hoje' em todos os setores do hospital.",
    responsaveis: "Analistas de RH, Coordenação Administrativa e Chefias de Plantão.",
    regrasSeguranca: [
      "Manter o cadastro de cargos, conselhos de classe (CRM/COREN/CRF) e status funcional sempre atualizado.",
      "Publicar as escalas mensais com antecedência para que o botão 'Plantão Hoje' reflita corretamente quem está de serviço em cada turno.",
      "Desativar imediatamente o acesso de colaboradores desligados.",
    ],
    passos: [
      {
        id: "rh_painel",
        edition: "rh",
        section: "rh",
        selectedMod: "rh",
        hash: "#/RH",
        titulo: "Passo 1 — Gestão de Funcionários e Escalas de Plantão",
        legenda: "Módulo RH com cadastro de funcionários, equipes e gestão de escalas integradas",
        oQueVe:
          "O módulo RH reúne o diretório de funcionários (com filtros por equipe, vínculo e status) e as abas de Escalas de Plantão, onde é possível montar os turnos Diurno, Noturno, Manhã, Tarde e Folga por equipe.",
        instrucoes: [
          "Abra o ZORION RH e acesse a lista de Funcionários para cadastrar novos colaboradores ou atualizar status (Ativo, Férias, Afastado, Desligado).",
          "Acesse a aba de Escalas para criar ou editar a escala mensal de cada equipe (Médica, Enfermagem, Farmácia, Serviço Social, NIR e Administrativo).",
          "Defina o turno de cada profissional por data e salve com status 'Publicada'.",
          "Assim que publicada, a escala aparece automaticamente no botão 'Plantão Hoje' na barra superior de todos os módulos do hospital.",
        ],
        dica: "O sistema detecta automaticamente conflitos de escala (mesmo profissional escalado em dois turnos incompatíveis no mesmo dia) antes de publicar.",
      },
    ],
  },
  {
    editionKey: "medico",
    codigo: "POP-ZORION-006",
    arquivo: "POP-ZORION-006_Modulo_Medico.pdf",
    titulo: "Operação do Módulo Médico (Prescrição Segura, Restrição de Visitas e Contenção)",
    setor: "Corpo Clínico / Diretoria Clínica",
    versao: "3.5",
    objetivo:
      "Orientar o corpo médico na prescrição eletrônica com checagem automática de segurança (alergias, duplicidade e interações psiquiátricas), no cadastro de Restrições de Visita e no registro do Protocolo de Contenção / Intercorrência (CRM/COREN).",
    responsaveis: "Médicos Plantonistas, Psiquiatras e Clínicos.",
    regrasSeguranca: [
      "Avaliar sempre os alertas de alergia, duplicidade terapêutica e interação medicamentosa antes de confirmar a prescrição.",
      "Toda contenção mecânica ou química exige justificativa clínica registrada no protocolo e monitoramento periódico.",
      "Restrições de visita por motivo clínico devem ser registradas no sistema para bloqueio automático na portaria.",
    ],
    passos: [
      {
        id: "med_painel",
        edition: "medico",
        section: "medico",
        selectedMod: "medico",
        hash: "#/Medico?tab=painel",
        titulo: "Passo 1 — Visão Geral e Pacientes Internados",
        legenda: "Painel do Módulo Médico com resumo de pacientes internados, prescrições e alertas",
        oQueVe:
          "A tela inicial do Médico apresenta o resumo dos pacientes internados por ala, prescrições ativas, notificações pendentes e atalhos no menu lateral para Prescrições, Memorandos, Alertas Sentinela, Contenção e Restrição de Visitas.",
        instrucoes: [
          "Acesse o ZORION Médico com seu login e CRM cadastrados.",
          "Na Visão Geral, acompanhe os pacientes internados e verifique eventuais notificações enviadas pela Enfermagem ou Farmácia.",
          "Clique em Prescrições no menu lateral para criar, renovar ou suspender medicamentos — o sistema alerta automaticamente em caso de alergia registrada no paciente ou duplicidade de classe farmacológica.",
        ],
        dica: "Prescrições criadas ou alteradas recentemente recebem automaticamente o selo 'NOVO / ALTERADO' na tela da Enfermagem para destaque imediato no posto.",
      },
      {
        id: "med_restricoes",
        edition: "medico",
        section: "medico",
        selectedMod: "medico",
        hash: "#/Medico?tab=restricoes",
        titulo: "Passo 2 — Cadastro de Restrição / Bloqueio de Visitas",
        legenda: "Tela de Restrição de Visitas integrada em tempo real à Recepção",
        oQueVe:
          "Permite visualizar todas as restrições ativas e registrar novos bloqueios (Bloqueio Total, Pessoa Específica ou Somente Acompanhante Autorizado) com motivo clínico e data de início.",
        instrucoes: [
          "No menu lateral esquerdo, clique em Restrição de Visitas.",
          "Clique em Nova Restrição, selecione o paciente internado e defina o tipo de bloqueio.",
          "Caso seja bloqueio de pessoa específica, informe o nome e/ou documento do visitante.",
          "Descreva a justificativa clínica e clique em Salvar — a Recepção passará a bloquear automaticamente a emissão da etiqueta para esse visitante.",
          "Quando a restrição não for mais necessária, clique em Revogar para liberar novamente as visitas.",
        ],
        dica: "Tanto o Médico quanto o Serviço Social podem registrar e acompanhar restrições, garantindo comunicação instantânea com a portaria.",
      },
      {
        id: "med_contencao",
        edition: "medico",
        section: "medico",
        selectedMod: "medico",
        hash: "#/Medico?tab=contencao",
        titulo: "Passo 3 — Protocolo de Contenção / Intercorrência (CRM/COREN)",
        legenda: "Protocolo de Contenção com cronômetro de checagem a cada 30 minutos e relatório A4",
        oQueVe:
          "Centraliza os registros de crise psiquiátrica e contenção, exibindo em tempo real quais pacientes estão em monitoramento ativo, o tempo decorrido desde a última checagem de sinais vitais e o histórico completo.",
        instrucoes: [
          "Clique em Contenção / Intercorrência no menu lateral.",
          "Clique em Novo Protocolo, selecione o paciente, informe o tipo de intercorrência (ex.: Agitação Psicomotora), o tipo de contenção e a justificativa clínica obrigatória.",
          "Salve o registro: a Enfermagem visualiza o mesmo protocolo em tempo real para lançar as checagens de PA, FC, SpO2 e perfusão a cada 30 minutos.",
          "Ao finalizar o episódio, clique em Encerrar Protocolo e use Imprimir A4 para arquivar o termo assinado no prontuário físico.",
        ],
        dica: "Se uma checagem passar de 30 minutos em atraso, o sistema destaca automaticamente o cartão em alerta para intervenção imediata da equipe.",
      },
    ],
  },
  {
    editionKey: "enfermagem",
    codigo: "POP-ZORION-007",
    arquivo: "POP-ZORION-007_Modulo_Enfermagem.pdf",
    titulo: "Operação do Módulo Enfermagem (Aprazamento, Sinais Vitais e Sentinela)",
    setor: "Enfermagem / Posto Assistencial",
    versao: "3.5",
    objetivo:
      "Padronizar a checagem de medicações, o registro de sinais vitais, a confirmação de ciência dos Alertas Sentinela por turno e o acompanhamento de contenções pela equipe de Enfermagem no ZORION Saúde v2.",
    responsaveis: "Enfermeiros e Técnicos de Enfermagem.",
    regrasSeguranca: [
      "Conferir sempre os 9 certos da medicação e observar o selo 'NOVO / ALTERADO' em prescrições recentes.",
      "Confirmar ciência nos Alertas Sentinela ativos no início de cada turno (Diurno 07h–19h / Noturno 19h–07h).",
      "Em pacientes sob Protocolo de Contenção, registrar sinais vitais e perfusão rigorosamente a cada 30 minutos.",
    ],
    passos: [
      {
        id: "enf_painel",
        edition: "enfermagem",
        section: "enfermagem",
        selectedMod: "enfermagem",
        hash: "#/Enfermagem?tab=painel",
        titulo: "Passo 1 — Painel Assistencial de Enfermagem",
        legenda: "Painel principal da Enfermagem com visão das alas, pacientes e rotinas do turno",
        oQueVe:
          "Reúne o panorama das alas, pacientes ativos, medicações programadas e atalhos laterais para Folha de Aprazamento, Sinais Vitais, Balanço Hídrico, Anotações, Passagem de Plantão, Alertas Sentinela e Contenção.",
        instrucoes: [
          "Entre no ZORION Enfermagem utilizando seu login individual.",
          "Filtre pela sua ala de atuação para visualizar apenas os pacientes sob sua responsabilidade no plantão.",
          "Acompanhe no menu lateral as abas Medicações e Folha de Aprazamento para checar cada horário administrado.",
          "Registre evoluções e ocorrências em Anotações e finalize o turno em Passagem de Plantão.",
        ],
        dica: "Ao lado da barra de busca no topo, o botão 'Plantão Hoje' permite confirmar rapidamente qual médico e farmacêutico estão de plantão no turno.",
      },
      {
        id: "enf_sentinela",
        edition: "enfermagem",
        section: "enfermagem",
        selectedMod: "enfermagem",
        hash: "#/Enfermagem?tab=sentinela",
        titulo: "Passo 2 — Gestão e Ciência de Alertas Sentinela",
        legenda: "Gestão de Alertas Sentinela com registro de ciência no turno e filtro de reavaliação > 24h",
        oQueVe:
          "Lista todos os alertas ativos exibidos na TV do ZORION Sentinela (Risco de Queda, Agitação, Abstinência, Evasão, Autoagressão, Alergia Grave, Isolamento e Observação Especial), indicando se a equipe já deu ciência no turno atual e quais precisam de reavaliação (> 24h).",
        instrucoes: [
          "No menu lateral da Enfermagem, clique em Alertas Sentinela.",
          "Para criar um novo risco clínico, clique em Novo Alerta, selecione o paciente, escolha o tipo de risco e escreva a conduta assistencial.",
          "Nos alertas já ativos, clique em Confirmar Ciência no Turno para registrar formalmente que a equipe do plantão tomou conhecimento.",
          "Use o filtro de alertas com mais de 24h para reavaliar ou encerrar riscos que não se aplicam mais ao paciente.",
        ],
        dica: "Todo alerta vermelho criado ou editado aparece instantaneamente na TV do ZORION Sentinela com anúncio de voz em português.",
      },
    ],
  },
  {
    editionKey: "recepcao",
    codigo: "POP-ZORION-008",
    arquivo: "POP-ZORION-008_Recepcao_e_Portaria.pdf",
    titulo: "Operação do Módulo Recepção, Visitas, Etiqueta Adesiva, Pertences e Alta Segura",
    setor: "Recepção / Portaria",
    versao: "3.5",
    objetivo:
      "Padronizar o acolhimento de pacientes com foto, o controle de visitantes com verificação automática de restrições e impressão de etiqueta adesiva, a custódia de pertences e a conferência obrigatória de Alta Segura antes da saída na portaria.",
    responsaveis: "Recepcionistas e Auxiliares Administrativos da Portaria.",
    regrasSeguranca: [
      "Nunca liberar visita se o sistema exibir alerta vermelho de Restrição de Visita ativa.",
      "Emitir e entregar a etiqueta adesiva para todo visitante/acompanhante colar em local visível da roupa.",
      "Jamais liberar saída de paciente de alta com Termo de Pertences em status 'Em Guarda' sem realizar a devolução e colher assinatura.",
    ],
    passos: [
      {
        id: "rec_acolhimento",
        edition: "recepcao",
        section: "recepcao",
        selectedMod: "recepcao",
        hash: "#/Recepcao?tab=acolhimento",
        titulo: "Passo 1 — Acolhimento / Chegada do Paciente (com Foto)",
        legenda: "Tela de Acolhimento / Chegada na Recepção com registro de tempo de espera",
        oQueVe:
          "No topo, 4 indicadores mostram Pacientes Ativos, Leitos Ocupados, Altas Hoje e Visitas em Andamento. Abaixo, a fila de Acolhimento exibe cada paciente recém-chegado, sua origem (SAMU/UPA/Espontânea) e o tempo decorrido desde a chegada.",
        instrucoes: [
          "Ao receber um novo paciente, acesse Acolhimento / Chegada no menu lateral.",
          "Clique em Novo Acolhimento, preencha nome completo, prontuário/documento e origem do encaminhamento.",
          "Utilize a captura de foto pela webcam (ou envio de arquivo) para vincular a imagem do paciente — essa foto ajuda a Enfermagem e o Painel TV Sentinela a prevenir trocas de identidade.",
          "Salve o registro para que o NIR e a Enfermagem visualizem imediatamente a chegada.",
        ],
        dica: "Quanto mais completa a ficha na chegada (incluindo foto e telefone de familiar), mais rápido flui todo o atendimento clínico.",
      },
      {
        id: "rec_visitas",
        edition: "recepcao",
        section: "recepcao",
        selectedMod: "recepcao",
        hash: "#/Recepcao?tab=visitas",
        titulo: "Passo 2 — Registro de Visitas, Bloqueio Automático e Etiqueta Adesiva",
        legenda: "Controle de Visitas com botão Etiqueta (adesivo para roupa) e Registrar Saída",
        oQueVe:
          "Lista todas as visitas em andamento e finalizadas, com nome do visitante, documento, parentesco, paciente visitado, horário de entrada/saída e botões rápidos de Etiqueta e Registrar Saída.",
        instrucoes: [
          "Clique em Visitas no menu lateral e depois em Nova visita (ou Registrar visita).",
          "Selecione o paciente e digite o nome, documento (RG/CPF) e parentesco do visitante.",
          "Se houver Restrição de Visita cadastrada pelo Médico ou Serviço Social, um alerta vermelho surge imediatamente e o botão fica bloqueado ('Visita Bloqueada').",
          "Estando liberado, ao salvar a visita abre automaticamente o modal da Etiqueta Adesiva (formato térmico 90×55 mm ou A4 pontilhado) — imprima e oriente o visitante a colar na blusa/camisa.",
          "Enquanto a visita estiver ativa, o paciente aparece com o selo 'EM VISITA' no Painel TV Sentinela. Quando o visitante for embora, clique em Registrar saída.",
        ],
        dica: "Se o visitante perder a etiqueta ou precisar de segunda via, basta clicar no botão azul 'Etiqueta' na linha da visita para reimprimir na hora.",
      },
      {
        id: "rec_pertences",
        edition: "recepcao",
        section: "recepcao",
        selectedMod: "recepcao",
        hash: "#/Recepcao?tab=pertences",
        titulo: "Passo 3 — Termo de Guarda de Pertences e Valores",
        legenda: "Controle de Pertences & Valores com custódia Em Guarda, Devolução e impressão A4",
        oQueVe:
          "Registra e rastreia no banco de dados todos os bens deixados sob custódia do hospital (celulares, documentos, dinheiro, relógios, óculos), separando claramente o que está 'Em Guarda' do que já foi 'Devolvido'.",
        instrucoes: [
          "No menu lateral, clique em Pertences & Valores.",
          "Clique em Novo Termo, selecione o paciente e adicione cada item com descrição detalhada, quantidade e estado de conservação (ex.: 'Celular Samsung preto — funcionando').",
          "Salve o termo no banco de dados e clique em Imprimir A4 para gerar o documento oficial em 2 vias com assinatura do recepcionista e do paciente/acompanhante.",
          "Na devolução dos itens, localize o termo, clique em Registrar Devolução, informe quem retirou os pertences e confirme.",
        ],
        dica: "Todos os termos ficam salvos permanentemente no PostgreSQL e são cruzados automaticamente com a tela de Alta Segura.",
      },
      {
        id: "rec_alta_segura",
        edition: "recepcao",
        section: "recepcao",
        selectedMod: "recepcao",
        hash: "#/Recepcao?tab=alta_segura",
        titulo: "Passo 4 — Checklist de Alta Segura Integrado na Portaria",
        legenda: "Checklist de Alta Segura com 4 etapas integradas e bloqueio automático por Pertences",
        oQueVe:
          "Cada paciente em processo de alta aparece em um cartão com barra de 4 etapas integradas em tempo real: 1. Médico/NIR, 2. Enfermagem (sem prescrições ativas), 3. Farmácia Satélite e 4. Pertences. Pacientes com pertences ainda em guarda ficam destacados em vermelho.",
        instrucoes: [
          "Antes de liberar qualquer paciente de alta na portaria, abra a aba Alta Segura.",
          "Localize o paciente pelo nome ou prontuário e verifique se as 4 etapas estão verdes.",
          "Se aparecer o alerta vermelho 'DEVOLVER PERTENCES ANTES DA SAÍDA', o botão de liberação ficará travado — vá à aba Pertences & Valores, faça a entrega dos bens e registre a devolução.",
          "Com os pertences devolvidos e as etapas conferidas, clique no botão verde 'Confirmar Liberação na Portaria' para concluir a saída com rastreabilidade.",
        ],
        dica: "Essa trava elimina o risco de o paciente sair do hospital esquecendo celular, documentos ou valores no cofre da recepção.",
      },
    ],
  },
  {
    editionKey: "nir",
    codigo: "POP-ZORION-009",
    arquivo: "POP-ZORION-009_NIR_Regulacao.pdf",
    titulo: "Operação do Módulo NIR (Núcleo Interno de Regulação de Leitos)",
    setor: "Núcleo Interno de Regulação (NIR)",
    versao: "3.5",
    objetivo:
      "Padronizar a gestão de leitos, solicitações de internação, acolhimento, transferências internas/externas e o acompanhamento de altas previstas e Alta Segura no módulo NIR.",
    responsaveis: "Reguladores do NIR, Enfermeiros do NIR e Coordenação de Regulação.",
    regrasSeguranca: [
      "Manter o Mapa de Leitos (ocupados, bloqueados por limpeza/isolamento e livres) atualizado em tempo real.",
      "Registrar altas previstas assim que sinalizadas pela equipe médica para otimizar o giro de leitos.",
      "Conferir pendências de Pertences na aba Alta Segura antes de encerrar o fluxo de saída.",
    ],
    passos: [
      {
        id: "nir_painel",
        edition: "nir",
        section: "nir",
        selectedMod: "nir",
        hash: "#/NIR?tab=painel",
        titulo: "Passo 1 — Painel do NIR, Solicitações e Altas Previstas",
        legenda: "Painel principal do NIR com taxa de ocupação, solicitações pendentes e altas previstas",
        oQueVe:
          "Exibe a taxa de ocupação hospitalar, leitos livres, solicitações de vaga pendentes e a lista de altas previstas para liberação rápida de leito.",
        instrucoes: [
          "Abra o ZORION NIR com suas credenciais de regulador.",
          "No Painel inicial, verifique as solicitações pendentes ordenadas por prioridade (Urgente/Prioritária) e as altas previstas para o dia.",
          "Use o menu lateral para acessar Acolhimento, Pertences & Valores, Mapa de Leitos, Fila de Espera, Transferências, Altas, Alta Segura e Indicadores.",
        ],
        dica: "O NIR compartilha a mesma base de Acolhimento, Pertences e Alta Segura com a Recepção em tempo real.",
      },
      {
        id: "nir_leitos",
        edition: "nir",
        section: "nir",
        selectedMod: "nir",
        hash: "#/NIR?tab=leitos",
        titulo: "Passo 2 — Mapa de Leitos em Tempo Real",
        legenda: "Mapa de Leitos por ala com contagem de ocupados, bloqueados e disponíveis",
        oQueVe:
          "Mostra o total de leitos do hospital divididos por ala, identificando cada paciente internado, leitos bloqueados (limpeza/manutenção) e vagas livres.",
        instrucoes: [
          "Clique em Mapa de Leitos no menu lateral do NIR.",
          "Avalie a disponibilidade por ala (Clínica Masculina, Clínica Feminina, Observação/Agudos) antes de autorizar uma nova internação ou transferência.",
          "Utilize a aba Altas e Alta Segura para acompanhar a desocupação efetiva do leito até a saída na portaria.",
        ],
        dica: "Manter bloqueios de higienização registrados evita que dois pacientes sejam alocados no mesmo leito simultaneamente.",
      },
    ],
  },
  {
    editionKey: "servico_social",
    codigo: "POP-ZORION-010",
    arquivo: "POP-ZORION-010_Servico_Social.pdf",
    titulo: "Operação do Módulo Serviço Social (Atendimentos e Restrição de Visitas)",
    setor: "Serviço Social",
    versao: "3.5",
    objetivo:
      "Orientar Assistentes Sociais no registro de estudos sociais, atendimentos familiares, encaminhamentos à rede socioassistencial e cadastro de Restrições de Visita integradas à Recepção.",
    responsaveis: "Assistentes Sociais e Coordenação de Serviço Social.",
    regrasSeguranca: [
      "Registrar imediatamente no sistema qualquer medida protetiva ou restrição familiar de visitação.",
      "Preservar o sigilo ético-profissional nos registros de Estudo Social e atendimentos.",
    ],
    passos: [
      {
        id: "ss_painel",
        edition: "servico_social",
        section: "servico_social",
        selectedMod: "servico_social",
        hash: "#/ServicoSocial?tab=painel",
        titulo: "Passo 1 — Painel do Serviço Social e Acompanhamento",
        legenda: "Painel do Serviço Social com indicadores de atendimentos, pacientes e pendências",
        oQueVe:
          "Apresenta o panorama de pacientes acompanhados, atendimentos realizados, encaminhamentos e acesso direto pelo menu lateral a Estudo Social, Atendimentos, Visitas, Restrição de Visitas, Encaminhamentos, Benefícios e Alta/Desligamento.",
        instrucoes: [
          "Acesse o ZORION Serviço Social com seu login individual.",
          "Consulte no Painel os casos em acompanhamento e utilize a aba Pacientes ou Estudo Social para documentar a rede familiar e socioeconômica.",
          "Registre contatos familiares e articulações com CAPS, CRAS, CREAS ou Defensoria nas abas Atendimentos e Encaminhamentos.",
        ],
        dica: "Na aba Restrição de Visitas, você pode bloquear visitantes com medida protetiva com efeito imediato na portaria da Recepção.",
      },
      {
        id: "ss_restricoes",
        edition: "servico_social",
        section: "servico_social",
        selectedMod: "servico_social",
        hash: "#/ServicoSocial?tab=restricoes",
        titulo: "Passo 2 — Restrição / Bloqueio de Visitas pelo Serviço Social",
        legenda: "Aba Restrição de Visitas no Serviço Social com integração direta à Recepção",
        oQueVe:
          "Lista todas as restrições de visitação ativas no hospital (tanto as criadas pelo Serviço Social quanto pela equipe Médica), permitindo cadastrar, consultar e revogar bloqueios.",
        instrucoes: [
          "Clique em Restrição de Visitas no menu lateral esquerdo.",
          "Clique em Nova Restrição, selecione o paciente, escolha o tipo ('Bloqueio Total', 'Pessoa Específica' ou 'Somente Acompanhante Autorizado') e descreva o motivo (ex.: medida protetiva).",
          "Salve o registro: a Recepção será bloqueada automaticamente caso a pessoa restrita tente retirar etiqueta de visita.",
        ],
        dica: "Sempre informe o nome completo e, se souber, o documento do visitante bloqueado para tornar a conferência da portaria ainda mais precisa.",
      },
    ],
  },
  {
    editionKey: "terapia_ocupacional",
    codigo: "POP-ZORION-011",
    arquivo: "POP-ZORION-011_Terapia_Ocupacional.pdf",
    titulo: "Operação do Módulo Terapia Ocupacional (Avaliação, Plano e Grupos)",
    setor: "Terapia Ocupacional",
    versao: "3.5",
    objetivo:
      "Padronizar o registro de avaliações de Terapia Ocupacional, construção do Plano Terapêutico Singular (PTS), oficinas/grupos terapêuticos e acompanhamentos de alta no ZORION Saúde v2.",
    responsaveis: "Terapeutas Ocupacionais.",
    regrasSeguranca: [
      "Registrar a evolução de cada atendimento individual ou em grupo no mesmo dia da realização.",
      "Alinhar metas de autonomia e reinserção social no Plano Terapêutico com a equipe multiprofissional.",
    ],
    passos: [
      {
        id: "to_painel",
        edition: "terapia_ocupacional",
        section: "terapia_ocupacional",
        selectedMod: "terapia_ocupacional",
        hash: "#/TerapiaOcupacional?tab=painel",
        titulo: "Passo 1 — Painel da Terapia Ocupacional e Plano Terapêutico",
        legenda: "Painel principal da Terapia Ocupacional com agenda, pacientes e atendimentos",
        oQueVe:
          "Exibe o resumo da agenda, pacientes em acompanhamento, grupos terapêuticos e atalhos laterais para Avaliações, Plano Terapêutico, Atendimentos, Grupos, Adaptações, Alta e Relatórios.",
        instrucoes: [
          "Acesse o ZORION Terapia Ocupacional com seu usuário individual.",
          "Visualize no Painel a agenda do dia e os pacientes internados aptos a oficinas e atendimentos.",
          "Use a aba Avaliações para o acolhimento inicial, Plano Terapêutico para definir metas de autonomia e Atendimentos/Grupos para registrar a participação diária.",
          "Na preparação para desospitalização, utilize a aba Alta e Relatórios para consolidar o resumo terapêutico.",
        ],
        dica: "Verifique sempre o quadro 'Plantão Hoje' na barra superior ou comunique-se com a Enfermagem antes de retirar pacientes em risco de fuga/agitação para oficinas externas.",
      },
    ],
  },
  {
    editionKey: "sentinela",
    codigo: "POP-ZORION-012",
    arquivo: "POP-ZORION-012_Zorion_Sentinela_TV.pdf",
    titulo: "Operação do Painel TV ZORION Sentinela (Segurança do Paciente)",
    setor: "Postos de Enfermagem / Monitoramento TV",
    versao: "3.5",
    objetivo:
      "Orientar as equipes assistenciais e de TI na operação do Painel TV ZORION Sentinela, garantindo visibilidade contínua dos alertas de risco clínico (queda, agitação, abstinência, evasão, autoagressão, alergia grave e isolamento) com respeito à LGPD e silêncio noturno.",
    responsaveis: "Enfermagem, Médicos e Equipe de TI (suporte da TV do posto).",
    regrasSeguranca: [
      "O ZORION Sentinela é um painel 100% somente visualização — não exige senha e não permite alterações pela TV.",
      "Em áreas com circulação de visitantes ou corredores, manter o modo LGPD ativado (abreviação automática do nome do paciente).",
      "Alertas vermelhos devem ser mantidos atualizados pela Enfermagem e Médicos no máximo a cada 24 horas.",
    ],
    passos: [
      {
        id: "sen_painel",
        edition: "sentinela",
        section: "sentinela",
        selectedMod: "sentinela",
        hash: "#/Sentinela",
        titulo: "Passo 1 — Monitoramento em Tempo Real e Modo TV",
        legenda: "Painel TV ZORION Sentinela com alertas vermelhos/laranjas, selo EM VISITA e controles de TV",
        oQueVe:
          "A barra superior exibe os contadores ao vivo (ALTO em vermelho, MÉDIO em laranja, ESTÁVEL em verde e EM VISITA em azul) e filtros por ala. A grade central mostra até 8 cartões por página com foto, prontuário, ala/leito e riscos ativos, enquanto a faixa inferior destaca um alerta por vez em rotação automática.",
        instrucoes: [
          "Ao ligar o computador conectado à TV do posto de enfermagem, abra o aplicativo ZORION Sentinela — ele entra diretamente no painel sem pedir senha.",
          "Selecione o filtro da ala desejada (ex.: Todas, Masculina, Feminina ou uma Ala específica).",
          "Configure o intervalo de rotação (15s, 30s ou 1–5 min) e verifique se o botão LGPD está ativado caso a TV fique visível ao público.",
          "Clique em 'Modo TV' para ativar a tela cheia limpa (para sair da tela cheia, pressione a tecla ESC).",
          "Sempre que um médico ou enfermeiro registrar um novo alerta vermelho, o painel interrompe a rotação na hora, destaca o paciente e emite aviso sonoro em português (respeitando automaticamente o modo Silêncio Noturno entre 22h e 06h).",
        ],
        dica: "Quando um familiar entra pela Recepção para visitar um paciente, o cartão no Sentinela exibe automaticamente o selo azul 'EM VISITA' e anuncia a chegada.",
      },
    ],
  },
];

async function waitForServer(url, timeoutMs = 35000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Servidor Vite não respondeu em ${url}`);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadLogoDataUri() {
  try {
    const svgPath = path.join(ROOT, "src", "assets", "zorion-logo-v2.svg");
    if (fs.existsSync(svgPath)) {
      const b64 = fs.readFileSync(svgPath).toString("base64");
      return `data:image/svg+xml;base64,${b64}`;
    }
  } catch {
    // ignore
  }
  return "";
}

const LOGO_DATA_URI = loadLogoDataUri();

function buildPopHtml(popsList, shotsBase64, isMaster = false) {
  const agora = new Date();
  const dataHoje = agora.toLocaleDateString("pt-BR");
  const proxRevisao = new Date(agora.getFullYear() + 1, agora.getMonth(), agora.getDate()).toLocaleDateString("pt-BR");

  const sectionsHtml = popsList
    .map((pop, popIdx) => {
      const passosHtml = pop.passos
        .map((passo) => {
          const imgData = shotsBase64[passo.id];
          return `
          <div class="passo-pagina">
            <div class="mini-header">
              <span><strong>${escapeHtml(pop.codigo)}</strong> · ${escapeHtml(pop.setor)}</span>
              <span>ZORION Saúde v2 · Versão ${escapeHtml(pop.versao)}</span>
            </div>

            <div class="passo-titulo-bar">
              <h3>${escapeHtml(passo.titulo)}</h3>
            </div>

            ${
              passo.oQueVe
                ? `
              <div class="oque-ve-box">
                <strong>O que você vê nesta tela:</strong> ${escapeHtml(passo.oQueVe)}
              </div>
            `
                : ""
            }

            ${
              imgData
                ? `
              <figure class="screenshot-box">
                <img src="${imgData}" alt="${escapeHtml(passo.legenda)}" />
                <figcaption>Figura — ${escapeHtml(passo.legenda)} (captura real automatizada do ZORION Saúde v2)</figcaption>
              </figure>
            `
                : ""
            }

            <div class="instrucoes-box">
              <h4>Como executar passo a passo</h4>
              <ol class="passo-lista">
                ${passo.instrucoes.map((inst) => `<li>${escapeHtml(inst)}</li>`).join("")}
              </ol>
            </div>

            ${
              passo.dica
                ? `
              <div class="dica-box">
                <strong>Dica prática / Atenção:</strong> ${escapeHtml(passo.dica)}
              </div>
            `
                : ""
            }
          </div>
        `;
        })
        .join("\n");

      return `
      <section class="pop-section ${popIdx > 0 ? "page-break" : ""}">
        <!-- Capa Oficial Individual do POP -->
        <div class="capa-pop">
          <div class="capa-pop-top">
            <div class="capa-pop-inst">
              <div class="capa-pop-gov">GOVERNO DO ESTADO DE SÃO PAULO · SECRETARIA DE ESTADO DA SAÚDE</div>
              <div class="capa-pop-hosp">CAIS CLEMENTE FERREIRA DE LINS</div>
              <div class="capa-pop-end">CNES 2081725 · Estrada Lins-Guaiçara, S/N – KM 04 · CEP 16400-970 · Lins/SP · Tel: (14) 3533-1600</div>
            </div>
            ${
              LOGO_DATA_URI
                ? `<div class="capa-pop-logo"><img src="${LOGO_DATA_URI}" alt="ZORION Saúde v2" /></div>`
                : ""
            }
          </div>

          <div class="capa-pop-hero">
            <div class="capa-pop-codigo">${escapeHtml(pop.codigo)}</div>
            <div class="capa-pop-tipo">PROCEDIMENTO OPERACIONAL PADRÃO</div>
            <h1 class="capa-pop-titulo">${escapeHtml(pop.titulo)}</h1>
            <div class="capa-pop-setor">
              <span>SETOR / APLICAÇÃO:</span> ${escapeHtml(pop.setor)}
            </div>
          </div>

          <div class="capa-pop-conteudo">
            <h3>Conteúdo ilustrado neste procedimento (${pop.passos.length} tela(s) real(is))</h3>
            <ol>
              ${pop.passos.map((p) => `<li><strong>${escapeHtml(p.titulo)}</strong> — ${escapeHtml(p.legenda)}</li>`).join("")}
            </ol>
          </div>

          <div class="capa-pop-footer">
            <table class="capa-pop-meta">
              <tr>
                <td><span>CÓDIGO</span><strong>${escapeHtml(pop.codigo)}</strong></td>
                <td><span>VERSÃO</span><strong>v${escapeHtml(pop.versao)}</strong></td>
                <td><span>EMISSÃO</span><strong>${dataHoje}</strong></td>
                <td><span>PRÓXIMA REVISÃO</span><strong>${proxRevisao}</strong></td>
              </tr>
            </table>
            <div class="capa-pop-lgpd">
              ZORION Saúde v2 · Documento oficial de uso interno · Capturas automatizadas com proteção de dados (LGPD — nomes e documentos embaçados).
            </div>
          </div>
        </div>

        <!-- Página de Apresentação do POP -->
        <table class="cabecalho-oficial">
          <tr>
            <td class="cab-org" colspan="3">
              <div class="cab-gov">GOVERNO DO ESTADO DE SÃO PAULO · SECRETARIA DE ESTADO DA SAÚDE</div>
              <div class="cab-hosp">CAIS CLEMENTE FERREIRA DE LINS — CNES 2081725</div>
              <div class="cab-end">Estrada Lins-Guaiçara, S/N – KM 04 · CEP 16400-970 · Lins/SP · Tel: (14) 3533-1600</div>
            </td>
            <td class="cab-meta">
              <div><strong>CÓDIGO:</strong> ${escapeHtml(pop.codigo)}</div>
              <div><strong>VERSÃO:</strong> ${escapeHtml(pop.versao)}</div>
              <div><strong>EMISSÃO:</strong> ${dataHoje}</div>
            </td>
          </tr>
          <tr>
            <td colspan="4" class="cab-titulo">
              PROCEDIMENTO OPERACIONAL PADRÃO (POP) — ${escapeHtml(pop.titulo)}
            </td>
          </tr>
          <tr>
            <td colspan="2" class="cab-sub"><strong>Setor / Aplicação:</strong> ${escapeHtml(pop.setor)}</td>
            <td colspan="2" class="cab-sub"><strong>Edição do Sistema:</strong> ZORION Saúde v2 (${escapeHtml(pop.editionKey.toUpperCase())})</td>
          </tr>
        </table>

        <div class="bloco-info">
          <h4>1. Objetivo</h4>
          <p>${escapeHtml(pop.objetivo)}</p>
        </div>

        <div class="bloco-info">
          <h4>2. Responsáveis pela Execução</h4>
          <p>${escapeHtml(pop.responsaveis)}</p>
        </div>

        <div class="bloco-info">
          <h4>3. Guia Rápido dos Atalhos Comuns do ZORION Saúde v2</h4>
          <table class="tabela-atalhos">
            <thead>
              <tr>
                <th>Recurso na Barra Superior</th>
                <th>Para que serve no dia a dia</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Plantão Hoje</strong> (botão verde)</td>
                <td>Mostra em tempo real quem está escalado no turno atual (Diurno 07h–19h ou Noturno 19h–07h) segundo a escala publicada pelo RH.</td>
              </tr>
              <tr>
                <td><strong>Ir para... (Ctrl + K)</strong></td>
                <td>Abre a busca rápida para pular para qualquer tela ou aba sem procurar no menu lateral.</td>
              </tr>
              <tr>
                <td><strong>Servidor ON</strong> (selo verde)</td>
                <td>Confirma que o computador está conectado ao banco PostgreSQL do hospital em tempo real.</td>
              </tr>
              <tr>
                <td><strong>Sino de Notificações</strong></td>
                <td>Exibe alertas clínicos, altas médicas, pedidos pendentes e mensagens importantes do turno.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="bloco-alerta">
          <h4>4. Regras Críticas de Segurança, Qualidade &amp; LGPD</h4>
          <ul>
            ${pop.regrasSeguranca.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}
          </ul>
        </div>

        <div class="bloco-info">
          <h4>5. Telas e Etapas Documentadas neste POP (${pop.passos.length} passo(s))</h4>
          <ol class="indice-passos">
            ${pop.passos.map((p) => `<li><strong>${escapeHtml(p.titulo)}</strong> — ${escapeHtml(p.legenda)}</li>`).join("")}
          </ol>
        </div>

        <!-- Páginas Ilustradas (1 tela real por página para máxima legibilidade) -->
        ${passosHtml}

        <!-- Quadro de Aprovação e Revisão -->
        <div class="bloco-assinaturas">
          <h4>6. Controle de Revisões e Aprovação Institucional</h4>
          <table class="assinaturas">
            <thead>
              <tr>
                <th>Elaboração / TI</th>
                <th>Revisão Técnica (RT / Coordenação)</th>
                <th>Aprovação (Diretoria)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><div class="linha-ass"></div><span>Data: ${dataHoje}</span></td>
                <td><div class="linha-ass"></div><span>Data: ____/____/______</span></td>
                <td><div class="linha-ass"></div><span>Data: ____/____/______</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    `;
    })
    .join("\n");

  const capaHtml = isMaster
    ? `
    <div class="capa">
      <div class="capa-tag">MANUAL OFICIAL ILUSTRADO · ZORION SAÚDE V2 (TODAS AS 12 EDIÇÕES)</div>
      <h1>Coletânea Completa de Procedimentos Operacionais Padrão (POP)</h1>
      <p class="capa-sub">CAIS Clemente Ferreira de Lins — CNES 2081725 · Governo do Estado de São Paulo</p>
      <div class="capa-sumario">
        <h3>POPs incluídos neste volume (${popsList.length} setores)</h3>
        <ul>
          ${popsList
            .map(
              (p) =>
                `<li><strong>${escapeHtml(p.codigo)}</strong> — ${escapeHtml(p.titulo)} <em>(${escapeHtml(p.setor)})</em></li>`
            )
            .join("")}
        </ul>
      </div>
      <p class="capa-rodape">Documento gerado automaticamente a partir das telas reais de cada edição do ZORION Saúde v2 em ${dataHoje} · Todos os nomes e registros exibidos nas capturas são fictícios (100% conformidade LGPD).</p>
    </div>
  `
    : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>POP ZORION Saúde v2</title>
  <style>
    @page { size: A4; margin: 13mm 12mm 15mm 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Inter", "Segoe UI", Arial, sans-serif;
      color: #0f172a;
      font-size: 10pt;
      line-height: 1.48;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .page-break { page-break-before: always; }
    .capa {
      min-height: 252mm;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 14mm 10mm;
      border: 2px solid #0f172a;
      border-radius: 10px;
      page-break-after: always;
    }
    .capa-tag {
      display: inline-block;
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      font-weight: 800;
      font-size: 8.5pt;
      letter-spacing: 0.06em;
      padding: 4px 12px;
      border-radius: 999px;
      margin-bottom: 12px;
      width: fit-content;
    }
    .capa h1 { font-size: 22pt; margin: 0 0 8px 0; color: #0f172a; line-height: 1.2; }
    .capa-sub { font-size: 10.5pt; color: #475569; margin: 0 0 18px 0; font-weight: 600; }
    .capa-sumario {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 18px;
    }
    .capa-sumario h3 { margin: 0 0 8px 0; font-size: 10.5pt; color: #1e293b; }
    .capa-sumario ul { margin: 0; padding-left: 16px; }
    .capa-sumario li { margin-bottom: 4px; font-size: 9pt; }
    .capa-rodape { font-size: 8pt; color: #64748b; margin-top: auto; }

    /* Capa Individual Oficial por POP */
    .capa-pop {
      height: 256mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 2px solid #1e3a8a;
      border-radius: 12px;
      padding: 12mm 11mm;
      background: linear-gradient(180deg, #f8fafc 0%, #ffffff 28%, #ffffff 82%, #f8fafc 100%);
      page-break-after: always;
      break-after: page;
    }
    .capa-pop-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 10px;
    }
    .capa-pop-gov { font-size: 7.8pt; font-weight: 800; color: #1e40af; letter-spacing: 0.05em; }
    .capa-pop-hosp { font-size: 13.5pt; font-weight: 900; color: #0f172a; margin-top: 2px; }
    .capa-pop-end { font-size: 7.6pt; color: #64748b; margin-top: 2px; }
    .capa-pop-logo {
      width: 54px;
      height: 54px;
      border-radius: 12px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 8px;
      flex-shrink: 0;
    }
    .capa-pop-logo img { width: 100%; height: 100%; object-fit: contain; }
    .capa-pop-hero {
      margin: 12mm 0 8mm 0;
      text-align: left;
    }
    .capa-pop-codigo {
      display: inline-block;
      background: #1e3a8a;
      color: #ffffff;
      font-size: 13pt;
      font-weight: 900;
      letter-spacing: 0.08em;
      padding: 6px 16px;
      border-radius: 8px;
      margin-bottom: 12px;
    }
    .capa-pop-tipo {
      font-size: 9.5pt;
      font-weight: 800;
      color: #2563eb;
      letter-spacing: 0.12em;
      margin-bottom: 6px;
    }
    .capa-pop-titulo {
      font-size: 21pt;
      font-weight: 900;
      color: #0f172a;
      line-height: 1.22;
      margin: 0 0 14px 0;
    }
    .capa-pop-setor {
      display: inline-block;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-left: 4px solid #2563eb;
      border-radius: 6px;
      padding: 7px 14px;
      font-size: 10.5pt;
      font-weight: 700;
      color: #1e3a8a;
    }
    .capa-pop-setor span { font-size: 8.5pt; color: #475569; margin-right: 4px; }
    .capa-pop-conteudo {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: auto;
    }
    .capa-pop-conteudo h3 {
      margin: 0 0 8px 0;
      font-size: 9.8pt;
      font-weight: 800;
      color: #1e293b;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .capa-pop-conteudo ol { margin: 0; padding-left: 18px; font-size: 9.2pt; color: #334155; }
    .capa-pop-conteudo li { margin-bottom: 5px; }
    .capa-pop-footer { margin-top: 10mm; }
    table.capa-pop-meta {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
    }
    table.capa-pop-meta td {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      padding: 7px 10px;
      width: 25%;
      text-align: center;
    }
    table.capa-pop-meta td span {
      display: block;
      font-size: 7pt;
      font-weight: 700;
      color: #64748b;
      letter-spacing: 0.06em;
    }
    table.capa-pop-meta td strong {
      display: block;
      font-size: 9.5pt;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
    }
    .capa-pop-lgpd {
      text-align: center;
      font-size: 7.8pt;
      color: #64748b;
    }

    table.cabecalho-oficial {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      font-size: 8.8pt;
    }
    table.cabecalho-oficial td {
      border: 1px solid #334155;
      padding: 6px 8px;
      vertical-align: middle;
    }
    .cab-gov { font-size: 7.5pt; font-weight: 700; color: #475569; letter-spacing: 0.04em; }
    .cab-hosp { font-size: 11pt; font-weight: 900; color: #0f172a; }
    .cab-end { font-size: 7.5pt; color: #64748b; }
    .cab-meta { width: 27%; background: #f8fafc; font-size: 8.5pt; line-height: 1.5; }
    .cab-titulo {
      background: #1e3a8a;
      color: #ffffff;
      font-weight: 800;
      font-size: 10.2pt;
      text-align: center;
      padding: 7px 10px !important;
    }
    .cab-sub { background: #f8fafc; font-size: 8.5pt; }

    .bloco-info { margin-bottom: 11px; }
    .bloco-info h4, .bloco-alerta h4, .bloco-assinaturas h4, .instrucoes-box h4 {
      margin: 0 0 5px 0;
      font-size: 9.8pt;
      font-weight: 800;
      color: #1e3a8a;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .bloco-info p { margin: 0; font-size: 9.8pt; color: #1e293b; }

    table.tabela-atalhos {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.8pt;
      margin-top: 4px;
    }
    table.tabela-atalhos th, table.tabela-atalhos td {
      border: 1px solid #cbd5e1;
      padding: 5px 8px;
      text-align: left;
    }
    table.tabela-atalhos th { background: #f1f5f9; font-weight: 700; color: #1e293b; }

    .bloco-alerta {
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-left: 4px solid #d97706;
      border-radius: 6px;
      padding: 9px 12px;
      margin-bottom: 12px;
    }
    .bloco-alerta h4 { color: #92400e; }
    .bloco-alerta ul { margin: 4px 0 0 0; padding-left: 18px; font-size: 9.2pt; color: #78350f; }
    .bloco-alerta li { margin-bottom: 3px; }

    .indice-passos { margin: 4px 0 0 0; padding-left: 18px; font-size: 9.2pt; color: #334155; }
    .indice-passos li { margin-bottom: 4px; }

    /* Cada passo ganha sua própria página limpa com foto grande e explicação completa */
    .passo-pagina {
      page-break-before: always;
      break-before: page;
    }
    .mini-header {
      display: flex;
      justify-content: space-between;
      font-size: 8pt;
      color: #64748b;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 4px;
      margin-bottom: 8px;
    }
    .passo-titulo-bar {
      background: #eff6ff;
      border-left: 4px solid #1d4ed8;
      border-radius: 4px;
      padding: 7px 12px;
      margin-bottom: 8px;
    }
    .passo-titulo-bar h3 {
      margin: 0;
      font-size: 11.5pt;
      font-weight: 800;
      color: #0f172a;
    }
    .oque-ve-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 7px 10px;
      margin-bottom: 8px;
      font-size: 9.2pt;
      color: #334155;
    }
    .screenshot-box {
      margin: 0 0 10px 0;
      text-align: center;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 6px;
    }
    .screenshot-box img {
      width: 100%;
      max-height: 118mm;
      object-fit: contain;
      border-radius: 4px;
      border: 1px solid #e2e8f0;
      display: block;
      margin: 0 auto;
    }
    .screenshot-box figcaption {
      margin-top: 4px;
      font-size: 7.8pt;
      color: #64748b;
      font-style: italic;
    }
    .instrucoes-box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 8px;
      background: #ffffff;
    }
    .passo-lista {
      margin: 4px 0 0 0;
      padding-left: 18px;
      font-size: 9.4pt;
      color: #1e293b;
    }
    .passo-lista li { margin-bottom: 4px; }
    .dica-box {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      border-left: 4px solid #059669;
      border-radius: 6px;
      padding: 7px 10px;
      font-size: 9pt;
      color: #065f46;
    }

    .bloco-assinaturas {
      margin-top: 14px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.assinaturas {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      font-size: 8.5pt;
    }
    table.assinaturas th, table.assinaturas td {
      border: 1px solid #64748b;
      padding: 6px 8px;
      text-align: center;
      width: 33.33%;
    }
    table.assinaturas th { background: #f1f5f9; font-weight: 700; color: #1e293b; }
    .linha-ass { height: 24px; border-bottom: 1px solid #94a3b8; margin: 10px 10px 4px 10px; }
  </style>
</head>
<body>
  ${capaHtml}
  ${sectionsHtml}
</body>
</html>`;
}

async function main() {
  const rawArgs = process.argv.slice(2).map((s) => s.toLowerCase().trim()).filter(Boolean);
  const reusarFotos = rawArgs.includes("--reusar-fotos");
  const cliFilters = rawArgs.filter((s) => !s.startsWith("--"));
  const targetPops =
    cliFilters.length > 0
      ? POPS.filter((p) => cliFilters.includes(p.editionKey))
      : POPS;

  if (targetPops.length === 0) {
    console.error("Nenhuma edição encontrada para o filtro:", cliFilters.join(", "));
    process.exit(1);
  }

  let browser;
  let viteProc = null;
  const stopVite = async () => {
    if (!viteProc) return;
    viteProc.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 600));
    viteProc = null;
  };

  try {
    browser = await chromium.launch({
      executablePath: "/usr/bin/google-chrome",
      headless: true,
      args: ["--no-sandbox", "--disable-gpu"],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });

    await context.addInitScript((mockData) => {
      localStorage.setItem("pg_ip", "127.0.0.1");
      localStorage.setItem("pg_db", "zorion_pop_demo");
      localStorage.setItem("pg_pass", "demo");
      localStorage.setItem("zorion_theme", "theme-ocean");
      localStorage.setItem(
        "pharma_user",
        JSON.stringify({
          id: "usr-pop",
          nome: "Equipe CAIS (Manual POP)",
          full_name: "Equipe CAIS (Manual POP)",
          role: "admin",
          perfil: "coordenador",
        })
      );
      sessionStorage.setItem(
        "zorion_active_user",
        JSON.stringify({
          id: "usr-pop",
          nome: "Equipe CAIS (Manual POP)",
          full_name: "Equipe CAIS (Manual POP)",
          role: "admin",
          perfil: "coordenador",
        })
      );

      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd, args = {}) => {
          if (cmd === "query_postgres") {
            const q = String(args.query || "");
            const match = q.match(/FROM\s+"([^"]+)"/i);
            const table = match ? match[1] : null;
            if (table && mockData[table]) {
              return mockData[table];
            }
            return [];
          }
          if (cmd === "execute_postgres") return "OK";
          if (cmd === "speak_pt_br" || cmd === "stop_speak_pt_br") return "OK";
          return [];
        },
        transformCallback: () => 0,
      };
    }, MOCK_TABLES);

    const shotsBase64 = {};
    const todosPassos = targetPops.flatMap((p) => p.passos);

    if (reusarFotos) {
      console.log("♻️  Reusando capturas já salvas em docs/pops/screenshots/...");
      for (const passo of todosPassos) {
        const shotPath = path.join(SHOTS_DIR, `${passo.id}.png`);
        if (fs.existsSync(shotPath)) {
          const buf = fs.readFileSync(shotPath);
          shotsBase64[passo.id] = `data:image/png;base64,${buf.toString("base64")}`;
        }
      }
    }

    const passosFaltantes = todosPassos.filter((p) => !shotsBase64[p.id]);
    const edicoes = [...new Set(passosFaltantes.map((p) => p.edition))];

    for (let eIdx = 0; eIdx < edicoes.length; eIdx++) {
      const edition = edicoes[eIdx];
      const edPort = BASE_PORT + eIdx;
      const edUrl = `http://127.0.0.1:${edPort}`;
      await stopVite();
      console.log(`🚀 [${eIdx + 1}/${edicoes.length}] Subindo edição '${edition}' em ${edUrl}...`);
      viteProc = spawn(
        "npx",
        [
          "vite",
          "--mode",
          edition,
          "--port",
          String(edPort),
          "--strictPort",
          "--host",
          "127.0.0.1",
        ],
        { cwd: ROOT, stdio: "pipe" }
      );
      await waitForServer(edUrl);

      const passosEdicao = passosFaltantes.filter((p) => p.edition === edition);
      for (const passo of passosEdicao) {
        const page = await context.newPage();
        await page.addInitScript(
          ({ section, selectedMod }) => {
            sessionStorage.setItem("zorion_active_section", section);
            sessionStorage.setItem("zorion_selected_module", selectedMod);
          },
          { section: passo.section, selectedMod: passo.selectedMod }
        );
        console.log(`📸 Capturando [${edition}]: ${passo.id} (${passo.hash})...`);
        await page.goto(`${edUrl}/?pop_capture=1${passo.hash}`, {
          waitUntil: "load",
          timeout: 35000,
        });
        await page.waitForTimeout(2400);

        // LGPD: embaça automaticamente nomes de pacientes, visitantes e documentos antes da captura
        await page.evaluate(() => {
          const padroesLGPD = [
            /MARIA APARECIDA DA SILVA(?:\s*\(EXEMPLO\))?/gi,
            /JOAO CARLOS PEREIRA(?:\s*\(EXEMPLO\))?/gi,
            /ANA LUCIA FERREIRA(?:\s*\(EXEMPLO\))?/gi,
            /CARLOS EDUARDO SILVA(?:\s*\(EXEMPLO\))?/gi,
            /SANDRA REGINA PEREIRA(?:\s*\(EXEMPLO\))?/gi,
            /ROBERTO ALVES(?:\s*\(EXEMPLO\))?/gi,
            /MARIA\s+A\.\s+D\.\s+S\.[^\n<]*/gi,
            /JOAO\s+C\.\s+P\.[^\n<]*/gi,
            /ANA\s+L\.\s+F\.[^\n<]*/gi,
            /\b34\.567\.890-1\b/g,
            /\b123\.456\.789-00\b/g,
            /\b44\.112\.900-X\b/g,
          ];

          const walker = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT
          );
          const nodes = [];
          while (walker.nextNode()) {
            const n = walker.currentNode;
            if (!n.nodeValue || !n.parentElement) continue;
            const tag = n.parentElement.tagName;
            if (tag === "SCRIPT" || tag === "STYLE") continue;
            if (padroesLGPD.some((re) => re.test(n.nodeValue))) {
              nodes.push(n);
            }
          }

          for (const textNode of nodes) {
            let html = textNode.nodeValue
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;");
            for (const re of padroesLGPD) {
              re.lastIndex = 0;
              html = html.replace(
                re,
                (m) =>
                  `<span style="display:inline-block;filter:blur(5.5px);background:rgba(148,163,184,0.28);border-radius:4px;padding:0 3px;user-select:none;">${m}</span>`
              );
            }
            const wrapper = document.createElement("span");
            wrapper.innerHTML = html;
            textNode.parentNode.replaceChild(wrapper, textNode);
          }
        });
        await page.waitForTimeout(150);

        const shotPath = path.join(SHOTS_DIR, `${passo.id}.png`);
        const buffer = await page.screenshot({ path: shotPath, fullPage: false });
        shotsBase64[passo.id] = `data:image/png;base64,${buffer.toString("base64")}`;
        await page.close();
      }
    }
    await stopVite();

    // ─── Gera 1 PDF oficial por edição + Manual Completo Consolidado ─────────
    const pdfPage = await browser.newPage();
    const footerTemplate = `
      <div style="width:100%;font-size:8px;color:#64748b;padding:0 12mm;display:flex;justify-content:space-between;font-family:Arial,sans-serif;">
        <span>ZORION Saúde v2 · CAIS Clemente Ferreira de Lins (CNES 2081725)</span>
        <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
      </div>`;

    for (const pop of targetPops) {
      const html = buildPopHtml([pop], shotsBase64, false);
      await pdfPage.setContent(html, { waitUntil: "load" });
      const pdfPath = path.join(OUT_DIR, pop.arquivo);
      await pdfPage.pdf({
        path: pdfPath,
        format: "A4",
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: "<div></div>",
        footerTemplate,
      });
      console.log(`📄 PDF gerado: ${pop.arquivo}`);
    }

    if (cliFilters.length === 0) {
      const masterHtml = buildPopHtml(targetPops, shotsBase64, true);
      await pdfPage.setContent(masterHtml, { waitUntil: "load" });
      const masterPath = path.join(OUT_DIR, "POP-ZORION-COMPLETO_Manual_Ilustrado.pdf");
      await pdfPage.pdf({
        path: masterPath,
        format: "A4",
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: "<div></div>",
        footerTemplate,
      });
      console.log(`📘 Manual completo gerado: POP-ZORION-COMPLETO_Manual_Ilustrado.pdf`);
    }
  } finally {
    if (browser) await browser.close();
    await stopVite();
  }
}

import { fileURLToPath } from "node:url";

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("❌ Erro ao gerar POPs:", err);
    process.exit(1);
  });
}
