import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Ban,
  Hash,
  Package,
  Printer,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Tags,
} from "lucide-react";

import {
  cancelarEtiqueta,
  carregarConfiguracaoTracker,
  imprimirEtiquetasUniversal,
  listarEtiquetasRecentes,
  listarMedicamentosComEstoque,
  reimprimirEtiqueta,
} from "@/api/etiquetadoraService";
import { matchesSearchLoose } from "@/utils/searchUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfiguracaoTrackerDialog } from "@/components/etiquetadora/ConfiguracaoTrackerDialog";
import { EtiquetarMedicamentoDialog } from "@/components/etiquetadora/EtiquetarMedicamentoDialog";

function formatarDataHora(valor) {
  if (!valor) return "—";
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return String(valor);
  return data.toLocaleString("pt-BR");
}

function formatarValidade(validade) {
  if (!validade) return "—";
  const texto = String(validade);
  const iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const mes = texto.match(/^(\d{4})-(\d{2})$/);
  if (mes) return `${mes[2]}/${mes[1]}`;
  return texto;
}

function CartaoIndicador({ icone: Icone, rotulo, valor, detalhe, cor }) {
  return (
    <Card className="border-0 shadow-sm p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
            {rotulo}
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{valor}</p>
          {detalhe && <p className="text-[11px] text-slate-500 mt-0.5">{detalhe}</p>}
        </div>
        <span className={`p-2 rounded-xl ${cor}`}>
          <Icone className="w-5 h-5" />
        </span>
      </div>
    </Card>
  );
}

export default function Etiquetadora() {
  const queryClient = useQueryClient();
  const [busca, setBusca] = useState("");
  const [incluirSatelite, setIncluirSatelite] = useState(false);
  const [medicamentoSelecionado, setMedicamentoSelecionado] = useState(null);
  const [trackerAberto, setTrackerAberto] = useState(false);
  const [config, setConfig] = useState(() => carregarConfiguracaoTracker());
  const [reimprimindoId, setReimprimindoId] = useState("");
  const [buscaEtiqueta, setBuscaEtiqueta] = useState("");
  const [filtroSituacao, setFiltroSituacao] = useState("todas");

  const {
    data: medicamentos = [],
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: ["etiquetadora", "medicamentos", incluirSatelite],
    queryFn: () => listarMedicamentosComEstoque(incluirSatelite),
  });

  const { data: recentes = [], isLoading: carregandoRecentes } = useQuery({
    queryKey: ["etiquetadora", "recentes"],
    queryFn: () => listarEtiquetasRecentes(100),
  });

  const filtrados = useMemo(() => {
    return medicamentos.filter((medicamento) =>
      matchesSearchLoose(
        `${medicamento.nome} ${medicamento.concentracao || ""} ${
          medicamento.apresentacao || ""
        } ${medicamento.codigo_base || ""} ${medicamento.codigo || ""}`,
        busca
      )
    );
  }, [medicamentos, busca]);

  const indicadores = useMemo(() => {
    const comBase = medicamentos.filter((medicamento) => medicamento.codigo_base).length;
    const controlados = medicamentos.filter(
      (medicamento) => medicamento.portaria_344 || medicamento.grupo_terapeutico?.includes("344")
    ).length;
    return {
      total: medicamentos.length,
      comBase,
      controlados,
      emitidas: recentes.length,
    };
  }, [medicamentos, recentes]);

  const atualizar = () => {
    queryClient.invalidateQueries({ queryKey: ["etiquetadora"] });
  };

  const handleReimprimir = async (etiqueta) => {
    setReimprimindoId(etiqueta.id);
    try {
      const resultado = await reimprimirEtiqueta(etiqueta, config);
      if (resultado.erro) {
        toast.error(`Tracker recusou: ${resultado.resposta}`);
      } else {
        toast.success(`Etiqueta ${etiqueta.codigo} reenviada ao tracker.`);
      }
      queryClient.invalidateQueries({ queryKey: ["etiquetadora", "recentes"] });
    } catch (erro) {
      toast.error(erro?.message || String(erro));
    } finally {
      setReimprimindoId("");
    }
  };

  const recentesFiltradas = useMemo(() => {
    return (recentes || []).filter((e) => {
      const sit = e.situacao || "disponivel";
      if (filtroSituacao !== "todas" && sit !== filtroSituacao) return false;
      if (buscaEtiqueta.trim()) {
        const q = buscaEtiqueta.toLowerCase();
        const hit =
          (e.codigo || "").toLowerCase().includes(q) ||
          (e.medicamento_nome || "").toLowerCase().includes(q) ||
          (e.numero_lote || "").toLowerCase().includes(q) ||
          (e.paciente_nome || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [recentes, filtroSituacao, buscaEtiqueta]);

  async function handleCancelarEtiqueta(etiqueta) {
    if (!window.confirm(`Cancelar a unidade ${etiqueta.codigo}? Esse código nunca mais poderá ser utilizado.`)) {
      return;
    }
    try {
      await cancelarEtiqueta(etiqueta);
      toast.success(`Unidade ${etiqueta.codigo} cancelada.`);
      queryClient.invalidateQueries({ queryKey: ["etiquetadora", "recentes"] });
    } catch (err) {
      toast.error(err?.message || "Erro ao cancelar unidade.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <Tags className="w-6 h-6 text-blue-600" />
            Etiquetadora
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Medicamentos com estoque na farmácia e seus códigos unitizados
            (código-base + sequencial). A impressão é feita pelo tracker na porta
            TCP 21000.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="gap-2" onClick={() => setTrackerAberto(true)}>
            <Settings2 className="w-4 h-4" />
            Tracker
            <Badge variant="secondary" className="font-mono text-[10px]">
              {config.host}:{config.porta}
            </Badge>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoIndicador
          icone={Package}
          rotulo="Com estoque"
          valor={indicadores.total}
          detalhe={incluirSatelite ? "Central + satélite" : "Estoque central"}
          cor="bg-blue-50 text-blue-600"
        />
        <CartaoIndicador
          icone={Hash}
          rotulo="Códigos-base"
          valor={indicadores.comBase}
          detalhe="Prontos para unitização"
          cor="bg-emerald-50 text-emerald-600"
        />
        <CartaoIndicador
          icone={ShieldAlert}
          rotulo="Controlados"
          valor={indicadores.controlados}
          detalhe="Portaria 344 / grupos especiais"
          cor="bg-amber-50 text-amber-600"
        />
        <CartaoIndicador
          icone={Printer}
          rotulo="Etiquetas emitidas"
          valor={indicadores.emitidas}
          detalhe="Últimas 100 etiquetas"
          cor="bg-violet-50 text-violet-600"
        />
      </div>

      <Tabs defaultValue="medicamentos" className="space-y-4">
        <TabsList>
          <TabsTrigger value="medicamentos" className="gap-2">
            <Package className="w-4 h-4" />
            Medicamentos ({medicamentos.length})
          </TabsTrigger>
          <TabsTrigger value="recentes" className="gap-2">
            <Printer className="w-4 h-4" />
            Etiquetas recentes ({recentes.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="medicamentos" className="space-y-3">
          <Card className="border-0 shadow-sm p-3">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="relative w-full md:max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  value={busca}
                  onChange={(evento) => setBusca(evento.target.value)}
                  placeholder="Buscar por nome, concentração ou código..."
                  className="pl-9"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={incluirSatelite}
                  onChange={(evento) => setIncluirSatelite(evento.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700">
                  Incluir estoque do satélite
                </span>
              </label>
            </div>
          </Card>

          <Card className="border-0 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="w-28">Código-base</TableHead>
                    <TableHead>Medicamento</TableHead>
                    <TableHead className="w-36">Estoque</TableHead>
                    <TableHead className="w-32">Lotes</TableHead>
                    <TableHead className="w-40">Alertas</TableHead>
                    <TableHead className="w-32 text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    Array.from({ length: 8 }).map((_, indice) => (
                      <TableRow key={indice}>
                        <TableCell colSpan={6}>
                          <Skeleton className="h-9 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : filtrados.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-slate-500">
                        {busca
                          ? "Nenhum medicamento encontrado para a busca."
                          : "Nenhum medicamento com estoque na farmácia."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtrados.map((medicamento) => {
                      const controlado =
                        medicamento.portaria_344 ||
                        medicamento.grupo_terapeutico?.includes("344") ||
                        medicamento.categoria?.toLowerCase().includes("control");
                      const mav = medicamento.is_mav || medicamento.alto_risco_mav;
                      const lotesAtivos = (medicamento.lotes || []).filter(
                        (lote) => Number(lote.quantidade_atual) > 0
                      ).length;

                      return (
                        <TableRow key={medicamento.id}>
                          <TableCell>
                            {medicamento.codigo_base ? (
                              <Badge variant="outline" className="font-mono text-xs gap-1">
                                <Hash className="w-3 h-3" />
                                {medicamento.codigo_base}
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px]">
                                sem base
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="font-semibold text-slate-800">
                              {medicamento.nome}
                            </div>
                            <div className="text-xs text-slate-500">
                              {medicamento.concentracao ||
                                medicamento.apresentacao ||
                                "sem concentração"}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="text-sm font-bold text-slate-800">
                              {Number(medicamento.estoque_atual) || 0} central
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {Number(medicamento.estoque_satelite) || 0} satélite
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="text-sm font-semibold text-slate-700">
                              {lotesAtivos}
                            </span>
                            <span className="text-[11px] text-slate-500 ml-1">
                              com saldo
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {controlado && (
                                <Badge className="bg-amber-100 text-amber-800 border-amber-200 gap-1 text-[10px]">
                                  <ShieldAlert className="w-3 h-3" />
                                  Controlado
                                </Badge>
                              )}
                              {mav && (
                                <Badge className="bg-rose-100 text-rose-800 border-rose-200 gap-1 text-[10px]">
                                  <ShieldCheck className="w-3 h-3" />
                                  MAV
                                </Badge>
                              )}
                              {!controlado && !mav && (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              className="gap-1"
                              onClick={() => setMedicamentoSelecionado(medicamento)}
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Etiquetar
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="recentes" className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <Input
                placeholder="Buscar código individual (ex: 3361-0001), medicamento, lote ou paciente..."
                value={buscaEtiqueta}
                onChange={(e) => setBuscaEtiqueta(e.target.value)}
                className="pl-9 bg-white"
              />
            </div>
            <div className="flex items-center gap-1">
              {[
                { id: "todas", label: "Todas" },
                { id: "disponivel", label: "Disponíveis" },
                { id: "utilizada", label: "Utilizadas" },
                { id: "retirada", label: "Retiradas" },
                { id: "cancelada", label: "Canceladas" },
              ].map((op) => (
                <Button
                  key={op.id}
                  type="button"
                  size="sm"
                  variant={filtroSituacao === op.id ? "default" : "outline"}
                  onClick={() => setFiltroSituacao(op.id)}
                  className="h-8 text-xs"
                >
                  {op.label}
                </Button>
              ))}
            </div>
          </div>

          <Card className="border-0 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="w-36">Código Individual</TableHead>
                    <TableHead>Medicamento</TableHead>
                    <TableHead className="w-28">Lote / Val.</TableHead>
                    <TableHead className="w-36">Situação</TableHead>
                    <TableHead className="w-40">Gerada por / em</TableHead>
                    <TableHead className="w-52 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {carregandoRecentes ? (
                    Array.from({ length: 6 }).map((_, indice) => (
                      <TableRow key={indice}>
                        <TableCell colSpan={6}>
                          <Skeleton className="h-9 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : recentesFiltradas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-slate-500">
                        Nenhuma etiqueta encontrada para o filtro atual.
                      </TableCell>
                    </TableRow>
                  ) : (
                    recentesFiltradas.map((etiqueta) => {
                      const sit = etiqueta.situacao || "disponivel";
                      const sitBadge =
                        sit === "disponivel"
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                          : sit === "utilizada"
                          ? "bg-blue-100 text-blue-800 border-blue-200"
                          : sit === "retirada"
                          ? "bg-amber-100 text-amber-800 border-amber-200"
                          : "bg-red-100 text-red-800 border-red-200";
                      return (
                        <TableRow key={etiqueta.id}>
                          <TableCell>
                            <Badge variant="secondary" className="font-mono text-xs font-bold">
                              {etiqueta.codigo}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-slate-800">
                              {etiqueta.medicamento_nome || "—"}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {etiqueta.concentracao || ""}
                              {etiqueta.paciente_nome && (
                                <span className="ml-1 text-blue-600 font-medium">
                                  · Pac: {etiqueta.paciente_nome} ({etiqueta.horario || ""})
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">
                            <div>{etiqueta.numero_lote || "—"}</div>
                            <div className="text-[11px] text-slate-400">
                              {formatarValidade(etiqueta.data_validade)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={`capitalize text-[11px] ${sitBadge}`}>
                              {sit}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            <div className="font-medium text-slate-700 truncate max-w-[140px]">
                              {etiqueta.usuario_nome || "—"}
                            </div>
                            <div className="text-[11px]">{formatarDataHora(etiqueta.created_at)}</div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs gap-1"
                                onClick={() =>
                                  imprimirEtiquetasUniversal([etiqueta], { ehReimpressao: true }).catch((e) =>
                                    toast.error(e?.message || "Erro na impressão térmica.")
                                  )
                                }
                                title="Imprimir na impressora térmica"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Térmica
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs gap-1"
                                onClick={() => handleReimprimir(etiqueta)}
                                disabled={reimprimindoId === etiqueta.id}
                                title="Reenviar ao Tracker HL7"
                              >
                                <Send className="w-3.5 h-3.5" />
                                HL7
                              </Button>
                              {sit === "disponivel" && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-red-600 hover:bg-red-50"
                                  onClick={() => handleCancelarEtiqueta(etiqueta)}
                                  title="Cancelar unidade"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      <EtiquetarMedicamentoDialog
        open={Boolean(medicamentoSelecionado)}
        onOpenChange={(aberto) => {
          if (!aberto) setMedicamentoSelecionado(null);
        }}
        medicamento={medicamentoSelecionado}
        config={config}
      />

      <ConfiguracaoTrackerDialog
        open={trackerAberto}
        onOpenChange={setTrackerAberto}
        onSalvo={setConfig}
      />
    </div>
  );
}
