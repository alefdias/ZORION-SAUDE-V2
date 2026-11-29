import { useMemo } from "react";
import { Printer, X, FileText, FlaskConical } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";

function fmtDate(value) {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [ano, mes, dia] = iso.split("-");
  if (!ano || !mes || !dia) return String(value);
  return `${dia}/${mes}/${ano}`;
}

/**
 * Modal A4 oficial para impressão de Documentos Clínicos (Atestado, Relatório, Laudo, Declaração)
 * e Pedidos de Exames, utilizando o cabeçalho oficial do Estado de SP / CAIS Clemente Ferreira.
 * Funciona nativamente no Tauri sem pop-ups via window.print().
 */
export function DocumentoPrintModal({
  open,
  onOpenChange,
  mode = "documento", // "documento" | "exames"
  documento = null,
  exames = [],
  patient = null,
  doctor = {},
}) {
  const headerConfig = useMemo(() => (open ? getReceitaHeaderConfig() : getReceitaHeaderConfig()), [open]);
  const logoSrc = getReceitaLogoSrc(headerConfig);

  if (!open) return null;

  const isExames = mode === "exames";
  const listaExames = Array.isArray(exames) ? exames.filter(Boolean) : [];
  const tituloDocumento = isExames
    ? "Solicitação de Exames"
    : documento?.categoria || documento?.titulo || "Documento Médico";

  const medicoNome =
    doctor?.nome ||
    documento?.profissional_nome ||
    listaExames[0]?.profissional_nome ||
    "Médico Responsável";
  const medicoCrm =
    doctor?.crm ||
    documento?.profissional_crm ||
    listaExames[0]?.profissional_crm ||
    "________________";
  const medicoEsp = doctor?.especialidade || "";
  const medicoRqe = doctor?.rqe || "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[96vw] max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-100 rounded-2xl print:max-w-none print:max-h-none print:overflow-visible print:bg-white print:border-0 print:shadow-none">
        <style>{`
          @media print {
            @page {
              size: A4 portrait;
              margin: 12mm 14mm;
            }
            body * {
              visibility: hidden !important;
            }
            #documento-medico-print-area,
            #documento-medico-print-area * {
              visibility: visible !important;
            }
            #documento-medico-print-area {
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

        <DialogHeader className="no-print px-5 py-3.5 bg-white border-b border-slate-200 flex flex-row items-center justify-between gap-3 shrink-0">
          <div>
            <DialogTitle className="flex items-center gap-2 text-base font-black text-slate-900">
              {isExames ? (
                <FlaskConical className="w-5 h-5 text-blue-600" />
              ) : (
                <FileText className="w-5 h-5 text-blue-600" />
              )}
              Imprimir {tituloDocumento} (A4)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Prévia oficial pronta para impressão, assinatura e carimbo.
            </DialogDescription>
          </div>
          <div className="flex items-center gap-2 pr-6">
            <Button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
            >
              <Printer className="w-4 h-4" />
              Imprimir (A4)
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

        <div className="flex-1 overflow-y-auto zorion-scrollbar p-4 sm:p-6">
          <div
            id="documento-medico-print-area"
            className="bg-white mx-auto max-w-[794px] p-7 sm:p-10 rounded-2xl border border-slate-200 shadow-sm text-slate-900 space-y-6"
          >
            {/* CABEÇALHO OFICIAL */}
            <div className="flex items-center justify-between gap-4 pb-3.5 border-b-2 border-slate-900">
              <div className="flex items-center gap-4">
                <img
                  src={logoSrc}
                  alt="Brasão Oficial"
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
                  {tituloDocumento}
                </span>
                <p className="text-xs font-mono font-bold text-slate-900 mt-1.5">
                  {fmtDate(documento?.data_hora || new Date().toISOString())}
                </p>
              </div>
            </div>

            {/* IDENTIFICAÇÃO DO PACIENTE */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-900/25 bg-slate-50 p-3.5 text-xs">
              <div className="col-span-2">
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Paciente
                </span>
                <strong className="text-sm font-black text-slate-950 uppercase">
                  {patient?.nome || "—"}
                </strong>
              </div>
              <div>
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Prontuário
                </span>
                <strong className="font-mono text-sm font-bold text-slate-950">
                  {patient?.prontuario || "—"}
                </strong>
              </div>
              <div>
                <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                  Ala / Leito
                </span>
                <strong className="text-sm font-bold text-slate-950">
                  {patient?.alaNome || "—"} / {patient?.leito || "—"}
                </strong>
              </div>
            </div>

            {/* CONTEÚDO: DOCUMENTO OU EXAMES */}
            {isExames ? (
              <div className="space-y-3">
                <h2 className="text-center text-sm font-black uppercase tracking-wider text-slate-950 py-1">
                  Solicitação de Exames Complementares
                </h2>

                <div className="divide-y divide-slate-200 border border-slate-300 rounded-lg overflow-hidden">
                  {listaExames.map((ex, idx) => (
                    <div key={ex.id || idx} className="p-3.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-black text-slate-950 text-sm">
                          {idx + 1}. {ex.nome_exame || "Exame"}
                        </p>
                        <span className="px-2 py-0.5 rounded border border-slate-300 bg-slate-50 text-[10px] font-bold uppercase text-slate-700">
                          {ex.tipo || "Laboratorial"}
                        </span>
                      </div>
                      {ex.laudo_medico && (
                        <p className="text-slate-700">
                          <strong>Indicação / Observação clínica:</strong> {ex.laudo_medico}
                        </p>
                      )}
                      {ex.resultado && (
                        <p className="text-slate-700">
                          <strong>Resultado:</strong> {ex.resultado}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <h2 className="text-center text-base font-black uppercase tracking-wider text-slate-950 py-2">
                  {documento?.titulo || documento?.categoria || "Documento Clínico"}
                </h2>

                <div className="min-h-[220px] rounded-xl border border-slate-200 p-5 text-sm leading-relaxed text-slate-900 whitespace-pre-wrap">
                  {documento?.conteudo || ""}
                </div>
              </div>
            )}

            {/* DATA POR EXTENSO + ASSINATURA E CARIMBO */}
            <div className="pt-10 mt-8 flex flex-col items-center justify-center text-center space-y-8">
              <p className="text-xs text-slate-700">
                Lins/SP,{" "}
                {new Date().toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })}
                .
              </p>

              <div className="w-80 border-t-2 border-slate-900 pt-2">
                <p className="text-xs font-black text-slate-950 uppercase">
                  {medicoNome}
                </p>
                <p className="text-[11px] font-mono font-bold text-slate-700">
                  CRM {medicoCrm}
                  {medicoRqe ? ` · RQE ${medicoRqe}` : ""}
                </p>
                {medicoEsp && (
                  <p className="text-[10.5px] font-semibold text-slate-600">
                    {medicoEsp}
                  </p>
                )}
                <p className="text-[9.5px] uppercase tracking-wider text-slate-500 mt-1">
                  Assinatura e Carimbo do Médico
                </p>
              </div>
            </div>

            {headerConfig.rodape && (
              <p className="text-center text-[9.5px] text-slate-500 pt-3 border-t border-slate-200">
                {headerConfig.rodape}
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

