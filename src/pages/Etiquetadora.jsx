import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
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
  Users,
} from "lucide-react";

import {
  cancelarEtiqueta,
  carregarConfigPastaTxt,
  concluirEtiquetagemTransferencia,
  imprimirEtiquetasUniversal,
  listarEtiquetasRecentes,
  listarFilaEtiquetagem,
  listarImpressoes,
  listarMedicamentosComEstoque,
  reimprimirEtiqueta,
} from "@/api/etiquetadoraService";
import {
  agregarImpressoesPorFuncionario,
  dataLocalDaImpressao,
  filtrarImpressoes,
  rotuloCanalImpressao,
} from "@/utils/etiquetadoraUtils";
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

function hojeLocalISO() {
  const agora = new Date();
  const local = new Date(agora.getTime() - agora.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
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
  const [config, setConfig] = useState(() => carregarConfigPastaTxt());
  const [reimprimindoId, setReimprimindoId] = useState("");
  const [buscaEtiqueta, setBuscaEtiqueta] = useState("");
  const [filtroSituacao, setFiltroSituacao] = useState("todas");
  const [itemFilaSelecionado, setItemFilaSelecionado] = useState(null);
  const [concluindoFilaId, setConcluindoFilaId] = useState("");
  const [filtroFuncionario, setFiltroFuncionario] = useState("todos");
  const [impressaoDe, setImpressaoDe] = useState("");
  const [impressaoAte, setImpressaoAte] = useState("");

  const { data: filaEtiquetagem = [], isLoading: carregandoFila } = useQuery({
    queryKey: ["etiquetadora", "fila"],
    queryFn: listarFilaEtiquetagem,
    refetchInterval: 10000,
  });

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

  const { data: impressoes = [], isLoading: carregandoImpressoes } = useQuery({
    queryKey: ["etiquetadora", "impressoes"],
    queryFn: () => listarImpressoes(1000),
    refetchInterval: 30000,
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

  const funcionariosDisponiveis = useMemo(() => {
    const vistos = new Map();
    for (const linha of impressoes) {
      const id = linha.usuario_id || linha.usuario_nome || "";
      if (!id) continue;
      if (!vistos.has(id)) {
        vistos.set(id, {
          id,
          nome: linha.usuario_nome || "Operador",
        });
      }
    }
    return [...vistos.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  }, [impressoes]);

  const impressoesFiltradas = useMemo(
    () =>
      filtrarImpressoes(impressoes, {
        funcionario: filtroFuncionario === "todos" ? "" : filtroFuncionario,
        de: impressaoDe,
        ate: impressaoAte,
      }),
    [impressoes, filtroFuncionario, impressaoDe, impressaoAte]
  );

  const resumoFuncionarios = useMemo(
    () => agregarImpressoesPorFuncionario(impressoesFiltradas),
    [impressoesFiltradas]
  );

  const indicadoresImpressao = useMemo(() => {
    const hoje = hojeLocalISO();
    const doDia = impressoes.filter(
      (linha) => dataLocalDaImpressao(linha.data_hora || linha.created_at) === hoje
    );
    const etiquetasHoje = doDia.reduce(
      (soma, linha) => soma + (Number(linha.quantidade) || 0),
      0
    );
    const funcionariosHoje = new Set(
      doDia.map((linha) => linha.usuario_id || linha.usuario_nome || "")
    );
    funcionariosHoje.delete("");
    return {
      operacoesHoje: doDia.length,
      etiquetasHoje,
      funcionariosHoje: funcionariosHoje.size,
      ultima: impressoes[0] || null,
    };
  }, [impressoes]);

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

  async function handleAbrirItemFila(item) {
    let med = medicamentos.find((m) => m.id === item.medicamento_id);
    if (!med) {
      const lista = await listarMedicamentosComEstoque(true).catch(() => []);
      med = lista.find((m) => m.id === item.medicamento_id) || {
        id: item.medicamento_id,
        nome: item.medicamento_nome,
        lotes: item.lote_id
          ? [{ id: item.lote_id, numero_lote: item.numero_lote, data_validade: item.data_validade, quantidade_atual: item.quantidade }]
          : [],
      };
    }
    setItemFilaSelecionado(item);
    setMedicamentoSelecionado(med);
  }

  async function handleConcluirFila(item) {
    const faltam = Math.max(0, Number(item.quantidade || 0) - Number(item.qtd_etiquetada || 0));
    const msg =
      faltam > 0
        ? `Foram etiquetadas ${item.qtd_etiquetada} de ${item.quantidade} unidades de ${item.medicamento_nome}. Deseja concluir e enviar para a Satélite mesmo assim?`
        : `Confirmar conclusão da etiquetagem de ${item.medicamento_nome} (${item.qtd_etiquetada}/${item.quantidade} un.) e liberar para a Satélite?`;
    if (!window.confirm(msg)) return;
    setConcluindoFilaId(item.id);
    try {
      await concluirEtiquetagemTransferencia(item);
      toast.success(`${item.medicamento_nome} liberado para recebimento na Satélite!`);
      queryClient.invalidateQueries({ queryKey: ["etiquetadora", "fila"] });
    } catch (err) {
      toast.error(err?.message || "Erro ao concluir etiquetagem.");
    } finally {
      setConcluindoFilaId("");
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
            Pasta .TXT
            <Badge variant="secondary" className="font-mono text-[10px] max-w-[180px] truncate">
              {config?.pasta ? config.pasta : "Configurar pasta"}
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

      <Tabs defaultValue={filaEtiquetagem.length > 0 ? "fila" : "medicamentos"} className="space-y-4">
        <TabsList>
          <TabsTrigger value="fila" className="gap-2">
            <ClipboardList className="w-4 h-4" />
            Fila de Etiquetagem ({filaEtiquetagem.length})
          </TabsTrigger>
          <TabsTrigger value="medicamentos" className="gap-2">
            <Package className="w-4 h-4" />
            Medicamentos ({medicamentos.length})
          </TabsTrigger>
          <TabsTrigger value="recentes" className="gap-2">
            <Printer className="w-4 h-4" />
            Etiquetas recentes ({recentes.length})
          </TabsTrigger>
          <TabsTrigger value="impressoes" className="gap-2">
            <Users className="w-4 h-4" />
            Impressões por funcionário ({impressoes.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="fila" className="space-y-3">
          <Card className="border-0 shadow-sm overflow-hidden">
            <div className="p-4 border-b bg-slate-50/70 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  Pedidos enviados pela Central para unitização (Central → Etiquetadora → Satélite)
                </h3>
                <p className="text-xs text-slate-500">
                  Ao imprimir as etiquetas, o progresso é marcado automaticamente. Ao concluir, o lote segue para a Farmácia Satélite.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead>Medicamento / Origem</TableHead>
                    <TableHead className="w-32">Lote / Validade</TableHead>
                    <TableHead className="w-44">Progresso / Flag</TableHead>
                    <TableHead className="w-64 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {carregandoFila ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-slate-500">
                        Carregando fila de etiquetagem...
                      </TableCell>
                    </TableRow>
                  ) : filaEtiquetagem.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-10 text-center text-slate-500">
                        Nenhum pedido da Central aguardando etiquetagem no momento.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filaEtiquetagem.map((item) => {
                      const pct =
                        item.quantidade > 0
                          ? Math.min(100, Math.round((item.qtd_etiquetada / item.quantidade) * 100))
                          : 0;
                      const pronto = item.qtd_etiquetada >= item.quantidade && item.quantidade > 0;
                      return (
                        <TableRow key={item.id}>
                          <TableCell>
                            <div className="font-semibold text-slate-900">{item.medicamento_nome}</div>
                            <div className="text-xs text-slate-500">
                              {item.pedido_codigo ? `Pedido ${item.pedido_codigo}` : "Transferência Central → Satélite"}
                              {item.observacao ? ` · ${item.observacao}` : ""}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">
                            <div className="font-mono">{item.numero_lote || "S/ LOTE"}</div>
                            <div className="text-slate-400">{formatarValidade(item.data_validade)}</div>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-mono font-bold">
                                  {item.qtd_etiquetada}/{item.quantidade} un.
                                </span>
                                {pronto ? (
                                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] gap-0.5">
                                    <CheckCircle2 className="w-3 h-3" /> Pronto
                                  </Badge>
                                ) : item.qtd_etiquetada > 0 ? (
                                  <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-[10px]">
                                    Em andamento
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[10px]">
                                    Aguardando
                                  </Badge>
                                )}
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                                <div
                                  className={`h-full transition-all ${pronto ? "bg-emerald-500" : "bg-blue-600"}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs gap-1"
                                onClick={() => handleAbrirItemFila(item)}
                              >
                                <Printer className="w-3.5 h-3.5" /> Etiquetar
                              </Button>
                              <Button
                                size="sm"
                                disabled={concluindoFilaId === item.id}
                                onClick={() => handleConcluirFila(item)}
                                className={`h-8 text-xs gap-1 ${
                                  pronto
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                    : "bg-slate-800 hover:bg-slate-900 text-white"
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {concluindoFilaId === item.id ? "..." : "Concluir"}
                              </Button>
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
                            {etiqueta.impresso_por_nome && (
                              <div className="text-[11px] text-emerald-600 font-medium">
                                Impressa: {etiqueta.impresso_por_nome}
                              </div>
                            )}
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

        <TabsContent value="impressoes" className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <CartaoIndicador
              icone={Send}
              rotulo="Impressões hoje"
              valor={indicadoresImpressao.operacoesHoje}
              detalhe="Operações registradas hoje"
              cor="bg-blue-50 text-blue-600"
            />
            <CartaoIndicador
              icone={Printer}
              rotulo="Etiquetas hoje"
              valor={indicadoresImpressao.etiquetasHoje}
              detalhe="Unidades impressas hoje"
              cor="bg-violet-50 text-violet-600"
            />
            <CartaoIndicador
              icone={Users}
              rotulo="Funcionários hoje"
              valor={indicadoresImpressao.funcionariosHoje}
              detalhe="Com pelo menos 1 impressão"
              cor="bg-emerald-50 text-emerald-600"
            />
            <CartaoIndicador
              icone={CalendarDays}
              rotulo="Última impressão"
              valor={
                indicadoresImpressao.ultima
                  ? formatarDataHora(indicadoresImpressao.ultima.data_hora)
                  : "—"
              }
              detalhe={indicadoresImpressao.ultima?.usuario_nome || "Sem registros"}
              cor="bg-amber-50 text-amber-600"
            />
          </div>

          <Card className="border-0 shadow-sm p-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[210px]">
                <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Funcionário
                </label>
                <select
                  value={filtroFuncionario}
                  onChange={(e) => setFiltroFuncionario(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
                >
                  <option value="todos">Todos os funcionários</option>
                  {funcionariosDisponiveis.map((funcionario) => (
                    <option key={funcionario.id} value={funcionario.id}>
                      {funcionario.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  De
                </label>
                <Input
                  type="date"
                  value={impressaoDe}
                  onChange={(e) => setImpressaoDe(e.target.value)}
                  className="mt-1 h-9 w-[150px] bg-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Até
                </label>
                <Input
                  type="date"
                  value={impressaoAte}
                  onChange={(e) => setImpressaoAte(e.target.value)}
                  className="mt-1 h-9 w-[150px] bg-white"
                />
              </div>
              <Button variant="outline" className="gap-2 h-9" onClick={atualizar}>
                <RefreshCw className="w-4 h-4" />
                Atualizar
              </Button>
              {(filtroFuncionario !== "todos" || impressaoDe || impressaoAte) && (
                <Button
                  variant="ghost"
                  className="h-9 text-xs"
                  onClick={() => {
                    setFiltroFuncionario("todos");
                    setImpressaoDe("");
                    setImpressaoAte("");
                  }}
                >
                  Limpar filtros
                </Button>
              )}
            </div>
          </Card>

          <Card className="border-0 shadow-sm overflow-hidden">
            <div className="p-4 border-b bg-slate-50/70">
              <h3 className="text-sm font-bold text-slate-800">Resumo por funcionário</h3>
              <p className="text-xs text-slate-500">
                Quantas etiquetas cada funcionário imprimiu no período filtrado.
              </p>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead>Funcionário</TableHead>
                    <TableHead className="w-32">Etiquetas</TableHead>
                    <TableHead className="w-32">Operações</TableHead>
                    <TableHead className="w-52">Última atividade</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {carregandoImpressoes ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-slate-500">
                        Carregando impressões...
                      </TableCell>
                    </TableRow>
                  ) : resumoFuncionarios.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-10 text-center text-slate-500">
                        Nenhuma impressão registrada para o filtro atual.
                      </TableCell>
                    </TableRow>
                  ) : (
                    resumoFuncionarios.map((funcionario) => (
                      <TableRow key={funcionario.usuario_id || funcionario.usuario_nome}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                              <Users className="w-4 h-4" />
                            </span>
                            <span className="font-semibold text-slate-800">
                              {funcionario.usuario_nome}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-mono text-xs font-bold">
                            {funcionario.etiquetas}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-slate-600">
                          {funcionario.operacoes}
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatarDataHora(funcionario.ultima)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>

          <Card className="border-0 shadow-sm overflow-hidden">
            <div className="p-4 border-b bg-slate-50/70">
              <h3 className="text-sm font-bold text-slate-800">Últimas impressões</h3>
              <p className="text-xs text-slate-500">
                Cada linha é uma operação: quem imprimiu, o quê, quando e por qual canal.
              </p>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="w-40">Data / hora</TableHead>
                    <TableHead className="w-40">Funcionário</TableHead>
                    <TableHead>Medicamento</TableHead>
                    <TableHead className="w-48">Códigos</TableHead>
                    <TableHead className="w-16">Qtd</TableHead>
                    <TableHead className="w-36">Canal</TableHead>
                    <TableHead className="w-44">Destino</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {carregandoImpressoes ? (
                    Array.from({ length: 5 }).map((_, indice) => (
                      <TableRow key={indice}>
                        <TableCell colSpan={7}>
                          <Skeleton className="h-9 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : impressoesFiltradas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                        Nenhuma impressão registrada para o filtro atual.
                      </TableCell>
                    </TableRow>
                  ) : (
                    impressoesFiltradas.map((linha) => (
                      <TableRow key={linha.id}>
                        <TableCell className="text-xs text-slate-500">
                          {formatarDataHora(linha.data_hora)}
                        </TableCell>
                        <TableCell className="text-sm font-medium text-slate-700">
                          {linha.usuario_nome || "—"}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-800">
                            {linha.medicamento_nome || "—"}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {linha.numero_lote ? `Lote ${linha.numero_lote}` : ""}
                            {linha.codigo_base ? ` · base ${linha.codigo_base}` : ""}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-600">
                          {linha.primeiro_codigo && linha.ultimo_codigo &&
                          linha.primeiro_codigo !== linha.ultimo_codigo
                            ? `${linha.primeiro_codigo} → ${linha.ultimo_codigo}`
                            : linha.primeiro_codigo || "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-mono font-bold">
                            {Number(linha.quantidade) || 0}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-slate-600">
                          {rotuloCanalImpressao(linha.canal)}
                        </TableCell>
                        <TableCell
                          className="text-xs text-slate-500 truncate max-w-[180px]"
                          title={linha.destino || ""}
                        >
                          {linha.destino || "—"}
                        </TableCell>
                      </TableRow>
                    ))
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
          if (!aberto) {
            setMedicamentoSelecionado(null);
            setItemFilaSelecionado(null);
          }
        }}
        medicamento={medicamentoSelecionado}
        config={config}
        loteInicialId={itemFilaSelecionado?.lote_id || ""}
        quantidadeInicial={
          itemFilaSelecionado
            ? Math.max(1, Number(itemFilaSelecionado.quantidade || 0) - Number(itemFilaSelecionado.qtd_etiquetada || 0))
            : undefined
        }
        transferenciaFila={itemFilaSelecionado}
      />

      <ConfiguracaoTrackerDialog
        open={trackerAberto}
        onOpenChange={setTrackerAberto}
        onSalvo={setConfig}
      />
    </div>
  );
}
