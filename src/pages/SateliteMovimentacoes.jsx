import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Saidas from "./Saidas";
import Devolucoes from "./Devolucoes";
import PassagemPlantao from "./PassagemPlantao";
import PedidosSateliteUrgencia from "@/components/PedidosSateliteUrgencia";
import { MapaMensalDispensacao } from "@/components/relatorios/MapaMensalDispensacao";
import { ResumoDiarioDispensacao } from "@/components/relatorios/ResumoDiarioDispensacao";

// ─── Página Principal (navegação exclusiva pelo menu lateral v2) ──────────────
export default function SateliteMovimentacoes() {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const tabParam = searchParams.get("tab");

  // Se vier tab="pedidos" legado ou não vier nada, padrão é "pedidos_urgencia" (Avulsos)
  const initialTab =
    tabParam === "pedidos" || !tabParam ? "pedidos_urgencia" : tabParam;
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam === "pedidos" ? "pedidos_urgencia" : tabParam);
    }
  }, [tabParam]);

  return (
    <div className="w-full h-full bg-slate-50/50 flex flex-col">
      <div className="flex-1 overflow-auto">
        {activeTab === "pedidos" || activeTab === "pedidos_urgencia" ? (
          <div className="p-6">
            <PedidosSateliteUrgencia />
          </div>
        ) : activeTab === "devolucoes" ? (
          <Devolucoes isTab={true} />
        ) : activeTab === "saidas" ? (
          <Saidas isTab={true} />
        ) : activeTab === "resumo_dia" ? (
          <div className="p-4">
            <ResumoDiarioDispensacao />
          </div>
        ) : activeTab === "mapa_mensal" ? (
          <div className="p-6">
            <MapaMensalDispensacao />
          </div>
        ) : (
          <PassagemPlantao isTab={true} />
        )}
      </div>
    </div>
  );
}
