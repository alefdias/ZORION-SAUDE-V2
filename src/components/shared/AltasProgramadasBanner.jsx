import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/db";
import {
  diasAteAlta,
  fmtDataBR,
  formatarContagemAlta,
  getTipoAltaMeta,
} from "@/utils/altaUtils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CalendarClock, Gavel } from "lucide-react";

/**
 * Painel de aviso de Altas Programadas (contagem regressiva), Judiciais,
 * A Pedido e Altas Liberadas pelo Médico — exibido na Enfermagem e no Serviço Social.
 */
export default function AltasProgramadasBanner({ setor = "Enfermagem" }) {
  const { data: altasRaw = [] } = useQuery({
    queryKey: ["nir_altas"],
    queryFn: () =>
      db.entities.NIRAlta ? db.entities.NIRAlta.list("-created_at") : [],
    refetchInterval: 30000,
  });

  const altasAtivas = useMemo(() => {
    return (altasRaw || [])
      .filter(
        (a) =>
          !a?.deleted_at &&
          !["Liberado Portaria", "Concluída", "Cancelada"].includes(
            String(a?.status || "")
          )
      )
      .sort((a, b) => {
        const judA = String(a.tipo || "").toLowerCase().includes("judicial") ? 0 : 1;
        const judB = String(b.tipo || "").toLowerCase().includes("judicial") ? 0 : 1;
        if (judA !== judB) return judA - judB;
        const dA = diasAteAlta(a.data_prevista) ?? 999;
        const dB = diasAteAlta(b.data_prevista) ?? 999;
        return dA - dB;
      });
  }, [altasRaw]);

  if (altasAtivas.length === 0) return null;

  return (
    <Card className="p-4 border-blue-200 bg-blue-50">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-blue-700" />
          <div>
            <h3 className="text-sm font-bold text-blue-900">
              Altas Programadas &amp; Liberações Médicas ({altasAtivas.length})
            </h3>
            <p className="text-xs text-blue-700">
              {setor === "Enfermagem"
                ? "Prepare orientações de saída, sinais vitais finais e encerramento de cuidados antes da data prevista."
                : "Organize contato com família, transporte/ambulância e encaminhamentos externos antes da data prevista."}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {altasAtivas.slice(0, 9).map((alta) => {
          const tipoMeta = getTipoAltaMeta(alta.tipo);
          const contagem = formatarContagemAlta(alta.data_prevista, alta.status);
          const ehJudicial = String(alta.tipo || "")
            .toLowerCase()
            .includes("judicial");

          return (
            <div
              key={alta.id}
              className={`p-3 rounded-lg border bg-white ${
                ehJudicial ? "border-red-300" : "border-blue-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-sm text-slate-900 truncate">
                    {alta.paciente_nome || "Paciente"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {alta.ala_nome || "Ala não informada"}
                    {alta.leito ? ` · Leito ${alta.leito}` : ""} · Prev.{" "}
                    <strong>{fmtDataBR(alta.data_prevista)}</strong>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className={`text-[10px] shrink-0 font-bold ${contagem.badgeClass}`}
                >
                  {contagem.texto}
                </Badge>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Badge
                  variant="outline"
                  className={`text-[10px] ${tipoMeta.badgeClass}`}
                >
                  {ehJudicial && <Gavel className="w-3 h-3 mr-1" />}
                  {alta.tipo || tipoMeta.label}
                </Badge>
                {alta.numero_processo && (
                  <span className="text-[10px] font-semibold text-red-700">
                    Proc.: {alta.numero_processo}
                  </span>
                )}
              </div>

              {alta.orientacoes_saida && (
                <p className="mt-1.5 text-[11px] text-slate-600 line-clamp-2">
                  {alta.orientacoes_saida}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

