import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { POPS } from "./pops-catalog.mjs";

export { POPS };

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
    { id: "lot-1", medicamento_id: "med-1", numero_lote: "HAL-2026A", data_validade: VAL_60D, quantidade_atual: 420, quantidade_satelite: 24 },
    { id: "lot-2", medicamento_id: "med-2", numero_lote: "DZP-2026B", data_validade: VAL_20D, quantidade_atual: 180, quantidade_satelite: 18 },
    { id: "lot-3", medicamento_id: "med-3", numero_lote: "DIP-2026C", data_validade: VAL_60D, quantidade_atual: 950, quantidade_satelite: 160 },
  ],
  Entrada: [
    { id: "ent-1", medicamento_id: "med-1", medicamento_nome: "HALOPERIDOL 5MG", quantidade: 500, numero_lote: "HAL-2026A", nota_fiscal: "NF-004821", data_entrada: HA_5_DIAS, created_at: HA_5_DIAS },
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
    { id: "usr-1", nome: "Equipe CAIS (Exemplo)", perfil: "rh", cargo: "Analista de RH", status: "Ativo", vinculo: "CLT", carga_horaria: "40h" },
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
  MedicamentoEtiqueta: [
    {
      id: "etq-1",
      medicamento_id: "med-1",
      medicamento_nome: "HALOPERIDOL",
      concentracao: "5MG",
      codigo_base: "001",
      sequencial: 1,
      codigo: "001001",
      lote_id: "lot-1",
      numero_lote: "LT2026A",
      data_validade: VAL_60D,
      controlado: true,
      mav: false,
      status: "impressa",
      impressa_em: AGORA,
      created_at: AGORA,
    },
    {
      id: "etq-2",
      medicamento_id: "med-1",
      medicamento_nome: "HALOPERIDOL",
      concentracao: "5MG",
      codigo_base: "001",
      sequencial: 2,
      codigo: "001002",
      lote_id: "lot-1",
      numero_lote: "LT2026A",
      data_validade: VAL_60D,
      controlado: true,
      mav: false,
      status: "impressa",
      impressa_em: AGORA,
      created_at: AGORA,
    },
  ],
  ChamadoTI: [
    {
      id: "ch-1",
      numero: "TI-2026-1042",
      titulo: "Etiquetadora não responde na porta TCP 21000",
      descricao: "Ao tentar emitir etiquetas do lote LT2026A na bancada da Central, o tracker retornou timeout.",
      categoria: "Impressora/Etiquetadora",
      prioridade: "Alta",
      status: "Em análise",
      modulo_origem: "Etiquetadora",
      solicitante_id: "u-farm",
      solicitante_nome: "Farmacêutico Central (Exemplo)",
      responsavel_id: "u-ti",
      responsavel_nome: "Equipe TI (Exemplo)",
      contexto_tipo: "lote",
      contexto_label: "Lote LT2026A",
      sla_prazo: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
      created_at: AGORA,
      updated_at: AGORA,
    },
    {
      id: "ch-2",
      numero: "TI-2026-1041",
      titulo: "Reset de senha de acesso — Enfermagem Ala B",
      descricao: "Técnica de enfermagem bloqueou a senha após 5 tentativas no início do plantão.",
      categoria: "Acesso/Permissão",
      prioridade: "Crítica",
      status: "Aberto",
      modulo_origem: "Enfermagem",
      solicitante_id: "u-enf",
      solicitante_nome: "Enfermeira Plantão (Exemplo)",
      responsavel_id: "",
      responsavel_nome: "",
      contexto_tipo: "",
      contexto_label: "",
      sla_prazo: new Date(Date.now() + 90 * 60 * 1000).toISOString(),
      created_at: AGORA,
      updated_at: AGORA,
    },
  ],
  ChamadoTIInteracao: [
    {
      id: "int-1",
      chamado_id: "ch-1",
      autor_id: "u-farm",
      autor_nome: "Farmacêutico Central (Exemplo)",
      tipo: "status",
      mensagem: "Chamado aberto pelo módulo Etiquetadora.",
      status_anterior: "",
      status_novo: "Aberto",
      created_at: AGORA,
    },
    {
      id: "int-2",
      chamado_id: "ch-1",
      autor_id: "u-ti",
      autor_nome: "Equipe TI (Exemplo)",
      tipo: "comentario",
      mensagem: "Verificando serviço do Tracker HL7 na estação 127.0.0.1:21000.",
      status_anterior: "Aberto",
      status_novo: "Em análise",
      created_at: AGORA,
    },
  ],
  BaseConhecimentoTI: [
    {
      id: "kb-1",
      titulo: "Como testar e reconfigurar o Tracker HL7 da Etiquetadora",
      modulo: "Etiquetadora",
      categoria: "Impressora/Etiquetadora",
      tags: "hl7, etiqueta, porta 21000",
      conteudo: "1. Clique no botão Tracker no canto superior direito da Etiquetadora.\n2. Confirme o IP (127.0.0.1 para local) e a porta TCP 21000.\n3. No Console de TI > Manutenção, execute 'Testar Tracker HL7' para validar a resposta.",
      autor_nome: "Equipe TI (Exemplo)",
      visualizacoes: 18,
      util_count: 9,
      ativo: true,
      created_at: HA_5_DIAS,
      updated_at: AGORA,
    },
    {
      id: "kb-2",
      titulo: "Procedimento de reset de senha e primeiro acesso",
      modulo: "Geral",
      categoria: "Acesso/Permissão",
      tags: "senha, bloqueio, login",
      conteudo: "1. Acesse Console de TI > Usuários & Acessos.\n2. Localize o colaborador e clique em 'Resetar Senha'.\n3. Repasse a senha provisória ao colaborador; o sistema exigirá troca pessoal no próximo login.",
      autor_nome: "Equipe TI (Exemplo)",
      visualizacoes: 34,
      util_count: 21,
      ativo: true,
      created_at: HA_5_DIAS,
      updated_at: AGORA,
    },
  ],
  TILogOperacao: [
    {
      id: "logti-1",
      tipo: "diagnostico",
      operacao: "Testar PostgreSQL",
      status: "ok",
      detalhes: "{\"duracao\":14,\"banco\":\"zorion\"}",
      usuario_nome: "Equipe TI (Exemplo)",
      duracao_ms: 14,
      created_at: AGORA,
    },
    {
      id: "logti-2",
      tipo: "diagnostico",
      operacao: "Checagem de integridade",
      status: "ok",
      detalhes: "{\"negativos\":0,\"divergencias\":0,\"duplicados\":0}",
      usuario_nome: "Equipe TI (Exemplo)",
      duracao_ms: 82,
      created_at: AGORA,
    },
  ],
  ConfigTI: [],
};

async function waitForServer(url, timeoutMs = 35000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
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
      return `data:image/svg+xml;base64,${fs.readFileSync(svgPath).toString("base64")}`;
    }
  } catch {
    // ignore
  }
  return "";
}

const LOGO_DATA_URI = loadLogoDataUri();

function buildSinglePopHtml(pop, shotsBase64) {
  const dataHoje = process.env.POP_DATA_EMISSAO || "01/12/2026";
  const proxRevisao = process.env.POP_PROX_REVISAO || "01/12/2027";

  const passosHtml = pop.passos
    .map((passo) => {
      const imgData = shotsBase64[passo.id];
      return `
      <div class="passo-pagina">
        <div class="mini-header">
          <span><strong>${escapeHtml(pop.codigo)}</strong> · ${escapeHtml(pop.setor)}</span>
          <span>ZORION Saúde v2 · Versão ${escapeHtml(pop.versao)}</span>
        </div>
        <div class="passo-titulo-bar"><h3>${escapeHtml(passo.titulo)}</h3></div>
        ${passo.oQueVe ? `<div class="oque-ve-box"><strong>O que você vê nesta tela:</strong> ${escapeHtml(passo.oQueVe)}</div>` : ""}
        ${
          imgData
            ? `<figure class="screenshot-box"><img src="${imgData}" alt="${escapeHtml(passo.legenda)}" /><figcaption>Figura — ${escapeHtml(passo.legenda)} (captura real LGPD do ZORION Saúde v2)</figcaption></figure>`
            : ""
        }
        <div class="instrucoes-box">
          <h4>Como executar passo a passo</h4>
          <ol class="passo-lista">${passo.instrucoes.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ol>
        </div>
        ${passo.dica ? `<div class="dica-box"><strong>Dica prática / Atenção:</strong> ${escapeHtml(passo.dica)}</div>` : ""}
      </div>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(pop.codigo)} — ${escapeHtml(pop.setor)}</title>
  <style>
    @page { size: A4; margin: 13mm 12mm 15mm 12mm; }
    * { box-sizing: border-box; }
    body { font-family: "Inter", "Segoe UI", Arial, sans-serif; color: #0f172a; font-size: 10pt; line-height: 1.46; margin: 0; background: #fff; }
    .capa-pop { height: 256mm; display: flex; flex-direction: column; justify-content: space-between; border: 2px solid #1e3a8a; border-radius: 12px; padding: 11mm; background: linear-gradient(180deg, #f8fafc 0%, #ffffff 28%, #ffffff 82%, #f8fafc 100%); page-break-after: always; }
    .capa-pop-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; }
    .capa-pop-gov { font-size: 7.8pt; font-weight: 800; color: #1e40af; letter-spacing: 0.05em; }
    .capa-pop-hosp { font-size: 13.5pt; font-weight: 900; color: #0f172a; margin-top: 2px; }
    .capa-pop-end { font-size: 7.5pt; color: #64748b; margin-top: 2px; }
    .capa-pop-logo { width: 52px; height: 52px; border-radius: 12px; background: #eff6ff; border: 1px solid #bfdbfe; display: flex; align-items: center; justify-content: center; padding: 8px; flex-shrink: 0; }
    .capa-pop-logo img { width: 100%; height: 100%; object-fit: contain; }
    .capa-pop-hero { margin: 8mm 0 6mm 0; }
    .capa-pop-codigo { display: inline-block; background: #1e3a8a; color: #fff; font-size: 12.5pt; font-weight: 900; letter-spacing: 0.08em; padding: 5px 15px; border-radius: 8px; margin-bottom: 10px; }
    .capa-pop-tipo { font-size: 9pt; font-weight: 800; color: #2563eb; letter-spacing: 0.12em; margin-bottom: 5px; }
    .capa-pop-titulo { font-size: 19pt; font-weight: 900; color: #0f172a; line-height: 1.2; margin: 0 0 12px 0; }
    .capa-pop-setor { display: inline-block; background: #eff6ff; border: 1px solid #bfdbfe; border-left: 4px solid #2563eb; border-radius: 6px; padding: 6px 12px; font-size: 10pt; font-weight: 700; color: #1e3a8a; }
    .capa-pop-conteudo { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 14px; margin-bottom: auto; }
    .capa-pop-conteudo h3 { margin: 0 0 6px 0; font-size: 9.2pt; font-weight: 800; color: #1e293b; text-transform: uppercase; }
    .capa-pop-conteudo ol { margin: 0; padding-left: 18px; font-size: 8.5pt; color: #334155; columns: ${pop.passos.length > 7 ? 2 : 1}; column-gap: 16px; }
    .capa-pop-conteudo li { margin-bottom: 3px; break-inside: avoid; }
    .capa-pop-footer { margin-top: 8mm; }
    table.capa-pop-meta { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
    table.capa-pop-meta td { border: 1px solid #cbd5e1; background: #fff; padding: 6px 8px; width: 25%; text-align: center; }
    table.capa-pop-meta span { display: block; font-size: 7pt; font-weight: 700; color: #64748b; }
    table.capa-pop-meta strong { display: block; font-size: 9.2pt; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .capa-pop-lgpd { text-align: center; font-size: 7.5pt; color: #64748b; }
    table.cabecalho-oficial { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 8.8pt; }
    table.cabecalho-oficial td { border: 1px solid #334155; padding: 6px 8px; vertical-align: middle; }
    .cab-gov { font-size: 7.4pt; font-weight: 700; color: #475569; }
    .cab-hosp { font-size: 11pt; font-weight: 900; color: #0f172a; }
    .cab-end { font-size: 7.4pt; color: #64748b; }
    .cab-meta { width: 27%; background: #f8fafc; font-size: 8.4pt; line-height: 1.5; }
    .cab-titulo { background: #1e3a8a; color: #fff; font-weight: 800; font-size: 10.2pt; text-align: center; padding: 7px 10px !important; }
    .cab-sub { background: #f8fafc; font-size: 8.5pt; }
    .bloco-info { margin-bottom: 10px; }
    .bloco-info h4, .bloco-alerta h4, .bloco-assinaturas h4, .instrucoes-box h4 { margin: 0 0 5px 0; font-size: 9.6pt; font-weight: 800; color: #1e3a8a; text-transform: uppercase; }
    .bloco-info p { margin: 0; font-size: 9.6pt; color: #1e293b; }
    table.tabela-atalhos { width: 100%; border-collapse: collapse; font-size: 8.6pt; margin-top: 4px; }
    table.tabela-atalhos th, table.tabela-atalhos td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
    table.tabela-atalhos th { background: #f1f5f9; font-weight: 700; }
    .bloco-alerta { background: #fffbeb; border: 1px solid #fcd34d; border-left: 4px solid #d97706; border-radius: 6px; padding: 8px 12px; margin-bottom: 11px; }
    .bloco-alerta h4 { color: #92400e; }
    .bloco-alerta ul { margin: 4px 0 0 0; padding-left: 18px; font-size: 9.1pt; color: #78350f; }
    .passo-pagina { page-break-before: always; }
    .mini-header { display: flex; justify-content: space-between; font-size: 8pt; color: #64748b; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 8px; }
    .passo-titulo-bar { background: #eff6ff; border-left: 4px solid #1d4ed8; border-radius: 4px; padding: 7px 12px; margin-bottom: 8px; }
    .passo-titulo-bar h3 { margin: 0; font-size: 11.2pt; font-weight: 800; color: #0f172a; }
    .oque-ve-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 7px 10px; margin-bottom: 8px; font-size: 9.1pt; color: #334155; }
    .screenshot-box { margin: 0 0 9px 0; text-align: center; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px; }
    .screenshot-box img { width: 100%; max-height: 118mm; object-fit: contain; border-radius: 4px; border: 1px solid #e2e8f0; display: block; margin: 0 auto; }
    .screenshot-box figcaption { margin-top: 4px; font-size: 7.7pt; color: #64748b; font-style: italic; }
    .instrucoes-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; margin-bottom: 8px; background: #fff; }
    .passo-lista { margin: 4px 0 0 0; padding-left: 18px; font-size: 9.3pt; color: #1e293b; }
    .passo-lista li { margin-bottom: 4px; }
    .dica-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-left: 4px solid #059669; border-radius: 6px; padding: 7px 10px; font-size: 8.9pt; color: #065f46; }
    .bloco-assinaturas { margin-top: 14px; break-inside: avoid; }
    table.assinaturas { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 8.5pt; }
    table.assinaturas th, table.assinaturas td { border: 1px solid #64748b; padding: 6px 8px; text-align: center; width: 33.33%; }
    table.assinaturas th { background: #f1f5f9; font-weight: 700; }
    .linha-ass { height: 24px; border-bottom: 1px solid #94a3b8; margin: 10px 10px 4px 10px; }
  </style>
</head>
<body>
  <div class="capa-pop">
    <div class="capa-pop-top">
      <div>
        <div class="capa-pop-gov">GOVERNO DO ESTADO DE SÃO PAULO · SECRETARIA DE ESTADO DA SAÚDE</div>
        <div class="capa-pop-hosp">CAIS CLEMENTE FERREIRA DE LINS</div>
        <div class="capa-pop-end">CNES 2081725 · Estrada Lins-Guaiçara, S/N – KM 04 · CEP 16400-970 · Lins/SP · Tel: (14) 3533-1600</div>
      </div>
      ${LOGO_DATA_URI ? `<div class="capa-pop-logo"><img src="${LOGO_DATA_URI}" alt="ZORION Saúde v2" /></div>` : ""}
    </div>
    <div class="capa-pop-hero">
      <div class="capa-pop-codigo">${escapeHtml(pop.codigo)}</div>
      <div class="capa-pop-tipo">PROCEDIMENTO OPERACIONAL PADRÃO</div>
      <h1 class="capa-pop-titulo">${escapeHtml(pop.titulo)}</h1>
      <div class="capa-pop-setor">SETOR / APLICAÇÃO: ${escapeHtml(pop.setor)}</div>
    </div>
    <div class="capa-pop-conteudo">
      <h3>Telas e procedimentos incluídos (${pop.passos.length} passo(s))</h3>
      <ol>${pop.passos.map((p) => `<li><strong>${escapeHtml(p.titulo)}</strong></li>`).join("")}</ol>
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
      <div class="capa-pop-lgpd">ZORION Saúde v2 · Documento oficial de uso interno · Capturas reais com proteção LGPD (nomes e documentos embaçados).</div>
    </div>
  </div>

  <table class="cabecalho-oficial">
    <tr>
      <td colspan="3">
        <div class="cab-gov">GOVERNO DO ESTADO DE SÃO PAULO · SECRETARIA DE ESTADO DA SAÚDE</div>
        <div class="cab-hosp">CAIS CLEMENTE FERREIRA DE LINS — CNES 2081725</div>
        <div class="cab-end">Estrada Lins-Guaiçara, S/N – KM 04 · CEP 16400-970 · Lins/SP · Tel: (14) 3533-1600</div>
      </td>
      <td class="cab-meta">
        <div><strong>CÓDIGO:</strong> ${escapeHtml(pop.codigo)}</div>
        <div><strong>VERSÃO:</strong> v${escapeHtml(pop.versao)}</div>
        <div><strong>EMISSÃO:</strong> ${dataHoje}</div>
      </td>
    </tr>
    <tr><td colspan="4" class="cab-titulo">PROCEDIMENTO OPERACIONAL PADRÃO (POP) — ${escapeHtml(pop.titulo)}</td></tr>
    <tr>
      <td colspan="2" class="cab-sub"><strong>Setor / Aplicação:</strong> ${escapeHtml(pop.setor)}</td>
      <td colspan="2" class="cab-sub"><strong>Edição:</strong> ZORION Saúde v2 (${escapeHtml(pop.editionKey.toUpperCase())})</td>
    </tr>
  </table>

  <div class="bloco-info"><h4>1. Objetivo</h4><p>${escapeHtml(pop.objetivo)}</p></div>
  <div class="bloco-info"><h4>2. Responsáveis pela Execução</h4><p>${escapeHtml(pop.responsaveis)}</p></div>
  <div class="bloco-info">
    <h4>3. Atalhos Comuns da Barra Superior</h4>
    <table class="tabela-atalhos">
      <thead><tr><th>Recurso</th><th>Finalidade no dia a dia</th></tr></thead>
      <tbody>
        <tr><td><strong>Plantão Hoje</strong></td><td>Exibe em tempo real os profissionais escalados no turno atual segundo o RH.</td></tr>
        <tr><td><strong>Ir para... (Ctrl + K)</strong></td><td>Busca rápida para abrir qualquer tela do módulo sem navegar pelo menu.</td></tr>
        <tr><td><strong>Servidor ON</strong></td><td>Confirma conexão ativa com o banco de dados PostgreSQL do hospital.</td></tr>
        <tr><td><strong>Notificações</strong></td><td>Alertas de altas, prescrições, pedidos urgentes e recados do turno.</td></tr>
      </tbody>
    </table>
  </div>
  <div class="bloco-alerta">
    <h4>4. Regras Críticas de Segurança &amp; LGPD</h4>
    <ul>${pop.regrasSeguranca.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
  </div>

  ${passosHtml}

  <div class="bloco-assinaturas">
    <h4>5. Controle de Revisões e Aprovação Institucional</h4>
    <table class="assinaturas">
      <thead><tr><th>Elaboração / TI</th><th>Revisão Técnica (RT / Coordenação)</th><th>Aprovação (Diretoria)</th></tr></thead>
      <tbody><tr>
        <td><div class="linha-ass"></div><span>Data: ${dataHoje}</span></td>
        <td><div class="linha-ass"></div><span>Data: ____/____/______</span></td>
        <td><div class="linha-ass"></div><span>Data: ____/____/______</span></td>
      </tr></tbody>
    </table>
  </div>
</body>
</html>`;
}

async function aplicarBlurLGPD(page) {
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
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.nodeValue || !n.parentElement) continue;
      const tag = n.parentElement.tagName;
      if (tag === "SCRIPT" || tag === "STYLE") continue;
      if (padroesLGPD.some((re) => re.test(n.nodeValue))) nodes.push(n);
    }
    for (const textNode of nodes) {
      let html = textNode.nodeValue.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      for (const re of padroesLGPD) {
        re.lastIndex = 0;
        html = html.replace(
          re,
          (m) => `<span style="display:inline-block;filter:blur(5.5px);background:rgba(148,163,184,0.28);border-radius:4px;padding:0 3px;">${m}</span>`
        );
      }
      const wrapper = document.createElement("span");
      wrapper.innerHTML = html;
      textNode.parentNode.replaceChild(wrapper, textNode);
    }
  });
}

async function main() {
  const rawArgs = process.argv.slice(2).map((s) => s.toLowerCase().trim()).filter(Boolean);
  const reusarFotos = rawArgs.includes("--reusar-fotos");
  const cliFilters = rawArgs.filter((s) => !s.startsWith("--"));
  const targetPops = cliFilters.length > 0 ? POPS.filter((p) => cliFilters.includes(p.editionKey)) : POPS;

  if (targetPops.length === 0) {
    console.error("Nenhuma edição encontrada para:", cliFilters.join(", "));
    process.exit(1);
  }

  let browser;
  let viteProc = null;
  const stopVite = async () => {
    if (!viteProc) return;
    viteProc.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 500));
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
      window.__TAURI_INTERNALS__ = {
        invoke: async (cmd, args = {}) => {
          if (cmd === "query_postgres") {
            const match = String(args.query || "").match(/FROM\s+"([^"]+)"/i);
            const table = match ? match[1] : null;
            return table && mockData[table] ? mockData[table] : [];
          }
          return "OK";
        },
        transformCallback: () => 0,
      };
    }, MOCK_TABLES);

    const shotsBase64 = {};
    const todosPassos = targetPops.flatMap((p) => p.passos);

    if (reusarFotos) {
      console.log("♻️  Reusando capturas já salvas em docs/pops/screenshots/...");
      for (const p of todosPassos) {
        const shotPath = path.join(SHOTS_DIR, `${p.id}.png`);
        if (fs.existsSync(shotPath)) {
          shotsBase64[p.id] = `data:image/png;base64,${fs.readFileSync(shotPath).toString("base64")}`;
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
        ["vite", "--mode", edition, "--port", String(edPort), "--strictPort", "--host", "127.0.0.1"],
        { cwd: ROOT, stdio: "pipe" }
      );
      await waitForServer(edUrl);

      const passosEdicao = passosFaltantes.filter((p) => p.edition === edition);
      for (const p of passosEdicao) {
        const page = await context.newPage();
        const perfil = p.userPerfil || "coordenador";
        await page.addInitScript(
          ({ section, selectedMod, perfil: userP }) => {
            sessionStorage.setItem("zorion_active_section", section);
            sessionStorage.setItem("zorion_selected_module", selectedMod);
            const u = JSON.stringify({
              id: "usr-pop",
              nome: "Equipe CAIS (Manual POP)",
              full_name: "Equipe CAIS (Manual POP)",
              role: "admin",
              perfil: userP,
            });
            localStorage.setItem("pharma_user", u);
            sessionStorage.setItem("zorion_active_user", u);
          },
          { section: p.section, selectedMod: p.selectedMod, perfil }
        );

        console.log(`📸 Capturando [${edition}]: ${p.id} (${p.hash})...`);
        await page.goto(`${edUrl}/?pop_capture=1${p.hash}`, { waitUntil: "load", timeout: 90000 });
        await page.waitForTimeout(1600);

        if (p.clickButtonText) {
          const btn = page.locator("button", { hasText: p.clickButtonText }).first();
          if (await btn.isVisible().catch(() => false)) {
            await btn.click();
            await page.waitForTimeout(600);
          }
        }

        await aplicarBlurLGPD(page);
        await page.waitForTimeout(120);

        const shotPath = path.join(SHOTS_DIR, `${p.id}.png`);
        const buffer = await page.screenshot({ path: shotPath, fullPage: false });
        shotsBase64[p.id] = `data:image/png;base64,${buffer.toString("base64")}`;
        await page.close();
      }
    }
    await stopVite();

    const pdfPage = await browser.newPage();
    const footerTemplate = `
      <div style="width:100%;font-size:8px;color:#64748b;padding:0 12mm;display:flex;justify-content:space-between;font-family:Arial,sans-serif;">
        <span>ZORION Saúde v2 · CAIS Clemente Ferreira de Lins (CNES 2081725)</span>
        <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
      </div>`;

    for (const pop of targetPops) {
      const html = buildSinglePopHtml(pop, shotsBase64);
      await pdfPage.setContent(html, { waitUntil: "load" });
      await pdfPage.pdf({
        path: path.join(OUT_DIR, pop.arquivo),
        format: "A4",
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: "<div></div>",
        footerTemplate,
      });
      console.log(`📄 PDF gerado: ${pop.arquivo}`);
    }
  } finally {
    if (browser) await browser.close();
    await stopVite();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("❌ Erro ao gerar POPs:", err);
    process.exit(1);
  });
}
