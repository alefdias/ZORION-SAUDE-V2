import { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer, Tag } from "lucide-react";
import { getReceitaHeaderConfig } from "@/utils/receitaConfig";
import { cn } from "@/lib/utils";

const STORAGE_FMT_KEY = "zorion_etiqueta_visita_fmt_v1";

function fmtEntradaCurta(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${dd}/${mm} ${hh}:${min}`;
  } catch {
    return "—";
  }
}

// Gera barras determinísticas visuais a partir do prontuário/documento
function buildBarcodePattern(seed = "0000") {
  const str = String(seed || "0000");
  const bars = [];
  for (let i = 0; i < 36; i++) {
    const code = str.charCodeAt(i % str.length) + i * 7;
    bars.push((code % 3) + 1);
  }
  return bars;
}

export default function EtiquetaVisitanteModal({ visita, onClose }) {
  const headerCfg = useMemo(() => getReceitaHeaderConfig(), []);
  const [formato, setFormato] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_FMT_KEY) || "termica";
    } catch {
      return "termica";
    }
  });
  const [tipoEtiqueta, setTipoEtiqueta] = useState("VISITANTE");

  const changeFormato = (next) => {
    setFormato(next);
    try {
      localStorage.setItem(STORAGE_FMT_KEY, next);
    } catch {
      // ignore
    }
  };

  const bars = useMemo(
    () =>
      buildBarcodePattern(
        `${visita?.prontuario || ""}${visita?.documentoNumero || ""}${visita?.id || ""}`
      ),
    [visita]
  );

  if (!visita) return null;

  const isTermica = formato === "termica";
  const hospitalNome =
    headerCfg.hospital || "CAIS CLEMENTE FERREIRA DE LINS";

  return (
    <>
      <Dialog open={Boolean(visita)} onOpenChange={(open) => !open && onClose?.()}>
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-slate-900">
              <Tag className="w-5 h-5 text-blue-600" />
              Etiqueta Adesiva de Identificação ({tipoEtiqueta})
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Pronta para colar na blusa do visitante/acompanhante (impressora térmica adesiva ou folha A4).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            {/* Seletores rápidos */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => changeFormato("termica")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer",
                    isTermica
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  Térmica 90×55 mm (P&amp;B)
                </button>
                <button
                  type="button"
                  onClick={() => changeFormato("a4")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer",
                    !isTermica
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  Folha A4 (Colorido)
                </button>
              </div>

              <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                {["VISITANTE", "ACOMPANHANTE"].map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setTipoEtiqueta(tp)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                      tipoEtiqueta === tp
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-900"
                    )}
                  >
                    {tp}
                  </button>
                ))}
              </div>
            </div>

            {/* Prévia visual da Etiqueta */}
            <div className="rounded-2xl bg-slate-100 p-4 flex items-center justify-center border border-slate-200">
              <div
                className={cn(
                  "w-full max-w-[420px] bg-white rounded-2xl p-3 space-y-2.5 shadow-sm",
                  isTermica
                    ? "border-2 border-slate-900"
                    : "border-2 border-dashed border-blue-600"
                )}
              >
                {/* Faixa Topo */}
                <div
                  className={cn(
                    "rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-white",
                    isTermica ? "bg-slate-900" : "bg-blue-700"
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-lg font-black tracking-wide leading-none">
                      {tipoEtiqueta}
                    </p>
                    <p className="text-[9.5px] font-bold text-white/85 truncate mt-0.5 uppercase">
                      {hospitalNome}
                    </p>
                  </div>
                  <div className="bg-white text-slate-900 rounded-lg px-2 py-1 text-right shrink-0">
                    <p className="text-[8px] font-bold uppercase text-slate-500 leading-none">
                      ENTRADA
                    </p>
                    <p className="text-[11px] font-mono font-black leading-tight mt-0.5">
                      {fmtEntradaCurta(visita.dataHoraEntrada)}
                    </p>
                  </div>
                </div>

                {/* Visitante */}
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Visitante / Acompanhante
                  </p>
                  <p className="text-base font-black text-slate-900 leading-tight uppercase truncate">
                    {visita.visitanteNome || "—"}
                  </p>
                  <p className="text-[11px] text-slate-600 font-medium">
                    {visita.parentesco ? `Parentesco: ${visita.parentesco} · ` : ""}
                    {visita.tipoDocumento || "RG"}: {visita.documentoNumero || "—"}
                  </p>
                </div>

                <div className="border-t border-slate-200 pt-2">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Paciente Visitado
                  </p>
                  <p className="text-sm font-extrabold text-slate-900 leading-tight uppercase truncate">
                    {visita.pacienteNome || "—"}
                    {visita.prontuario ? ` (Pront. ${visita.prontuario})` : ""}
                  </p>
                </div>

                {/* Destaque Ala / Leito */}
                <div
                  className={cn(
                    "rounded-xl px-3 py-1.5 border-2 font-black text-xs uppercase text-slate-900 truncate",
                    isTermica
                      ? "bg-slate-100 border-slate-900"
                      : "bg-blue-50 border-blue-600 text-blue-950"
                  )}
                >
                  ALA: {visita.alaNome || "—"}
                  {visita.leito ? ` · LEITO ${visita.leito}` : ""}
                </div>

                {/* Rodapé + Código de Barras */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-end h-6 gap-[1.5px]">
                    {bars.map((w, idx) => (
                      <span
                        key={idx}
                        style={{
                          width: `${w}px`,
                          height: "100%",
                          backgroundColor: idx % 2 === 0 ? "#0f172a" : "transparent",
                          display: "inline-block",
                        }}
                      />
                    ))}
                  </div>
                  <div className="text-right leading-tight">
                    <p className="text-[9px] font-black uppercase text-slate-900">
                      VÁLIDO SOMENTE HOJE
                    </p>
                    <p className="text-[8.5px] text-slate-500">
                      ZORION SAÚDE · Recepção
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Fechar
            </Button>
            <Button
              type="button"
              onClick={() => window.print()}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold gap-1.5"
            >
              <Printer className="w-4 h-4" />
              Imprimir Etiqueta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Estilos de impressão nativa (Térmica 90x55mm ou A4) */}
      <style>{`
        @media print {
          @page {
            size: ${isTermica ? "90mm 55mm" : "A4 portrait"};
            margin: ${isTermica ? "2mm" : "10mm"};
          }
          body * {
            visibility: hidden !important;
          }
          #printable-etiqueta-visitante, #printable-etiqueta-visitante * {
            visibility: visible !important;
          }
          #printable-etiqueta-visitante {
            position: fixed !important;
            left: ${isTermica ? "0" : "10mm"} !important;
            top: ${isTermica ? "0" : "10mm"} !important;
            width: ${isTermica ? "86mm" : "92mm"} !important;
            background: #ffffff !important;
            color: #0f172a !important;
            box-sizing: border-box !important;
          }
        }
      `}</style>

      {/* Elemento dedicado de impressão */}
      <div style={{ position: "fixed", left: "-9999px", top: 0 }}>
        <div
          id="printable-etiqueta-visitante"
          className={cn(
            "bg-white rounded-xl p-2.5 space-y-1.5 text-slate-900",
            isTermica
              ? "border-2 border-slate-900"
              : "border-2 border-dashed border-blue-700"
          )}
          style={{ width: isTermica ? "86mm" : "92mm", boxSizing: "border-box" }}
        >
          <div
            className={cn(
              "rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-white",
              isTermica ? "bg-slate-900" : "bg-blue-700"
            )}
          >
            <div className="min-w-0">
              <p className="text-[14px] font-black tracking-wide leading-none">
                {tipoEtiqueta}
              </p>
              <p className="text-[7.5px] font-bold uppercase opacity-90 truncate mt-0.5">
                {hospitalNome}
              </p>
            </div>
            <div className="bg-white text-slate-900 rounded px-1.5 py-0.5 text-right shrink-0">
              <p className="text-[6.5px] font-bold uppercase text-slate-500 leading-none">
                ENTRADA
              </p>
              <p className="text-[9px] font-mono font-black leading-tight">
                {fmtEntradaCurta(visita.dataHoraEntrada)}
              </p>
            </div>
          </div>

          <div>
            <p className="text-[7.5px] font-bold uppercase text-slate-500 leading-none">
              Visitante / Acompanhante
            </p>
            <p className="text-[12.5px] font-black uppercase leading-tight truncate mt-0.5">
              {visita.visitanteNome || "—"}
            </p>
            <p className="text-[8.5px] text-slate-700">
              {visita.parentesco ? `${visita.parentesco} · ` : ""}
              {visita.tipoDocumento || "RG"}: {visita.documentoNumero || "—"}
            </p>
          </div>

          <div className="border-t border-slate-300 pt-1">
            <p className="text-[7.5px] font-bold uppercase text-slate-500 leading-none">
              Paciente Visitado
            </p>
            <p className="text-[10.5px] font-extrabold uppercase leading-tight truncate mt-0.5">
              {visita.pacienteNome || "—"}
              {visita.prontuario ? ` (Pront. ${visita.prontuario})` : ""}
            </p>
          </div>

          <div
            className={cn(
              "rounded-md px-2 py-1 border font-black text-[9.5px] uppercase truncate",
              isTermica
                ? "bg-slate-100 border-slate-900"
                : "bg-blue-50 border-blue-700 text-blue-950"
            )}
          >
            ALA: {visita.alaNome || "—"}
            {visita.leito ? ` · LEITO ${visita.leito}` : ""}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-end h-4 gap-[1px]">
              {bars.map((w, idx) => (
                <span
                  key={idx}
                  style={{
                    width: `${w}px`,
                    height: "100%",
                    backgroundColor: idx % 2 === 0 ? "#0f172a" : "transparent",
                    display: "inline-block",
                  }}
                />
              ))}
            </div>
            <div className="text-right leading-tight">
              <p className="text-[7.5px] font-black uppercase">
                VÁLIDO SOMENTE HOJE
              </p>
              <p className="text-[7px] text-slate-500">ZORION SAÚDE · Recepção</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

