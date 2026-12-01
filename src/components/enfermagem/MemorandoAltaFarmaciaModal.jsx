import { useEffect, useState } from "react";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileText, Printer } from "lucide-react";

function fmtDataBR(iso) {
  if (!iso) return new Date().toLocaleDateString("pt-BR");
  const d = String(iso).slice(0, 10).split("-");
  if (d.length !== 3) return String(iso);
  return `${d[2]}/${d[1]}/${d[0]}`;
}

export default function MemorandoAltaFarmaciaModal({
  open,
  onClose,
  alta,
  paciente,
  prescricoes = [],
  enfermeiro = {},
}) {
  const [numeroMemo, setNumeroMemo] = useState("");
  const [assunto, setAssunto] = useState("Solicitação de Medicação de Alta Hospitalar");
  const [corpo, setCorpo] = useState("");
  const [observacaoExtra, setObservacaoExtra] = useState("");

  useEffect(() => {
    if (!open || !alta) return;
    const ano = new Date().getFullYear();
    let seq = 1;
    try {
      const saved = JSON.parse(
        localStorage.getItem("zorion_enfermagem_memorandos_v1") || "[]"
      );
      if (Array.isArray(saved)) {
        saved.forEach((m) => {
          const match = String(m?.numero || "").match(/(\d+)\s*\/\s*(\d{4})/);
          if (match && Number(match[2]) === ano) {
            const n = parseInt(match[1], 10);
            if (!Number.isNaN(n) && n >= seq) seq = n + 1;
          }
        });
      }
    } catch {
      // ignore
    }
    setNumeroMemo(`MEMO Nº ${String(seq).padStart(3, "0")}/${ano}-ENF`);

    const nomePac = paciente?.nome || alta.paciente_nome || "Paciente";
    const pront = paciente?.prontuario || alta.prontuario || "S/N";
    const ala = paciente?.alaNome || "—";
    const leito = paciente?.leito || "—";
    const medico = alta.profissional || "Médico assistente";

    setCorpo(
      `Comunicamos à Farmácia que o(a) paciente ${nomePac} (Prontuário nº ${pront}, Ala ${ala}, Leito ${leito}) recebeu ALTA MÉDICA (${alta.tipo || "Hospitalar"}) autorizada por ${medico} em ${fmtDataBR(alta.data_prevista)}.\n\nSolicitamos a conferência, separação e dispensação das medicações de alta prescritas para entrega ao paciente/responsável, bem como a baixa/devolução de eventuais doses remanescentes na unidade.`
    );
    setObservacaoExtra(alta.observacoes || "");
  }, [open, alta, paciente]);

  if (!alta) return null;

  const cfg = getReceitaHeaderConfig();
  const logo = getReceitaLogoSrc(cfg);
  const nomePac = paciente?.nome || alta.paciente_nome || "Paciente";
  const pront = paciente?.prontuario || alta.prontuario || "S/N";
  const ala = paciente?.alaNome || "—";
  const leito = paciente?.leito || "—";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-2xl">
        <style>{`
          @media print {
            body * { visibility: hidden !important; }
            #memorando-alta-farmacia-print, #memorando-alta-farmacia-print * { visibility: visible !important; }
            #memorando-alta-farmacia-print {
              position: fixed !important; inset: 0 !important; width: 100% !important;
              margin: 0 !important; padding: 24px !important; background: #fff !important;
              box-shadow: none !important; border: none !important;
              -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
            }
          }
        `}</style>

        <DialogHeader className="flex flex-row items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5 shrink-0">
          <div>
            <DialogTitle className="flex items-center gap-2 text-base font-black text-slate-900">
              <FileText className="h-5 w-5 text-blue-600" />
              Memorando de Alta para Farmácia (A4)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Revise o texto se desejar e clique em Imprimir para levar à Farmácia.
            </DialogDescription>
          </div>
          <div className="flex items-center gap-2 pr-6">
            <Button
              type="button"
              onClick={() => window.print()}
              className="h-9 gap-1.5 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
            >
              <Printer className="h-4 w-4" /> Imprimir Memorando (A4)
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-9 rounded-xl text-xs font-bold"
            >
              Fechar
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-5 bg-slate-50 space-y-5">
          {/* Campos editáveis (não aparecem na impressão) */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 print:hidden">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Nº do Memorando</Label>
                <Input
                  value={numeroMemo}
                  onChange={(e) => setNumeroMemo(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Assunto</Label>
                <Input
                  value={assunto}
                  onChange={(e) => setAssunto(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Texto do Memorando</Label>
              <Textarea
                rows={4}
                value={corpo}
                onChange={(e) => setCorpo(e.target.value)}
                className="text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">
                Orientações Médicas / Observações Adicionais
              </Label>
              <Textarea
                rows={2}
                value={observacaoExtra}
                onChange={(e) => setObservacaoExtra(e.target.value)}
                placeholder="Ex: Entregar medicação para 7 dias, devolver sobras do escaninho..."
                className="text-xs"
              />
            </div>
          </div>

          {/* Prévia A4 para impressão */}
          <div
            id="memorando-alta-farmacia-print"
            className="mx-auto max-w-[794px] space-y-5 rounded-2xl border border-slate-200 bg-white p-8 text-slate-900 shadow-sm"
          >
            {/* Cabeçalho oficial Governo SP / CAIS */}
            <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3.5">
              <div className="flex items-center gap-3.5">
                <img
                  src={logo}
                  alt="Brasão Oficial"
                  className="h-14 w-auto max-w-[130px] shrink-0 object-contain"
                />
                <div className="space-y-0.5">
                  <p className="text-[11px] font-black uppercase text-slate-900">
                    {cfg.governo}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    {cfg.secretaria}
                  </p>
                  <p className="text-sm font-black uppercase text-slate-950">
                    {cfg.unidade}
                  </p>
                  <p className="text-[9.5px] text-slate-600">
                    CNES: {cfg.cnes} · {cfg.endereco}
                  </p>
                </div>
              </div>
              <div className="border-l border-slate-300 pl-3 text-right shrink-0">
                <span className="inline-block rounded border-2 border-slate-900 px-2 py-0.5 text-[10px] font-black uppercase">
                  MEMORANDO DE ALTA
                </span>
                <p className="mt-1 font-mono text-[11px] font-bold">
                  {numeroMemo}
                </p>
                <p className="text-[10.5px] font-mono text-slate-600">
                  {new Date().toLocaleDateString("pt-BR")}
                </p>
              </div>
            </div>

            {/* Metadados De / Para / Assunto */}
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs">
              <div>
                <span className="font-bold uppercase text-slate-500 text-[10px]">
                  DE:
                </span>{" "}
                <strong>Enfermagem — Ala {ala}</strong>
              </div>
              <div>
                <span className="font-bold uppercase text-slate-500 text-[10px]">
                  PARA:
                </span>{" "}
                <strong>Farmácia Hospitalar / Satélite</strong>
              </div>
              <div className="col-span-2">
                <span className="font-bold uppercase text-slate-500 text-[10px]">
                  ASSUNTO:
                </span>{" "}
                <strong>{assunto}</strong>
              </div>
            </div>

            {/* Identificação do Paciente */}
            <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-300 p-3 text-xs">
              <div className="col-span-2">
                <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                  Paciente
                </span>
                <strong className="text-sm font-black">{nomePac}</strong>
              </div>
              <div>
                <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                  Prontuário
                </span>
                <strong className="font-mono text-sm font-black">{pront}</strong>
              </div>
              <div>
                <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                  Ala / Leito
                </span>
                <strong>
                  {ala} · Leito {leito}
                </strong>
              </div>
              <div>
                <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                  Alta autorizada por
                </span>
                <strong>{alta.profissional || "Médico assistente"}</strong>
              </div>
              <div>
                <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                  Data / Tipo de Alta
                </span>
                <strong>
                  {fmtDataBR(alta.data_prevista)} · {alta.tipo || "Hospitalar"}
                </strong>
              </div>
            </div>

            {/* Corpo do Memorando */}
            <div className="space-y-2 text-xs leading-relaxed whitespace-pre-line">
              <p>{corpo}</p>
              {observacaoExtra && (
                <div className="rounded-lg border border-slate-300 bg-slate-50 p-3 mt-2">
                  <span className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                    Orientações Médicas / Observações:
                  </span>
                  <p>{observacaoExtra}</p>
                </div>
              )}
            </div>

            {/* Lista de Medicações Ativas */}
            <div className="rounded-lg border border-slate-300 p-3 space-y-2">
              <h3 className="text-[11px] font-black uppercase border-b border-slate-200 pb-1">
                Medicações em uso / prescrição do paciente ({prescricoes.length})
              </h3>
              {prescricoes.length === 0 ? (
                <p className="text-xs italic text-slate-500">
                  Nenhuma prescrição ativa listada no momento. Conferir receita física anexa.
                </p>
              ) : (
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-left">
                      <th className="py-1">Medicamento</th>
                      <th>Esquema / Horários</th>
                      <th>Via</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prescricoes.map((pr) => (
                      <tr key={pr.id} className="border-b border-slate-100">
                        <td className="py-1 font-semibold">
                          {pr.medicamentoNome}
                        </td>
                        <td className="font-mono">
                          {pr.esquemaPosologico || pr.horarios || "—"}
                        </td>
                        <td>{pr.viaAdministracao || "VO"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Assinaturas */}
            <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs">
              <div className="border-t-2 border-slate-900 pt-2">
                <p className="font-black uppercase">
                  {enfermeiro?.nome || "Enfermagem"}
                </p>
                <p className="text-[10.5px] text-slate-600">
                  {enfermeiro?.coren ? `COREN ${enfermeiro.coren}` : "Enfermagem"} · Solicitante
                </p>
              </div>
              <div className="border-t-2 border-slate-900 pt-2">
                <p className="font-black uppercase">Farmácia Hospitalar</p>
                <p className="text-[10.5px] text-slate-600">
                  Recebido por / Carimbo e Data
                </p>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

