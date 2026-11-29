import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { db } from "@/api/db";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { PackagePlus, ShoppingCart, ArrowLeftRight } from "lucide-react";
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
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-[11px] font-bold mb-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
            Farmácia Central · Operações
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">
            Movimentações do Estoque Central
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Gerencie entradas de notas fiscais, separação de pedidos da satélite e transferências
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="bg-slate-100/90 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700/70 h-auto flex-wrap">
            <TabsTrigger
              value="entradas"
              className="rounded-lg px-3 py-2 text-xs font-bold data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-2xs flex items-center gap-2"
            >
              <PackagePlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Entradas
            </TabsTrigger>

            <TabsTrigger
              value="pedidos_satelite"
              className="rounded-lg px-3 py-2 text-xs font-bold data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-2xs flex items-center gap-2 text-indigo-700 dark:text-indigo-400"
            >
              <ShoppingCart className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Pedidos Satélite
              {pendingPedidosCount > 0 && (
                <Badge className="ml-0.5 bg-rose-600 text-white px-1.5 py-0 text-[10px] animate-pulse">
                  {pendingPedidosCount}
                </Badge>
              )}
            </TabsTrigger>

            <TabsTrigger
              value="transferencia"
              className="rounded-lg px-3 py-2 text-xs font-bold data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-2xs flex items-center gap-2"
            >
              <ArrowLeftRight className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Transferência
            </TabsTrigger>
          </TabsList>
        </Tabs>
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
