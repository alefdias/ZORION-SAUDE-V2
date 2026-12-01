import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { db } from "@/api/db";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import Entradas from "./Entradas";
import { PedidosSateliteManager } from "@/components/PedidosSateliteManager";
import TransferenciaEstoque from "@/components/movimentacoes/TransferenciaEstoque";

export default function Movimentacoes() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState(
    tabFromUrl && ["entradas", "pedidos_satelite", "transferencia"].includes(tabFromUrl)
      ? tabFromUrl
      : "entradas"
  );

  useEffect(() => {
    if (tabFromUrl && ["entradas", "pedidos_satelite", "transferencia"].includes(tabFromUrl)) {
      setActiveTab(tabFromUrl);
    }
  }, [tabFromUrl]);

  // Contagem de pedidos satélite pendentes de separação pela Central
  const { data: pedidos = [] } = useQuery({
    queryKey: ['pedidos_satelite'],
    queryFn: async () => {
      const all = await db.entities.PedidoSatelite.list('-created_at');
      return all || [];
    },
    refetchInterval: 4000
  });

  const pendingPedidosCount = pedidos.filter(p => p.status === "Pendente" || p.status === "Em Separação").length;

  const handleTabChange = (val) => {
    setActiveTab(val);
    setSearchParams({ tab: val });
  };

  return (
    <div className="space-y-5 min-h-full">
      {/* Header v2 */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-[11px] font-bold mb-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            Farmácia Central · Operações
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
            {activeTab === "pedidos_satelite"
              ? "Pedidos da Farmácia Satélite"
              : activeTab === "transferencia"
              ? "Transferência entre Estoques"
              : "Entradas de Medicamentos"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {activeTab === "pedidos_satelite"
              ? "Separação e atendimento de solicitações da Farmácia Satélite"
              : activeTab === "transferencia"
              ? "Transferência direta entre Estoque Central e Farmácia Satélite"
              : "Gerencie entradas de notas fiscais e lotes no Estoque Central"}
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsContent value="entradas" className="mt-0">
          <Entradas isTab={true} />
        </TabsContent>

        <TabsContent value="pedidos_satelite" className="mt-0">
          <PedidosSateliteManager mode="central" />
        </TabsContent>

        <TabsContent value="transferencia" className="mt-0">
          <TransferenciaEstoque />
        </TabsContent>
      </Tabs>
    </div>
  );
}
