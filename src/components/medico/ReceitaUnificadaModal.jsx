import { useState, useMemo } from "react";
import {
  Printer,
  X,
  FileText,
  AlertTriangle,
  CheckCircle2,
  ArrowRightLeft,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
import { isPrescricaoAtiva } from "@/utils/prescricaoUtils";

function fmtDate(value) {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [ano, mes, dia] = iso.split("-");
  if (!ano || !mes || !dia) return String(value);
  return `${dia}/${mes}/${ano}`;
}

function toNum(v) {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Formata o aprazamento 24h no padrão hospitalar 08h-14h-22h-06h (ex.: "1-0-0-1" ou "1-1-1-1").
 */
function formatGrade(p) {
  if (!p) return "—";
  const d08 = toNum(p.dose08);
  const d14 = toNum(p.dose14);
  const d22 = toNum(p.dose22);
  const d06 = toNum(p.dose06);
  if (d08 + d14 + d22 + d06 > 0) {
    return `${d08}-${d14}-${d22}-${d06}`;
  }
  return p.esquemaPosologico || "—";
}

function totalDiarioItem(p) {
  if (!p) return 0;
  const soma = toNum(p.dose08) + toNum(p.dose14) + toNum(p.dose22) + toNum(p.dose06);
  return soma > 0 ? soma : toNum(p.totalDiario);
}

function isFrequenciaEspecial(freq) {
  if (!freq) return false;
  const f = String(freq).trim().toLowerCase();
  return !["diaria", "diária", "diario", "diário"].includes(f);
}

export function ReceitaUnificadaModal({
  open,
  onOpenChange,
  patient,
  prescricoes = [],
  todasPrescricoes = [],
  doctor = {},
}) {
  const [obsGeral, setObsGeral] = useState("");
  const [tipoReceituario, setTipoReceituario] = useState("comum"); // "comum" | "especial_344"
  const headerConfig = useMemo(() => (open ? getReceitaHeaderConfig() : getReceitaHeaderConfig()), [open]);
  const logoSrc = getReceitaLogoSrc(headerConfig);

  const lista = useMemo(
    () => (Array.isArray(prescricoes) ? prescricoes.filter(Boolean) : []),
    [prescricoes]
  );

  // Mapa de todas as prescrições do paciente para localizar a prescrição anterior de alterações
  const allById = useMemo(() => {
    const map = new Map();
    for (const item of Array.isArray(todasPrescricoes) ? todasPrescricoes : []) {
      if (item?.id) map.set(String(item.id), item);
    }
    for (const item of lista) {
      if (item?.id) map.set(String(item.id), item);
    }
    return map;
  }, [todasPrescricoes, lista]);

  // Classifica automaticamente em: ALTERAÇÃO (De -> Para), PRESCRITO e SUSPENSÃO
  const { alteracoes, prescritos, suspensoes } = useMemo(() => {
    const alt = [];
    const presc = [];
    const susp = [];

    // IDs de prescrições antigas que já serão exibidas dentro do bloco de Alteração ("DE ... p/ ...")
    const consumidasComoOrigem = new Set();

    const ativasLista = lista.filter((p) => isPrescricaoAtiva(p));
    const inativasLista = lista.filter((p) => !isPrescricaoAtiva(p));

    for (const p of ativasLista) {
      let anterior = p.prescricao_anterior_id
        ? allById.get(String(p.prescricao_anterior_id))
        : null;

      // Caso o médico tenha marcado manualmente na tabela tanto a antiga "Substituída" quanto a nova "Ativa" do mesmo medicamento
      if (!anterior) {
        const medKey = String(p.medicamentoId || p.medicamento_id || p.medicamentoNome || "").toLowerCase();
        anterior = inativasLista.find((old) => {
          if (consumidasComoOrigem.has(String(old.id))) return false;
          const oldKey = String(old.medicamentoId || old.medicamento_id || old.medicamentoNome || "").toLowerCase();
          const st = String(old.status || "").toLowerCase();
          return medKey && oldKey === medKey && (st.includes("substitu") || st.includes("alter"));
        }) || null;
      }

      if (anterior) {
        consumidasComoOrigem.add(String(anterior.id));
        alt.push({ atual: p, anterior });
      } else {
        presc.push(p);
      }
    }

    for (const p of inativasLista) {
      if (consumidasComoOrigem.has(String(p.id))) continue;
      susp.push(p);
    }

    return { alteracoes: alt, prescritos: presc, suspensoes: susp };
  }, [lista, allById]);

  const totalItensExibidos = alteracoes.length + prescritos.length + suspensoes.length;

  const handlePrint = () => {
    window.print();
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[96vw] max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 rounded-2xl print:max-w-none print:max-h-none print:overflow-visible print:bg-white print:border-0 print:shadow-none">
        {/* Estilos dedicados de impressão A4 (funciona nativamente no Tauri sem pop-up) */}
        <style>{`
          @media print {
            @page {
              size: A4 portrait;
              margin: 10mm 12mm;
            }
            body * {
              visibility: hidden !important;
            }
            #receita-unificada-print-area,
            #receita-unificada-print-area * {
              visibility: visible !important;
            }
            #receita-unificada-print-area {
              position: fixed !important;
              inset: 0 !important;
              width: 100% !important;
              max-width: none !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              box-shadow: none !important;
              border: none !important;
              border-radius: 0 !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .receita-item-card {
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
            .receita-via-break {
              break-before: page !important;
              page-break-before: always !important;
              margin-top: 0 !important;
              padding-top: 0 !important;
              border-top: none !important;
            }
          }
        `}</style>

        {/* Barra superior de controle (oculta na impressão) */}
        <DialogHeader className="no-print px-5 py-3.5 bg-white border-b border-slate-200 flex flex-row items-center justify-between gap-3 shrink-0">
          <div>
            <DialogTitle className="flex items-center gap-2 text-base font-black text-slate-900">
              <FileText className="w-5 h-5 text-blue-600" />
              Receituário Médico Unificado ({totalItensExibidos}{" "}
              {totalItensExibidos === 1 ? "item" : "itens"})
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Prévia A4 pronta para impressão, assinatura e carimbo.
              {alteracoes.length > 0 && ` · ${alteracoes.length} alteração(ões)`}
              {prescritos.length > 0 && ` · ${prescritos.length} prescrito(s)`}
              {suspensoes.length > 0 && ` · ${suspensoes.length} suspensão(ões)`}
            </DialogDescription>
          </div>
          <div className="flex items-center gap-2 pr-6">
            <Button
              type="button"
              onClick={handlePrint}
              disabled={totalItensExibidos === 0}
              className="rounded-xl h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
            >
              <Printer className="w-4 h-4" />
              Imprimir Receita (A4)
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl h-9 text-xs font-bold"
            >
              <X className="w-4 h-4 mr-1" />
              Fechar
            </Button>
          </div>
        </DialogHeader>

        {/* Corpo com seletor de tipo (Comum 1 Via / Controle Especial 344 2 Vias) + observação + Prévia A4 */}
        <div className="flex-1 overflow-y-auto zorion-scrollbar p-4 sm:p-6 space-y-4">
          <div className="no-print bg-white rounded-xl border border-slate-200 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                Modelo do Receituário:
              </span>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setTipoReceituario("comum")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    tipoReceituario === "comum"
                      ? "bg-white text-blue-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Receituário Hospitalar (1 Via)
                </button>
                <button
                  type="button"
                  onClick={() => setTipoReceituario("especial_344")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    tipoReceituario === "especial_344"
                      ? "bg-white text-blue-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Controle Especial · Portaria 344 (2 Vias)
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">
                Observação geral para constar nesta receita (opcional)
              </Label>
              <Textarea
                value={obsGeral}
                onChange={(e) => setObsGeral(e.target.value)}
                placeholder="Ex.: Conduta ajustada em visita médica. Manter monitoramento clínico..."
                rows={2}
                className="text-xs rounded-xl bg-slate-50 border-slate-200"
              />
            </div>
          </div>

          {/* ─── FOLHA A4 OFICIAL PARA IMPRESSÃO ─── */}
          <div
            id="receita-unificada-print-area"
            className="bg-white mx-auto max-w-[794px] p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm text-slate-900 space-y-6"
          >
            {(tipoReceituario === "especial_344"
              ? [
                  { viaLabel: "1ª VIA — RETENÇÃO DA FARMÁCIA", key: "via-1" },
                  { viaLabel: "2ª VIA — ORIENTAÇÃO AO PACIENTE", key: "via-2" },
                ]
              : [{ viaLabel: null, key: "via-unica" }]
            ).map(({ viaLabel, key }, viaIdx) => (
              <div
                key={key}
                className={
                  viaIdx > 0
                    ? "receita-via-break space-y-5 pt-8 mt-8 border-t-2 border-dashed border-slate-300"
                    : "space-y-5"
                }
              >
                {viaLabel && (
                  <div className="flex items-center justify-between rounded-md bg-slate-900 text-white px-3 py-1.5 text-[10.5px] font-black uppercase tracking-wider">
                    <span>Receituário de Controle Especial · Portaria 344/98</span>
                    <span>{viaLabel}</span>
                  </div>
                )}
            {/* CABEÇALHO OFICIAL DO ESTADO DE SÃO PAULO (CONFIGURÁVEL) */}
            <div className="flex items-center justify-between gap-4 pb-3.5 border-b-2 border-slate-900">
              <div className="flex items-center gap-4">
                <img
                  src={logoSrc}
                  alt="Brasão / Símbolo Oficial"
                  className="h-16 w-auto max-w-[140px] object-contain shrink-0"
                />
                <div className="space-y-0.5">
                  <p className="text-[11px] font-black tracking-wide uppercase text-slate-900">
                    {headerConfig.governo}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    {headerConfig.secretaria}
                  </p>
                  <p className="text-sm font-black uppercase text-slate-950 tracking-tight">
                    {headerConfig.unidade}
                  </p>
                  {headerConfig.governador && (
                    <p className="text-[10px] font-semibold text-slate-600">
                      {headerConfig.governador}
                    </p>
                  )}
                  {(headerConfig.cnes || headerConfig.endereco) && (
                    <p className="text-[9.5px] text-slate-600 leading-snug">
                      {[
                        headerConfig.cnes ? `CNES: ${headerConfig.cnes}` : "",
                        headerConfig.endereco,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0 border-l border-slate-300 pl-3.5">
                <span className="inline-block px-2.5 py-1 rounded border-2 border-slate-900 text-[10px] font-black uppercase tracking-wider text-slate-950">
                  Prescrição Médica
                </span>
                <p className="text-xs font-mono font-bold text-slate-900 mt-1.5">
                  {new Date().toLocaleDateString("pt-BR")}
                </p>
                <p className="text-[10px] font-mono text-slate-600">
                  {new Date().toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            </div>

            {/* IDENTIFICAÇÃO DO PACIENTE */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-900/25 bg-slate-50 p-3 text-xs">
              <div className="col-span-2">
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Paciente
                </span>
                <strong className="text-sm font-black text-slate-950 uppercase">
                  {patient?.nome || lista[0]?.pacienteNome || "—"}
                </strong>
              </div>
              <div>
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Prontuário
                </span>
                <strong className="font-mono text-sm font-bold text-slate-950">
                  {patient?.prontuario || lista[0]?.prontuario || "—"}
                </strong>
              </div>
              <div>
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Ala / Leito
                </span>
                <strong className="text-sm font-bold text-slate-950">
                  {patient?.alaNome || lista[0]?.alaNome || "—"} /{" "}
                  {patient?.leito || lista[0]?.leito || "—"}
                </strong>
              </div>
            </div>

            {/* LEGENDA DE APRAZAMENTO HOSPITALAR */}
            <div className="flex items-center justify-between text-[10px] text-slate-600 border-b border-slate-200 pb-1.5">
              <span>
                <strong>Legenda do Esquema 24h:</strong> 08h (Manhã) – 14h (Tarde) – 22h (Noite) – 06h (Madrugada)
              </span>
              <span className="font-mono font-semibold text-slate-700">
                Total: {totalItensExibidos} {totalItensExibidos === 1 ? "item" : "itens"}
              </span>
            </div>

            {/* ─── SEÇÃO 1: ALTERAÇÕES DE PRESCRIÇÃO (DE → PARA) ─── */}
            {alteracoes.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b-2 border-amber-600 pb-1">
                  <div className="flex items-center gap-1.5">
                    <ArrowRightLeft className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <h3 className="text-[11px] font-black uppercase tracking-wider text-amber-900">
                      Alterações de Conduta ({alteracoes.length})
                    </h3>
                  </div>
                  <span className="text-[9.5px] font-bold uppercase text-amber-800">
                    Dose Anterior → Nova Dose
                  </span>
                </div>

                <div className="divide-y divide-amber-200 border border-amber-300 rounded-lg bg-amber-50/35 overflow-hidden">
                  {alteracoes.map(({ atual, anterior }, idx) => {
                    const gradeAnt = formatGrade(anterior);
                    const gradeNova = formatGrade(atual);
                    const totalDia = totalDiarioItem(atual);
                    const motivo =
                      atual.motivo_alteracao ||
                      anterior?.motivo_alteracao ||
                      atual.observacoes ||
                      "";

                    return (
                      <div key={atual.id || idx} className="receita-item-card p-3 text-xs space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center flex-wrap gap-2">
                            <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-black text-[9.5px] uppercase tracking-wider shrink-0">
                              Alteração
                            </span>
                            <p className="font-black text-slate-950 text-[13px] uppercase">
                              {atual.medicamentoNome || atual.medicamento_nome || "Medicamento"}{" "}
                              <span className="font-semibold text-slate-700 text-xs normal-case">
                                {[atual.concentracao, atual.apresentacao].filter(Boolean).join(" · ")}
                              </span>
                            </p>
                          </div>
                          {totalDia > 0 && (
                            <span className="font-mono font-bold text-slate-900 shrink-0">
                              {totalDia} {atual.unidade_dose || "un"}/dia
                            </span>
                          )}
                        </div>

                        {/* Destaque De -> Para (ex.: 1-0-0-1 p/ 1-1-1-1) */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-white border border-amber-200 rounded-md px-3 py-1.5">
                          <div className="flex items-center gap-2 font-mono text-xs">
                            <span className="text-slate-500 line-through font-semibold">
                              {gradeAnt}
                            </span>
                            <span className="font-sans font-black text-amber-800 text-[11px] uppercase">
                              p/
                            </span>
                            <span className="font-black text-slate-950 text-[13px]">
                              {gradeNova}
                            </span>
                          </div>
                          <span className="text-slate-700">
                            <strong>Via:</strong> {atual.viaAdministracao || atual.via_administracao || "Oral"}
                          </span>
                          {isFrequenciaEspecial(atual.tipoFrequencia) && (
                            <span className="text-slate-700">
                              <strong>Freq.:</strong> {atual.tipoFrequencia}
                              {atual.diasSemana ? ` (${atual.diasSemana})` : ""}
                            </span>
                          )}
                          <span className="text-slate-700">
                            <strong>Vigência:</strong> {fmtDate(atual.dataInicio || atual.data_inicio)}
                            {atual.dataFim || atual.data_fim
                              ? ` até ${fmtDate(atual.dataFim || atual.data_fim)}`
                              : " (Uso contínuo)"}
                          </span>
                        </div>

                        {motivo && (
                          <p className="text-[11px] text-amber-950">
                            <strong>Motivo / Obs.:</strong> {motivo}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ─── SEÇÃO 2: PRESCRITOS (NOVOS / MANTIDOS) ─── */}
            {prescritos.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b-2 border-slate-900 pb-1">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-950">
                      Medicações Prescritas ({prescritos.length})
                    </h3>
                  </div>
                </div>

                <div className="divide-y divide-slate-200 border border-slate-300 rounded-lg overflow-hidden">
                  {prescritos.map((p, idx) => {
                    const grade = formatGrade(p);
                    const totalDia = totalDiarioItem(p);
                    return (
                      <div key={p.id || idx} className="receita-item-card p-3 text-xs space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center flex-wrap gap-2">
                            <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-black text-[9.5px] uppercase tracking-wider shrink-0">
                              Prescrito
                            </span>
                            <p className="font-black text-slate-950 text-[13px] uppercase">
                              {idx + 1}. {p.medicamentoNome || p.medicamento_nome || "Medicamento"}{" "}
                              <span className="font-semibold text-slate-700 text-xs normal-case">
                                {[p.concentracao, p.apresentacao].filter(Boolean).join(" · ")}
                              </span>
                            </p>
                          </div>
                          {totalDia > 0 && (
                            <span className="font-mono font-bold text-slate-900 shrink-0">
                              {totalDia} {p.unidade_dose || "un"}/dia
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-slate-800 pl-1">
                          <span>
                            <strong>Esquema:</strong>{" "}
                            <span className="font-mono font-black text-slate-950 text-[12.5px]">
                              {grade}
                            </span>
                          </span>
                          <span>
                            <strong>Via:</strong> {p.viaAdministracao || p.via_administracao || "Oral"}
                          </span>
                          {p.is_liquido && (
                            <span className="font-bold text-sky-800">
                              <strong>Dispensação:</strong> {Math.max(1, Number(p.frascos_dispensa) || 1)} frasco(s) fechado(s)
                            </span>
                          )}
                          {isFrequenciaEspecial(p.tipoFrequencia) && (
                            <span>
                              <strong>Freq.:</strong> {p.tipoFrequencia}
                              {p.diasSemana ? ` (${p.diasSemana})` : ""}
                            </span>
                          )}
                          <span>
                            <strong>Início:</strong> {fmtDate(p.dataInicio || p.data_inicio)}
                            {p.dataFim || p.data_fim
                              ? ` até ${fmtDate(p.dataFim || p.data_fim)}`
                              : " (Uso contínuo)"}
                          </span>
                        </div>

                        {p.observacoes && (
                          <p className="text-[11px] text-slate-600 italic pl-1">
                            Obs.: {p.observacoes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ─── SEÇÃO 3: SUSPENSÕES ─── */}
            {suspensoes.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b-2 border-rose-700 pb-1">
                  <div className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                    <h3 className="text-[11px] font-black uppercase tracking-wider text-rose-900">
                      Medicações Suspensas ({suspensoes.length})
                    </h3>
                  </div>
                </div>

                <div className="divide-y divide-rose-200 border border-rose-300 rounded-lg bg-rose-50/40 overflow-hidden">
                  {suspensoes.map((p, idx) => {
                    const gradeAnt = formatGrade(p);
                    const dataSusp = p.data_alteracao || p.data_suspensao || p.dataFim || p.data_fim;
                    const motivo = p.motivo_alteracao || p.motivo_suspensao || p.observacoes;
                    return (
                      <div key={p.id || idx} className="receita-item-card p-3 text-xs space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center flex-wrap gap-2">
                            <span className="px-2 py-0.5 rounded bg-rose-700 text-white font-black text-[9.5px] uppercase tracking-wider shrink-0">
                              Suspensão
                            </span>
                            <p className="font-bold text-slate-900 text-[13px] uppercase line-through">
                              {p.medicamentoNome || p.medicamento_nome || "Medicamento"}{" "}
                              <span className="font-normal text-slate-600 text-xs normal-case">
                                {[p.concentracao, p.apresentacao].filter(Boolean).join(" · ")}
                              </span>
                            </p>
                          </div>
                          {dataSusp && (
                            <span className="font-mono text-[10.5px] font-semibold text-rose-800 shrink-0">
                              Em {fmtDate(dataSusp)}
                            </span>
                          )}
                        </div>

                        <p className="text-slate-700 pl-1">
                          <strong>Esquema suspenso:</strong>{" "}
                          <span className="font-mono font-bold line-through">{gradeAnt}</span> ·{" "}
                          <strong>Via:</strong> {p.viaAdministracao || p.via_administracao || "Oral"}
                        </p>

                        {motivo && (
                          <p className="text-[11px] text-rose-900 font-medium pl-1">
                            <strong>Motivo:</strong> {motivo}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* OBSERVAÇÃO GERAL DA RECEITA */}
            {obsGeral.trim() && (
              <div className="receita-item-card rounded-lg border border-slate-400 p-3 text-xs">
                <span className="block text-[9.5px] font-black uppercase tracking-wider text-slate-600 mb-1">
                  Observações Clínicas
                </span>
                <p className="text-slate-900 whitespace-pre-wrap leading-relaxed">{obsGeral}</p>
              </div>
            )}

            {/* ÁREA DE ASSINATURA E CARIMBO DO MÉDICO */}
            <div className="receita-item-card pt-10 mt-6 flex flex-col items-center justify-center text-center">
              <div className="w-80 border-t-2 border-slate-900 pt-2">
                <p className="text-xs font-black text-slate-950 uppercase">
                  {doctor?.nome || lista[0]?.medico_nome || "Médico Prescritor"}
                </p>
                <p className="text-[11px] font-mono font-bold text-slate-700">
                  CRM {doctor?.crm || lista[0]?.medico_crm || "________________"}
                  {doctor?.rqe ? ` · RQE ${doctor.rqe}` : ""}
                </p>
                {doctor?.especialidade && (
                  <p className="text-[10px] font-semibold text-slate-600">
                    {doctor.especialidade}
                  </p>
                )}
                <p className="text-[9.5px] uppercase tracking-wider text-slate-500 mt-1">
                  Assinatura e Carimbo do Médico
                </p>
              </div>
            </div>

            {/* QUADROS OFICIAIS PORTARIA 344 (COMPRADOR / FORNECEDOR) */}
            {tipoReceituario === "especial_344" && (
              <div className="receita-item-card grid grid-cols-2 gap-3 pt-2 text-[10px]">
                <div className="rounded-lg border border-slate-400 p-2.5 space-y-1.5">
                  <p className="font-black uppercase text-slate-800 border-b border-slate-300 pb-1">
                    Identificação do Comprador
                  </p>
                  <p>Nome: ___________________________________________</p>
                  <p>RG / Órg. Emissor: ________________________________</p>
                  <p>Endereço: ________________________________________</p>
                  <p>Cidade/UF: _____________________ Tel: _____________</p>
                </div>
                <div className="rounded-lg border border-slate-400 p-2.5 space-y-1.5">
                  <p className="font-black uppercase text-slate-800 border-b border-slate-300 pb-1">
                    Identificação do Fornecedor (Farmácia)
                  </p>
                  <p>Dispensado em: ____/____/________</p>
                  <p>Lote / Quantidade: _______________________________</p>
                  <p className="pt-4 border-t border-slate-300 text-center text-[9px] text-slate-500">
                    Assinatura e CRF do Farmacêutico
                  </p>
                </div>
              </div>
            )}

            {headerConfig.rodape && (
              <p className="text-center text-[9.5px] text-slate-500 pt-3 border-t border-slate-200">
                {headerConfig.rodape}
              </p>
            )}
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
