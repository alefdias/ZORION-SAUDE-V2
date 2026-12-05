import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { isPsicotropico } from "@/utils/mavUtils";
import { formatarCodigoMedicamento } from "@/utils/medicamentoUtils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  ShoppingCart,
  TrendingDown,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";

function parseDateSafe(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function PrevisaoRupturaCard({
  mode = "central", // "satelite" | "central"
  itensEstoque = [],
  saidasProp = null,
}) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [gerandoPedido, setGerandoPedido] = useState(false);

  const { data: saidasQuery = [] } = useQuery({
    queryKey: ["saidas"],
    queryFn: () => (db.entities.Saida ? db.entities.Saida.list() : []),
    enabled: saidasProp === null,
    staleTime: 60000,
  });

  const saidas = saidasProp ?? saidasQuery;

  const analise = useMemo(() => {
    const agora = Date.now();
    const janela30d = 30 * 24 * 60 * 60 * 1000;
    const consumoPorMed = new Map();

    (saidas || []).forEach((s) => {
      if (s.deleted_at) return;
      const dt = parseDateSafe(s.data_saida || s.data || s.created_at);
      if (!dt || agora - dt.getTime() > janela30d || dt.getTime() > agora + 86400000) {
        return;
      }
      const medId = String(s.medicamento_id || s.medicamentoId || "");
      if (!medId) return;
      const qtd = Number(s.quantidade) || 0;
      if (qtd <= 0) return;
      consumoPorMed.set(medId, (consumoPorMed.get(medId) || 0) + qtd);
    });

    const lista = [];
    (itensEstoque || []).forEach((med) => {
      const medId = String(med.id || "");
      const consumo30d = consumoPorMed.get(medId) || 0;
      if (consumo30d <= 0) return;

      const cmd = consumo30d / 30;
      const saldo =
        mode === "satelite"
          ? Number(med.saldoSat ?? med.estoque_satelite ?? 0)
          : Number(med.estoque_atual ?? 0);

      const diasCobertura = cmd > 0 ? Math.floor(saldo / cmd) : 999;
      if (diasCobertura > 15) return;

      const sugestao15d = Math.max(1, Math.ceil(cmd * 15 - saldo));
      const nivel = diasCobertura <= 7 ? "critico" : "atencao";

      lista.push({
        id: med.id,
        codigo: med.codigo || "",
        nome: med.nome || "Medicamento",
        concentracao: med.concentracao || "",
        apresentacao: med.apresentacao || "",
        saldo,
        saldoCentral: Number(med.estoque_atual ?? 0),
        consumo30d,
        cmd,
        diasCobertura,
        sugestao15d,
        nivel,
        raw: med,
      });
    });

    lista.sort((a, b) => a.diasCobertura - b.diasCobertura || b.cmd - a.cmd);

    const criticos = lista.filter((i) => i.nivel === "critico");
    const atencao = lista.filter((i) => i.nivel === "atencao");

    return { lista, criticos, atencao };
  }, [itensEstoque, saidas, mode]);

  const handleGerarPedidoAutomatico = async () => {
    const alvo = analise.criticos.length > 0 ? analise.criticos : analise.atencao;
    if (alvo.length === 0) {
      toast.info("Nenhum item em risco de ruptura para gerar pedido.");
      return;
    }

    setGerandoPedido(true);
    try {
      const pedidoId = crypto.randomUUID();
      const timestampCode = Date.now().toString().slice(-6);
      const itens = alvo.map((item) => {
        const psico = isPsicotropico(item.raw);
        return {
          medicamento_id: item.id,
          medicamento_nome: item.nome,
          codigo: item.codigo,
          concentracao: item.concentracao,
          apresentacao: item.apresentacao,
          qtd_prescrita: item.sugestao15d,
          margem_percentual: 0,
          qtd_margem_extra: 0,
          descontou_estoque: 1,
          estoque_satelite_momento: item.saldo,
          qtd_solicitada: item.sugestao15d,
          qtd_atendida: item.sugestao15d,
          separado: false,
          conferido: false,
          is_psicotropico: psico ? 1 : 0,
          portaria_344: item.raw?.portaria_344 || null,
        };
      });

      const novoPedido = {
        id: pedidoId,
        codigo: `AUTO-${timestampCode}`,
        ala_id: "reposicao_automatica",
        ala_nome: "Reposição Automática (Ruptura ≤ 7d)",
        dias_calculados: 15,
        margem_seguranca: 0,
        descontar_estoque: 1,
        solicitante: "Farmácia Satélite (Previsão de Ruptura)",
        data_solicitacao: new Date().toISOString(),
        status: "Pendente",
        prioridade: "Urgente",
        itens_json: JSON.stringify(itens),
        observacao: `[REPOSIÇÃO AUTOMÁTICA] Gerado a partir do CMD dos últimos 30 dias (${itens.length} item(ns) com cobertura ≤ 7 dias).`,
        created_at: new Date().toISOString(),
      };

      await db.entities.PedidoSatelite.create(novoPedido);
      if (db.logAction) {
        await db.logAction("Pedido Automático Ruptura", "PedidoSatelite", pedidoId, {
          codigo: novoPedido.codigo,
          itens: itens.length,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["pedidos_satelite"] });
      toast.success(
        `Pedido automático ${novoPedido.codigo} enviado à Farmácia Central (${itens.length} item(ns))!`
      );
    } catch (err) {
      console.error("Erro ao gerar pedido automático:", err);
      toast.error("Não foi possível gerar o pedido automático.");
    } finally {
      setGerandoPedido(false);
    }
  };

  const handleExportarComprasCSV = () => {
    if (analise.lista.length === 0) {
      toast.info("Nenhum item em risco de ruptura para exportar.");
      return;
    }
    const headers = [
      "Código",
      "Medicamento",
      "Concentração",
      "Apresentação",
      "Saldo Atual",
      "Consumo 30d",
      "CMD (un/dia)",
      "Dias de Cobertura",
      "Sugestão Reposição (15d)",
      "Prioridade",
    ];
    const rows = analise.lista.map((i) => [
      i.codigo,
      i.nome,
      i.concentracao,
      i.apresentacao,
      i.saldo,
      i.consumo30d,
      i.cmd.toFixed(2).replace(".", ","),
      i.diasCobertura,
      i.sugestao15d,
      i.nivel === "critico" ? "CRÍTICO (<=7d)" : "ATENÇÃO (<=15d)",
    ]);

    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((r) =>
          r.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(";")
        )
        .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `previsao_ruptura_${mode}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Lista de compras por previsão de ruptura exportada!");
  };

  const totalAlertas = analise.lista.length;

  return (
    <Card
      className={`rounded-2xl border p-4 shadow-2xs transition-colors no-print ${
        analise.criticos.length > 0
          ? "border-rose-200 bg-rose-50/40"
          : totalAlertas > 0
            ? "border-amber-200 bg-amber-50/40"
            : "border-emerald-200 bg-emerald-50/30"
      }`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              analise.criticos.length > 0
                ? "bg-rose-100 text-rose-700"
                : totalAlertas > 0
                  ? "bg-amber-100 text-amber-700"
                  : "bg-emerald-100 text-emerald-700"
            }`}
          >
            {totalAlertas > 0 ? (
              <TrendingDown className="h-5 w-5" />
            ) : (
              <CheckCircle2 className="h-5 w-5" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Previsão de Ruptura de Estoque (CMD 30 dias)
              </h3>
              {analise.criticos.length > 0 && (
                <Badge className="bg-rose-600 text-white text-[10px] font-bold">
                  {analise.criticos.length} crítico(s) ≤ 7 dias
                </Badge>
              )}
              {analise.atencao.length > 0 && (
                <Badge className="bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                  {analise.atencao.length} atenção (8–15 dias)
                </Badge>
              )}
              {totalAlertas === 0 && (
                <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                  Cobertura confortável (&gt; 15 dias)
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {totalAlertas > 0
                ? "Estimativa de dias restantes com base nas saídas registradas nos últimos 30 dias."
                : "Nenhum medicamento com consumo recente está com cobertura abaixo de 15 dias."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {totalAlertas > 0 && mode === "satelite" && (
            <Button
              size="sm"
              disabled={gerandoPedido}
              onClick={handleGerarPedidoAutomatico}
              className="gap-1.5 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              {gerandoPedido
                ? "Gerando..."
                : `Gerar Pedido Automático (${
                    analise.criticos.length > 0
                      ? analise.criticos.length
                      : analise.atencao.length
                  })`}
            </Button>
          )}
          {totalAlertas > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleExportarComprasCSV}
              className="gap-1.5 rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-emerald-600" />
              Lista de Compras (CSV)
            </Button>
          )}
          {totalAlertas > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setExpanded((v) => !v)}
              className="gap-1 rounded-xl border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              {expanded ? (
                <>
                  Ocultar <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Ver itens ({totalAlertas}) <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {expanded && totalAlertas > 0 && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-2">Medicamento</th>
                <th className="px-3 py-2 text-right">Saldo Atual</th>
                <th className="px-3 py-2 text-right">CMD (30d)</th>
                <th className="px-3 py-2 text-center">Cobertura</th>
                <th className="px-3 py-2 text-right">Sugestão (15d)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analise.lista.slice(0, 30).map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2">
                    <p className="font-semibold text-slate-800">{item.nome}</p>
                    <p className="text-[10px] text-slate-400">
                      {item.codigo ? `${formatarCodigoMedicamento(item.codigo)} · ` : ""}
                      {item.concentracao} {item.apresentacao}
                    </p>
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-slate-800">
                    {item.saldo} un
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-slate-600">
                    {item.cmd.toFixed(1)}/dia
                  </td>
                  <td className="px-3 py-2 text-center">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.nivel === "critico"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {item.nivel === "critico" ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      {item.diasCobertura === 0
                        ? "Ruptura imediata"
                        : `${item.diasCobertura} dia(s)`}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-blue-700">
                    +{item.sugestao15d} un
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {analise.lista.length > 30 && (
            <p className="border-t border-slate-100 px-3 py-2 text-center text-[11px] text-slate-500">
              Exibindo os 30 itens mais críticos de {analise.lista.length}. Exporte o CSV para a lista completa.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

