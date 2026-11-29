import { useMemo, useState } from "react";
import {
  Printer,
  CheckCircle2,
  Clock,
  XCircle,
  ClipboardList,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
import { isPrescricaoAtiva, isPrescricaoDoPaciente } from "@/utils/prescricaoUtils";
import { cn } from "@/lib/utils";

const HORARIOS_COLUNAS = [
  { key: "dose08", hora: "08:00", turno: "Manhã" },
  { key: "dose14", hora: "14:00", turno: "Tarde" },
  { key: "dose22", hora: "22:00", turno: "Noite" },
  { key: "dose06", hora: "06:00", turno: "Madrugada" },
];

function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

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

function getDoseNoHorario(prescricao, col) {
  const direto = toNum(prescricao?.[col.key]);
  if (direto > 0) return direto;
  if (prescricao?.dose_por_horario) {
    try {
      const parsed = JSON.parse(prescricao.dose_por_horario);
      if (Array.isArray(parsed)) {
        const match = parsed.find((d) => String(d.hora || "").startsWith(col.hora.slice(0, 2)));
        if (match) return toNum(match.dose);
      }
    } catch {
      // ignore
    }
  }
  return 0;
}

export function FolhaAprazamentoEnfermagem({
  pacientes = [],
  prescricoes = [],
  administracoes = [],
  pacienteSelecionadoId = "",
  onSelecionarPaciente,
  onChecarHorario,
  headerConfigVersion = 0,
}) {
  const [dataFolha, setDataFolha] = useState(hojeISO);
  const [obsManual, setObsManual] = useState("");

  const headerConfig = useMemo(() => {
    void headerConfigVersion;
    return getReceitaHeaderConfig();
  }, [headerConfigVersion]);
  const logoSrc = getReceitaLogoSrc(headerConfig);

  const pacienteAtual = useMemo(() => {
    if (!pacientes.length) return null;
    return (
      pacientes.find((p) => String(p.id) === String(pacienteSelecionadoId)) ||
      pacientes[0]
    );
  }, [pacientes, pacienteSelecionadoId]);

  const prescricoesAtivasPaciente = useMemo(() => {
    if (!pacienteAtual) return [];
    return (Array.isArray(prescricoes) ? prescricoes : []).filter(
      (pr) => !pr.deleted_at && isPrescricaoAtiva(pr) && isPrescricaoDoPaciente(pr, pacienteAtual)
    );
  }, [prescricoes, pacienteAtual]);

  // Mapa de checagens registradas no sistema para o paciente na data selecionada
  const checagensMap = useMemo(() => {
    const map = new Map();
    if (!pacienteAtual) return map;
    for (const adm of Array.isArray(administracoes) ? administracoes : []) {
      if (!adm || adm.deleted_at) continue;
      if (String(adm.paciente_id) !== String(pacienteAtual.id)) continue;
      const dataAdm = String(adm.data_administracao || adm.data || adm.created_at || "").slice(0, 10);
      if (dataAdm !== dataFolha) continue;
      const horaChave = String(adm.horario_previsto || adm.horario_administrado || "").slice(0, 5);
      const chave = `${adm.prescricao_id}__${horaChave}`;
      map.set(chave, adm);
    }
    return map;
  }, [administracoes, pacienteAtual, dataFolha]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      {/* Estilos dedicados de impressão A4 Paisagem (nativo no Tauri sem pop-up) */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 8mm 10mm;
          }
          body * {
            visibility: hidden !important;
          }
          #folha-aprazamento-print-area,
          #folha-aprazamento-print-area * {
            visibility: visible !important;
          }
          #folha-aprazamento-print-area {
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
        }
      `}</style>

      {/* Barra de controles (oculta na impressão) */}
      <Card className="no-print rounded-2xl border-slate-200/80 bg-white p-4 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                Folha de Aprazamento
              </span>
            </div>

            <Select
              value={pacienteAtual?.id ? String(pacienteAtual.id) : ""}
              onValueChange={(val) => onSelecionarPaciente?.(val)}
            >
              <SelectTrigger className="w-full sm:w-72 h-9 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold">
                <SelectValue placeholder="Selecione o paciente..." />
              </SelectTrigger>
              <SelectContent>
                {pacientes.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.nome} · {p.alaNome || "—"} / Leito {p.leito || "—"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <Input
                type="date"
                value={dataFolha}
                onChange={(e) => setDataFolha(e.target.value)}
                className="h-9 w-36 rounded-xl bg-slate-50 border-slate-200 text-xs font-semibold"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={obsManual}
              onChange={(e) => setObsManual(e.target.value)}
              placeholder="Observação do plantão para sair impressa (opcional)..."
              className="h-9 w-full sm:w-64 rounded-xl bg-slate-50 border-slate-200 text-xs"
            />
            <Button
              type="button"
              onClick={handlePrint}
              disabled={!pacienteAtual}
              className="rounded-xl h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
            >
              <Printer className="w-4 h-4" />
              Imprimir Folha (A4)
            </Button>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 mt-2">
          Clique diretamente em qualquer horário abaixo para <strong>checar no sistema</strong> ou clique em{" "}
          <strong>Imprimir Folha (A4)</strong> para os técnicos anotarem manualmente à caneta.
        </p>
      </Card>

      {/* ─── FOLHA OFICIAL DE APRAZAMENTO DE ENFERMAGEM (A4 PAISAGEM) ─── */}
      <div
        id="folha-aprazamento-print-area"
        className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 text-slate-900 space-y-4"
      >
        {/* CABEÇALHO OFICIAL (MESMO DO RECEITUÁRIO MÉDICO / CONFIGURÁVEL) */}
        <div className="flex items-center justify-between gap-4 pb-3 border-b-2 border-slate-900">
          <div className="flex items-center gap-3.5">
            <img
              src={logoSrc}
              alt="Brasão Oficial"
              className="h-14 w-auto max-w-[130px] object-contain shrink-0"
            />
            <div className="space-y-0.5">
              <p className="text-[10.5px] font-black tracking-wide uppercase text-slate-900">
                {headerConfig.governo}
              </p>
              <p className="text-[9.5px] font-bold uppercase text-slate-700">
                {headerConfig.secretaria}
              </p>
              <p className="text-sm font-black uppercase text-slate-950 tracking-tight">
                {headerConfig.unidade}
              </p>
              {headerConfig.governador && (
                <p className="text-[9.5px] font-semibold text-slate-600">
                  {headerConfig.governador}
                </p>
              )}
              {(headerConfig.cnes || headerConfig.endereco) && (
                <p className="text-[9px] text-slate-600">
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
              Folha de Aprazamento · Enfermagem
            </span>
            <p className="text-xs font-mono font-bold text-slate-900 mt-1.5">
              Data: {fmtDate(dataFolha)}
            </p>
            <p className="text-[9.5px] text-slate-500">
              Checagem 24h (Manual e Digital)
            </p>
          </div>
        </div>

        {/* IDENTIFICAÇÃO DO PACIENTE */}
        {pacienteAtual ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-900/25 bg-slate-50 p-3 text-xs">
            <div className="col-span-2">
              <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500">
                Paciente
              </span>
              <strong className="text-sm font-black text-slate-950 uppercase">
                {pacienteAtual.nome}
              </strong>
            </div>
            <div>
              <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500">
                Prontuário
              </span>
              <strong className="font-mono text-sm font-bold text-slate-950">
                {pacienteAtual.prontuario || "—"}
              </strong>
            </div>
            <div>
              <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500">
                Ala / Leito
              </span>
              <strong className="text-sm font-bold text-slate-950">
                {pacienteAtual.alaNome || "—"} / {pacienteAtual.leito || "—"}
              </strong>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
            Nenhum paciente selecionado.
          </div>
        )}

        {/* TABELA DE APRAZAMENTO 24H */}
        {pacienteAtual && (
          <div className="overflow-x-auto rounded-lg border border-slate-900/30">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b-2 border-slate-900 text-slate-900">
                  <th className="p-2.5 text-left font-black uppercase text-[10px] border-r border-slate-300 w-[30%]">
                    Medicamento · Concentração · Via
                  </th>
                  <th className="p-2.5 text-center font-black uppercase text-[10px] border-r border-slate-300 w-[10%]">
                    Esquema
                  </th>
                  {HORARIOS_COLUNAS.map((col) => (
                    <th
                      key={col.hora}
                      className="p-2 text-center font-black uppercase text-[10px] border-r border-slate-300 last:border-r-0 w-[15%]"
                    >
                      <span className="block font-mono text-xs">{col.hora}</span>
                      <span className="block text-[9px] font-semibold text-slate-600">
                        {col.turno}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                {prescricoesAtivasPaciente.map((pr, idx) => {
                  const unidade = pr.unidade_dose || "comp";
                  const d08 = getDoseNoHorario(pr, HORARIOS_COLUNAS[0]);
                  const d14 = getDoseNoHorario(pr, HORARIOS_COLUNAS[1]);
                  const d22 = getDoseNoHorario(pr, HORARIOS_COLUNAS[2]);
                  const d06 = getDoseNoHorario(pr, HORARIOS_COLUNAS[3]);
                  const grade = `${d08}-${d14}-${d22}-${d06}`;

                  return (
                    <tr key={pr.id || idx} className="hover:bg-slate-50/70">
                      <td className="p-2.5 border-r border-slate-300 align-top">
                        <p className="font-black text-slate-950 uppercase text-[11.5px] leading-snug">
                          {idx + 1}. {pr.medicamentoNome || pr.medicamento_nome || "Medicamento"}
                        </p>
                        <p className="text-[10px] text-slate-600 mt-0.5">
                          {[
                            pr.concentracao,
                            pr.apresentacao,
                            `Via: ${pr.viaAdministracao || pr.via_administracao || "Oral"}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {pr.observacoes && (
                          <p className="text-[9.5px] text-slate-500 italic mt-0.5">
                            Obs.: {pr.observacoes}
                          </p>
                        )}
                      </td>

                      <td className="p-2 border-r border-slate-300 text-center align-middle">
                        <span className="font-mono font-black text-slate-950 text-xs block">
                          {grade}
                        </span>
                        <span className="text-[9.5px] text-slate-600 block mt-0.5">
                          ({unidade})
                        </span>
                      </td>

                      {HORARIOS_COLUNAS.map((col) => {
                        const dose = getDoseNoHorario(pr, col);
                        const checagem = checagensMap.get(`${pr.id}__${col.hora}`);

                        if (dose <= 0) {
                          return (
                            <td
                              key={col.hora}
                              className="p-2 border-r border-slate-300 last:border-r-0 text-center text-slate-300 align-middle bg-slate-50/40"
                            >
                              —
                            </td>
                          );
                        }

                        const status = String(checagem?.status || "").toLowerCase();
                        const isOk = status === "administrado";
                        const isNao = status === "nao_administrado";
                        const isAdiado = status === "adiado";

                        return (
                          <td
                            key={col.hora}
                            className="p-1.5 border-r border-slate-300 last:border-r-0 text-center align-middle"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onChecarHorario?.(pacienteAtual, pr, col.hora, dose)
                              }
                              className={cn(
                                "w-full min-h-[48px] rounded-md border px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer",
                                isOk
                                  ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                                  : isNao
                                  ? "border-rose-400 bg-rose-50 text-rose-900"
                                  : isAdiado
                                  ? "border-amber-400 bg-amber-50 text-amber-900"
                                  : "border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/50 text-slate-800"
                              )}
                              title="Clique para registrar checagem no sistema"
                            >
                              <span className="font-mono font-black text-[11px]">
                                {dose} {unidade}
                              </span>

                              {isOk ? (
                                <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-800">
                                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  {checagem?.horario_administrado || col.hora}
                                </span>
                              ) : isNao ? (
                                <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-rose-800">
                                  <XCircle className="w-3 h-3 shrink-0" />
                                  Não adm.
                                </span>
                              ) : isAdiado ? (
                                <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-800">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  Adiado
                                </span>
                              ) : (
                                <span className="text-[9px] text-slate-400 font-mono">
                                  [ &nbsp; ] ___:___
                                </span>
                              )}

                              {checagem?.responsavel_nome && (
                                <span className="text-[8.5px] text-slate-600 truncate max-w-[110px]">
                                  {checagem.responsavel_nome.split(" ")[0]}
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {prescricoesAtivasPaciente.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                      Nenhuma prescrição ativa encontrada para este paciente.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ESPAÇO PARA ANOTAÇÕES MANUAIS DA ENFERMAGEM */}
        <div className="rounded-lg border border-slate-300 p-3 space-y-2">
          <p className="text-[9.5px] font-black uppercase tracking-wider text-slate-700">
            Anotações / Intercorrências de Enfermagem (Plantão {fmtDate(dataFolha)})
          </p>
          {obsManual.trim() ? (
            <p className="text-xs text-slate-900 whitespace-pre-wrap">{obsManual}</p>
          ) : (
            <div className="space-y-4 pt-1">
              <div className="border-b border-dotted border-slate-400" />
              <div className="border-b border-dotted border-slate-400" />
              <div className="border-b border-dotted border-slate-400" />
            </div>
          )}
        </div>

        {/* ASSINATURAS E COREN (DIURNO E NOTURNO) */}
        <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[10px]">
          <div className="border-t border-slate-900 pt-1.5">
            <p className="font-black uppercase text-slate-900">
              Técnico(a) / Enfermeiro(a) — Plantão Diurno
            </p>
            <p className="text-slate-600 font-mono">COREN: ______________________</p>
          </div>
          <div className="border-t border-slate-900 pt-1.5">
            <p className="font-black uppercase text-slate-900">
              Técnico(a) / Enfermeiro(a) — Plantão Noturno
            </p>
            <p className="text-slate-600 font-mono">COREN: ______________________</p>
          </div>
        </div>

        {headerConfig.rodape && (
          <p className="text-center text-[9px] text-slate-500 pt-2 border-t border-slate-200">
            {headerConfig.rodape}
          </p>
        )}
      </div>
    </div>
  );
}

