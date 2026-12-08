import React, { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { listen } from "@tauri-apps/api/event";
import { db } from "@/api/db";
import {
  HORARIOS_PRESCRICAO,
  getLocalDateString,
  carregarPainelSeparacao,
  biparUnidadeSeparacao,
  concluirSeparacaoPaciente,
  listarHistoricoSeparacao,
  imprimirPrescricaoIndividual,
  executarImpressaoDiaria,
  carregarConfigImpressaoDiaria,
  salvarConfigImpressaoDiaria,
  jaExecutouImpressaoDiariaHoje,
} from "@/api/separacaoService";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  ClipboardCheck,
  Search,
  ScanBarcode,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Clock,
  PlusCircle,
  MinusCircle,
  History,
  RefreshCw,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

const STATUS_STYLE = {
  Aguardando: "bg-slate-100 text-slate-700 border-slate-200",
  "Em andamento": "bg-blue-100 text-blue-800 border-blue-200",
  Conferência: "bg-purple-100 text-purple-800 border-purple-200",
  Concluída: "bg-emerald-100 text-emerald-800 border-emerald-200",
  "Prescrição alterada": "bg-red-100 text-red-800 border-red-200",
};

export default function Separacao() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const urlTab = params.get("tab") || "pendencias";

  const [activeTab, setActiveTab] = useState(urlTab);
  const [dataRef, setDataRef] = useState(() => getLocalDateString());
  const [itens, setItens] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filtros do painel
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("todos");

  // Separação ativa
  const [pacienteIdAtivo, setPacienteIdAtivo] = useState("");
  const [codigoBipado, setCodigoBipado] = useState("");
  const [modoBipagem, setModoBipagem] = useState("separar"); // "separar" | "retirar"
  const [horarioAlvo, setHorarioAlvo] = useState("auto");
  const [bipando, setBipando] = useState(false);
  const [concluindo, setConcluindo] = useState(false);
  const inputBipRef = useRef(null);

  // Impressão diária
  const [cfgImp, setCfgImp] = useState(() => carregarConfigImpressaoDiaria());
  const [impressoes, setImpressoes] = useState([]);
  const [imprimindoDiaria, setImprimindoDiaria] = useState(false);

  // Histórico
  const [movimentacoes, setMovimentacoes] = useState([]);
  const [buscaHist, setBuscaHist] = useState("");
  const [tipoHist, setTipoHist] = useState("todos");

  useEffect(() => {
    setActiveTab(urlTab);
  }, [urlTab]);

  const carregarTudo = async () => {
    setLoading(true);
    try {
      const res = await carregarPainelSeparacao(dataRef);
      setItens(res.itens || []);
      if (!pacienteIdAtivo && res.itens?.length) {
        setPacienteIdAtivo(res.itens[0].paciente.id);
      }
    } catch (err) {
      console.error("Erro ao carregar separação:", err);
      toast.error("Erro ao carregar prescrições para separação.");
    } finally {
      setLoading(false);
    }
  };

  const carregarImpressoes = async () => {
    try {
      const lista = await db.entities.SeparacaoImpressao.list();
      setImpressoes(
        [...(lista || [])]
          .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
          .slice(0, 200)
      );
    } catch {
      setImpressoes([]);
    }
  };

  const carregarHistorico = async () => {
    try {
      const lista = await listarHistoricoSeparacao({ limite: 250 });
      setMovimentacoes(lista || []);
    } catch {
      setMovimentacoes([]);
    }
  };

  useEffect(() => {
    carregarTudo();
    const timer = setInterval(carregarTudo, 20000);
    return () => clearInterval(timer);
  }, [dataRef]);

  // Mantém a referência mais recente de carregarTudo sem reiniciar o listener
  // a cada render (o dataRef muda e recria a função).
  const carregarTudoRef = useRef(carregarTudo);
  carregarTudoRef.current = carregarTudo;

  // Atualização instantânea: o PostgreSQL avisa via LISTEN/NOTIFY quando a
  // prescrição, a grade ou a separação mudam. Sem isso a tela só enxergava uma
  // nova prescrição no próximo polling de 20 s. O debounce agrupa a rajada de
  // eventos disparada por uma única alteração.
  useEffect(() => {
    let unlisten = null;
    let mounted = true;
    let debounceTimer = null;

    const refresh = () => {
      if (!mounted) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (mounted) carregarTudoRef.current();
      }, 800);
    };

    (async () => {
      try {
        unlisten = await listen("db_update", refresh);
      } catch {
        // fora do runtime Tauri (browser dev), o polling cobre
      }
    })();

    return () => {
      mounted = false;
      if (debounceTimer) clearTimeout(debounceTimer);
      if (typeof unlisten === "function") unlisten();
    };
  }, []);

  useEffect(() => {
    if (activeTab === "impressao") carregarImpressoes();
    if (activeTab === "historico") carregarHistorico();
  }, [activeTab]);

  // Agendamento automático da impressão diária (verifica no banco a cada minuto)
  useEffect(() => {
    if (!cfgImp.ativo || !cfgImp.horario) return;
    const checarHorario = async () => {
      const hoje = getLocalDateString();
      if (dataRef !== hoje || itens.length === 0) return;
      const agoraHm = new Date().toTimeString().slice(0, 5);
      if (agoraHm < cfgImp.horario) return;
      const jaRodou = await jaExecutouImpressaoDiariaHoje(hoje);
      if (jaRodou) return;
      executarImpressaoDiaria(itens, hoje)
        .then((qtd) => {
          toast.success(`Impressão diária automática enviada (${qtd} paciente(s)).`);
          carregarImpressoes();
        })
        .catch((err) => {
          toast.error(err?.message || "Falha na impressão diária automática.");
          carregarImpressoes();
        });
    };
    const timer = setInterval(checarHorario, 60000);
    return () => clearInterval(timer);
  }, [cfgImp, itens, dataRef]);

  const itemAtivo = useMemo(
    () => itens.find((i) => i.paciente.id === pacienteIdAtivo) || null,
    [itens, pacienteIdAtivo]
  );

  // Contadores do painel de pendências
  const stats = useMemo(() => {
    let aguardando = 0;
    let andamento = 0;
    let concluidas = 0;
    let alteradas = 0;
    let conferencia = 0;
    let inclusoes = 0;
    let retiradas = 0;
    for (const i of itens) {
      if (i.statusCalculado === "Aguardando") aguardando += 1;
      else if (i.statusCalculado === "Em andamento") andamento += 1;
      else if (i.statusCalculado === "Concluída") concluidas += 1;
      else if (i.statusCalculado === "Prescrição alterada") alteradas += 1;
      else if (i.statusCalculado === "Conferência") conferencia += 1;
      inclusoes += i.analise.totalInclusoes;
      retiradas += i.analise.totalRetiradas;
    }
    return { aguardando, andamento, concluidas, alteradas, conferencia, inclusoes, retiradas };
  }, [itens]);

  const itensFiltrados = useMemo(() => {
    return itens.filter((i) => {
      if (filtroStatus !== "todos" && i.statusCalculado !== filtroStatus) return false;
      if (busca.trim()) {
        const q = busca.toLowerCase();
        const hit =
          (i.paciente.nome || "").toLowerCase().includes(q) ||
          (i.paciente.prontuario || "").toLowerCase().includes(q) ||
          (i.paciente.alaNome || "").toLowerCase().includes(q) ||
          (i.paciente.leito || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [itens, filtroStatus, busca]);

  const abrirPacienteParaSeparar = (pacId) => {
    setPacienteIdAtivo(pacId);
    setModoBipagem("separar");
    setHorarioAlvo("auto");
    setActiveTab("separar");
    navigate("/Separacao?tab=separar");
    setTimeout(() => inputBipRef.current?.focus(), 150);
  };

  const handleBipar = async (e) => {
    e.preventDefault();
    if (!itemAtivo || !codigoBipado.trim() || bipando) return;
    const codigoAtual = codigoBipado.trim();
    setCodigoBipado("");
    setBipando(true);
    try {
      const res = await biparUnidadeSeparacao({
        codigoLido: codigoAtual,
        paciente: itemAtivo.paciente,
        dataRef,
        gradeVigente: itemAtivo.gradeVigente,
        unidadesAtuais: itemAtivo.unidades,
        horarioPreferido: horarioAlvo === "auto" ? "" : horarioAlvo,
        modo: modoBipagem,
      });
      toast.success(
        res.acao === "retirada"
          ? `Unidade ${res.etiqueta.codigo} retirada (${res.horario}).`
          : `Unidade ${res.etiqueta.codigo} bipada (${res.etiqueta.medicamento_nome} · ${res.horario}).`
      );
      await carregarTudo();
    } catch (err) {
      toast.error(err?.message || "Erro na bipagem.");
    } finally {
      setBipando(false);
      setTimeout(() => inputBipRef.current?.focus(), 20);
    }
  };

  const handleConcluir = async () => {
    if (!itemAtivo) return;
    setConcluindo(true);
    try {
      await concluirSeparacaoPaciente({
        paciente: itemAtivo.paciente,
        dataRef,
        gradeVigente: itemAtivo.gradeVigente,
        unidadesAtuais: itemAtivo.unidades,
      });
      toast.success(`Separação de ${itemAtivo.paciente.nome} concluída com sucesso!`);
      await carregarTudo();
    } catch (err) {
      toast.error(err?.message || "Não foi possível concluir a separação.");
    } finally {
      setConcluindo(false);
    }
  };

  const handleImprimirIndividual = async (itemAlvo) => {
    if (!itemAlvo) return;
    try {
      const res = await imprimirPrescricaoIndividual({
        paciente: itemAlvo.paciente,
        gradeVigente: itemAlvo.gradeVigente,
        dataRef,
      });
      toast.success(
        res.ehReimpressao
          ? `Reimpressão enviada para ${itemAlvo.paciente.nome}.`
          : `Prescrição enviada para impressão (${itemAlvo.paciente.nome}).`
      );
      carregarImpressoes();
    } catch (err) {
      toast.error(err?.message || "Erro ao imprimir prescrição.");
      carregarImpressoes();
    }
  };

  const handleImpressaoDiariaAgora = async () => {
    setImprimindoDiaria(true);
    try {
      const qtd = await executarImpressaoDiaria(itens, dataRef);
      toast.success(`Impressão diária enviada para ${qtd} paciente(s).`);
      carregarImpressoes();
    } catch (err) {
      toast.error(err?.message || "Falha na impressão diária.");
      carregarImpressoes();
    } finally {
      setImprimindoDiaria(false);
    }
  };

  const historicoFiltrado = useMemo(() => {
    return movimentacoes.filter((m) => {
      if (tipoHist !== "todos" && m.tipo !== tipoHist) return false;
      if (buscaHist.trim()) {
        const q = buscaHist.toLowerCase();
        const hit =
          (m.paciente_nome || "").toLowerCase().includes(q) ||
          (m.medicamento_nome || "").toLowerCase().includes(q) ||
          (m.etiqueta_codigo || "").toLowerCase().includes(q) ||
          (m.usuario_nome || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [movimentacoes, tipoHist, buscaHist]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-blue-600" />
            ZORION Separação
          </h1>
          <p className="text-sm text-slate-500">
            Separação individual por paciente, horários (08h · 14h · 22h · 06h), bipagem unitizada e impressão diária
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-slate-500">Data:</Label>
          <Input
            type="date"
            value={dataRef}
            onChange={(e) => setDataRef(e.target.value)}
            className="w-[155px] h-9 text-xs bg-white"
          />
          <Button size="sm" variant="outline" onClick={carregarTudo} className="h-9 gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Atualizar
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        {/* 1. PAINEL DE PENDÊNCIAS */}
        <TabsContent value="pendencias" className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            <Card className="p-3 cursor-pointer hover:border-blue-400" onClick={() => setFiltroStatus("Aguardando")}>
              <div className="text-[11px] text-slate-500">Aguardando</div>
              <div className="text-xl font-bold">{stats.aguardando}</div>
            </Card>
            <Card className="p-3 cursor-pointer hover:border-blue-400" onClick={() => setFiltroStatus("Em andamento")}>
              <div className="text-[11px] text-blue-600">Em andamento</div>
              <div className="text-xl font-bold text-blue-700">{stats.andamento}</div>
            </Card>
            <Card className="p-3 cursor-pointer hover:border-purple-400" onClick={() => setFiltroStatus("Conferência")}>
              <div className="text-[11px] text-purple-600">Conferência</div>
              <div className="text-xl font-bold text-purple-700">{stats.conferencia}</div>
            </Card>
            <Card className="p-3 cursor-pointer hover:border-emerald-400" onClick={() => setFiltroStatus("Concluída")}>
              <div className="text-[11px] text-emerald-600">Concluídas</div>
              <div className="text-xl font-bold text-emerald-700">{stats.concluidas}</div>
            </Card>
            <Card className="p-3 cursor-pointer hover:border-red-400" onClick={() => setFiltroStatus("Prescrição alterada")}>
              <div className="text-[11px] text-red-600 font-semibold">Alteradas</div>
              <div className="text-xl font-bold text-red-600">{stats.alteradas}</div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-amber-700">A incluir (un.)</div>
              <div className="text-xl font-bold text-amber-700">{stats.inclusoes}</div>
            </Card>
            <Card className="p-3">
              <div className="text-[11px] text-rose-700">A retirar (un.)</div>
              <div className="text-xl font-bold text-rose-700">{stats.retiradas}</div>
            </Card>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                placeholder="Pesquisar paciente, prontuário, ala ou leito..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-8 bg-white"
              />
            </div>
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger className="w-[190px] bg-white"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status ({itens.length})</SelectItem>
                <SelectItem value="Aguardando">Aguardando</SelectItem>
                <SelectItem value="Em andamento">Em andamento</SelectItem>
                <SelectItem value="Prescrição alterada">Prescrição alterada</SelectItem>
                <SelectItem value="Conferência">Aguardando conferência</SelectItem>
                <SelectItem value="Concluída">Concluídas</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {loading ? (
              <Card><CardContent className="p-6 text-sm text-slate-500">Carregando prescrições vigentes...</CardContent></Card>
            ) : itensFiltrados.length === 0 ? (
              <Card className="md:col-span-2 xl:col-span-3">
                <CardContent className="p-8 text-center text-sm text-slate-500">
                  Nenhum paciente com prescrição vigente para os filtros selecionados.
                </CardContent>
              </Card>
            ) : (
              itensFiltrados.map((item) => (
                <Card key={item.paciente.id} className="hover:border-blue-400 transition-colors">
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {item.paciente.nome}
                        </p>
                        <p className="text-xs text-slate-500">
                          Pront. {item.paciente.prontuario || "—"} · {item.paciente.alaNome || "Sem ala"} · Leito {item.paciente.leito || "—"}
                        </p>
                      </div>
                      <Badge variant="outline" className={`text-[10px] shrink-0 ${STATUS_STYLE[item.statusCalculado] || ""}`}>
                        {item.statusCalculado}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-900/60 p-2 rounded-lg">
                      <span>
                        <strong>{item.gradeVigente.length}</strong> med. ·{" "}
                        <strong>{item.analise.totalSeparado}/{item.analise.totalPrevisto}</strong> un.
                      </span>
                      <div className="flex items-center gap-1.5">
                        {item.analise.totalInclusoes > 0 && (
                          <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px]">
                            +{item.analise.totalInclusoes} incluir
                          </Badge>
                        )}
                        {item.analise.totalRetiradas > 0 && (
                          <Badge variant="destructive" className="text-[10px]">
                            -{item.analise.totalRetiradas} retirar
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1"
                        onClick={() => handleImprimirIndividual(item)}
                      >
                        <Printer className="w-3.5 h-3.5" /> Imprimir
                      </Button>
                      <Button
                        size="sm"
                        className="h-8 text-xs gap-1 bg-blue-600 hover:bg-blue-700 text-white"
                        onClick={() => abrirPacienteParaSeparar(item.paciente.id)}
                      >
                        Abrir Separação <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* 2. SEPARAÇÃO POR PACIENTE E HORÁRIOS */}
        <TabsContent value="separar" className="space-y-4">
          <Card>
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 min-w-[260px]">
                <Label className="text-xs font-semibold shrink-0">Paciente:</Label>
                <Select value={pacienteIdAtivo} onValueChange={setPacienteIdAtivo}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Selecione um paciente..." />
                  </SelectTrigger>
                  <SelectContent>
                    {itens.map((i) => (
                      <SelectItem key={i.paciente.id} value={i.paciente.id}>
                        {i.paciente.nome} ({i.paciente.alaNome || "Sem ala"} · Leito {i.paciente.leito || "—"}) — {i.statusCalculado}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {itemAtivo && (
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className={STATUS_STYLE[itemAtivo.statusCalculado] || ""}>
                    {itemAtivo.statusCalculado}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleImprimirIndividual(itemAtivo)}
                    className="gap-1.5"
                  >
                    <Printer className="w-4 h-4" /> Imprimir / Reimprimir
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleConcluir}
                    disabled={
                      concluindo ||
                      itemAtivo.analise.totalInclusoes > 0 ||
                      itemAtivo.analise.totalRetiradas > 0
                    }
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {concluindo ? "Finalizando..." : "Concluir Separação"}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {!itemAtivo ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-slate-500">
                Selecione um paciente com prescrição vigente para iniciar a bipagem.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Alertas de alteração de prescrição */}
              {(itemAtivo.analise.prescricaoAlterada || itemAtivo.analise.totalRetiradas > 0) && (
                <Card className="border-red-300 bg-red-50/70 dark:bg-red-950/30">
                  <CardContent className="p-3.5 space-y-2 text-xs text-red-900 dark:text-red-200">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-red-600" />
                      Prescrição médica alterada — atenda todas as pendências antes de concluir!
                    </div>
                    {itemAtivo.analise.retiradas.length > 0 && (
                      <div>
                        <strong>Retiradas obrigatórias (mude para Modo Retirar e bipe a unidade retirada):</strong>
                        <ul className="list-disc pl-5 mt-1 space-y-0.5">
                          {itemAtivo.analise.retiradas.map((r, idx) => (
                            <li key={idx}>
                              {r.medicamento_nome} ({r.horario}): retirar <strong>{r.excesso}</strong> un. — bipadas:{" "}
                              <span className="font-mono">
                                {r.unidadesCandidatas.map((u) => u.etiqueta_codigo).join(", ")}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {itemAtivo.analise.inclusoes.filter((i) => i.ehAlteracao).length > 0 && (
                      <div>
                        <strong>Inclusões adicionadas na nova prescrição:</strong>
                        <ul className="list-disc pl-5 mt-1 space-y-0.5">
                          {itemAtivo.analise.inclusoes
                            .filter((i) => i.ehAlteracao)
                            .map((inc, idx) => (
                              <li key={idx}>
                                {inc.medicamento_nome} ({inc.horario}): bipar <strong>+{inc.faltam}</strong> un.
                              </li>
                            ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Barra de Bipagem */}
              <Card className={modoBipagem === "retirar" ? "border-rose-400 ring-1 ring-rose-300" : "border-blue-300"}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={modoBipagem === "separar" ? "default" : "outline"}
                        onClick={() => {
                          setModoBipagem("separar");
                          inputBipRef.current?.focus();
                        }}
                        className="h-8 text-xs gap-1"
                      >
                        <PlusCircle className="w-3.5 h-3.5" /> Modo Separar / Incluir
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={modoBipagem === "retirar" ? "destructive" : "outline"}
                        onClick={() => {
                          setModoBipagem("retirar");
                          inputBipRef.current?.focus();
                        }}
                        className="h-8 text-xs gap-1"
                      >
                        <MinusCircle className="w-3.5 h-3.5" /> Modo Retirar Unidade
                      </Button>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-slate-500">Horário:</Label>
                      <Select value={horarioAlvo} onValueChange={setHorarioAlvo}>
                        <SelectTrigger className="w-[145px] h-8 text-xs bg-white"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">Automático (próximo)</SelectItem>
                          {HORARIOS_PRESCRICAO.map((h) => (
                            <SelectItem key={h.key} value={h.key}>{h.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <form onSubmit={handleBipar} className="flex gap-2">
                    <div className="relative flex-1">
                      <ScanBarcode className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                      <Input
                        ref={inputBipRef}
                        autoFocus
                        placeholder={
                          modoBipagem === "retirar"
                            ? "Bipe o código da unidade que está sendo RETIRADA (ex: 3361-0001)..."
                            : "Bipe o código de barras individual do comprimido (ex: 3361-0001)..."
                        }
                        value={codigoBipado}
                        onChange={(e) => setCodigoBipado(e.target.value)}
                        className="pl-9 h-10 font-mono text-sm bg-white"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={bipando || !codigoBipado.trim()}
                      className={
                        modoBipagem === "retirar"
                          ? "h-10 bg-rose-600 hover:bg-rose-700 text-white"
                          : "h-10 bg-blue-600 hover:bg-blue-700 text-white"
                      }
                    >
                      {bipando ? "Validando..." : modoBipagem === "retirar" ? "Registrar Retirada" : "Confirmar Bipagem"}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Grade por horários 08h / 14h / 22h / 06h */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    Prescrição Vigente por Horários — {itemAtivo.paciente.nome}
                  </CardTitle>
                  <CardDescription>
                    Prontuário {itemAtivo.paciente.prontuario || "—"} · {itemAtivo.paciente.alaNome || ""} Leito {itemAtivo.paciente.leito || "—"} · Progresso: <strong>{itemAtivo.analise.totalSeparado}/{itemAtivo.analise.totalPrevisto}</strong> unidades
                  </CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-500">
                        <th className="text-left p-2.5">Medicamento / Código</th>
                        {HORARIOS_PRESCRICAO.map((h) => (
                          <th key={h.key} className="text-center p-2.5 w-24">{h.label}</th>
                        ))}
                        <th className="text-left p-2.5">Unidades Biparadas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {itemAtivo.gradeVigente.map((g) => {
                        const bipMed = itemAtivo.unidades.filter(
                          (u) =>
                            (u.situacao || "separada") === "separada" &&
                            (u.medicamento_id === g.medicamento_id ||
                              (g.codigo_base && u.codigo_base === g.codigo_base))
                        );
                        return (
                          <tr key={g.medicamento_id || g.medicamento_nome}>
                            <td className="p-2.5">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {g.medicamento_nome}
                              </div>
                              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                                <span>{g.concentracao || g.apresentacao || ""}</span>
                                {g.codigo_base && (
                                  <Badge variant="outline" className="font-mono text-[10px]">
                                    Base {g.codigo_base}
                                  </Badge>
                                )}
                              </div>
                            </td>
                            {HORARIOS_PRESCRICAO.map((h) => {
                              const nec = Number(g.horarios[h.key] || 0);
                              const sepQtd = bipMed.filter((u) => u.horario === h.key).length;
                              const ok = nec > 0 && sepQtd === nec;
                              const excesso = sepQtd > nec;
                              return (
                                <td key={h.key} className="p-2.5 text-center">
                                  {nec === 0 && sepQtd === 0 ? (
                                    <span className="text-slate-300">0</span>
                                  ) : (
                                    <Badge
                                      variant="outline"
                                      className={`font-mono text-xs ${
                                        excesso
                                          ? "bg-red-100 text-red-800 border-red-300"
                                          : ok
                                          ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                          : "bg-amber-50 text-amber-800 border-amber-300"
                                      }`}
                                    >
                                      {sepQtd}/{nec}
                                    </Badge>
                                  )}
                                </td>
                              );
                            })}
                            <td className="p-2.5">
                              {bipMed.length === 0 ? (
                                <span className="text-xs text-slate-400">Aguardando bipagem...</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {bipMed.map((u) => (
                                    <Badge key={u.id} variant="secondary" className="font-mono text-[10px]">
                                      {u.etiqueta_codigo} ({u.horario})
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* 3. IMPRESSÃO DIÁRIA & INDIVIDUAL */}
        <TabsContent value="impressao" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" /> Agendamento da Impressão Diária
                </CardTitle>
                <CardDescription>
                  Envia automaticamente para a impressora térmica a prescrição vigente de todos os pacientes no horário definido
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                  <span>Ativar envio automático diário</span>
                  <input
                    type="checkbox"
                    checked={Boolean(cfgImp.ativo)}
                    onChange={(e) => {
                      const next = salvarConfigImpressaoDiaria({ ...cfgImp, ativo: e.target.checked });
                      setCfgImp(next);
                      toast.success("Configuração salva.");
                    }}
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>
                <div className="space-y-1">
                  <Label className="text-xs">Tipo de impressora térmica</Label>
                  <Select
                    value={cfgImp.modo || "spooler"}
                    onValueChange={(v) => {
                      const next = salvarConfigImpressaoDiaria({ ...cfgImp, modo: v });
                      setCfgImp(next);
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="spooler">Driver Windows/Linux (Qualquer USB ou Rede)</SelectItem>
                      <SelectItem value="escpos_tcp">ESC/POS Rede TCP 9100 (Epson · Bematech · Elgin · Daruma · Tanca)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {cfgImp.modo === "escpos_tcp" && (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <Label className="text-xs">IP da Impressora</Label>
                      <Input
                        value={cfgImp.host || "127.0.0.1"}
                        onChange={(e) => {
                          const next = salvarConfigImpressaoDiaria({ ...cfgImp, host: e.target.value });
                          setCfgImp(next);
                        }}
                        placeholder="192.168.1.50"
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Porta TCP</Label>
                      <Input
                        type="number"
                        value={cfgImp.porta || 9100}
                        onChange={(e) => {
                          const next = salvarConfigImpressaoDiaria({ ...cfgImp, porta: Number(e.target.value) });
                          setCfgImp(next);
                        }}
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Horário diário</Label>
                    <Input
                      type="time"
                      value={cfgImp.horario}
                      onChange={(e) => {
                        const next = salvarConfigImpressaoDiaria({ ...cfgImp, horario: e.target.value });
                        setCfgImp(next);
                      }}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Largura do papel térmico</Label>
                    <Select
                      value={String(cfgImp.larguraMm || 80)}
                      onValueChange={(v) => {
                        const next = salvarConfigImpressaoDiaria({ ...cfgImp, larguraMm: Number(v) });
                        setCfgImp(next);
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="80">80 mm (Padrão)</SelectItem>
                        <SelectItem value="58">58 mm (Compacta)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={handleImpressaoDiariaAgora}
                  disabled={imprimindoDiaria}
                  className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <Printer className="w-4 h-4" />
                  {imprimindoDiaria ? "Enviando..." : `Executar Impressão Diária Agora (${itens.length} pacientes)`}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Log de Impressões & Reenvio de Falhas</CardTitle>
                <CardDescription>Identifica impressões diárias, individuais e reimpressões</CardDescription>
              </CardHeader>
              <CardContent className="max-h-72 overflow-y-auto divide-y text-xs">
                {impressoes.length === 0 ? (
                  <p className="text-slate-500 py-4">Nenhuma impressão registrada ainda.</p>
                ) : (
                  impressoes.map((imp) => {
                    const itemMatch = itens.find((i) => i.paciente.id === imp.paciente_id);
                    return (
                      <div key={imp.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold flex items-center gap-1.5">
                            <span>{imp.paciente_nome}</span>
                            {imp.eh_reimpressao && (
                              <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-800">
                                REIMPRESSÃO
                              </Badge>
                            )}
                            <Badge variant={imp.status === "enviada" ? "secondary" : "destructive"} className="text-[10px]">
                              {imp.status}
                            </Badge>
                          </div>
                          <div className="text-slate-500">
                            {imp.conteudo_resumo} · {imp.usuario_nome} ·{" "}
                            {imp.created_at ? new Date(imp.created_at).toLocaleString("pt-BR") : ""}
                          </div>
                          {imp.erro && <div className="text-red-600">Erro: {imp.erro}</div>}
                        </div>
                        {itemMatch && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs gap-1 shrink-0"
                            onClick={() => handleImprimirIndividual(itemMatch)}
                          >
                            <RotateCcw className="w-3 h-3" /> Reenviar
                          </Button>
                        )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 4. HISTÓRICO & RASTREABILIDADE */}
        <TabsContent value="historico" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <History className="w-4 h-4 text-blue-600" /> Histórico Completo e Rastreabilidade ({historicoFiltrado.length})
              </CardTitle>
              <CardDescription>
                Todas as movimentações de etiquetagem, separação, inclusão, retirada, cancelamento e reimpressão
              </CardDescription>
              <div className="flex flex-wrap gap-2 pt-2">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
                  <Input
                    placeholder="Buscar por código individual (3361-0001), paciente, medicamento ou operador..."
                    value={buscaHist}
                    onChange={(e) => setBuscaHist(e.target.value)}
                    className="pl-8 h-9 text-xs"
                  />
                </div>
                <Select value={tipoHist} onValueChange={setTipoHist}>
                  <SelectTrigger className="w-[180px] h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos os tipos</SelectItem>
                    <SelectItem value="etiquetagem">Etiquetagem</SelectItem>
                    <SelectItem value="separacao">Separação</SelectItem>
                    <SelectItem value="inclusao">Inclusão (Alteração)</SelectItem>
                    <SelectItem value="retirada">Retirada (Alteração)</SelectItem>
                    <SelectItem value="reimpressao">Reimpressão</SelectItem>
                    <SelectItem value="cancelamento">Cancelamento</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="max-h-[60vh] overflow-y-auto divide-y text-xs">
              {historicoFiltrado.length === 0 ? (
                <p className="text-slate-500 py-4">Nenhuma movimentação encontrada.</p>
              ) : (
                historicoFiltrado.map((m) => (
                  <div key={m.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="outline" className="text-[10px] uppercase">{m.tipo}</Badge>
                        {m.etiqueta_codigo && (
                          <Badge variant="secondary" className="font-mono text-[10px]">{m.etiqueta_codigo}</Badge>
                        )}
                        {m.medicamento_nome && <span className="font-semibold">{m.medicamento_nome}</span>}
                        {m.paciente_nome && <span className="text-blue-600">→ {m.paciente_nome}</span>}
                        {m.horario_administracao && <span className="text-slate-500">({m.horario_administracao})</span>}
                      </div>
                      <div className="text-slate-500">
                        {m.detalhes}
                        {m.numero_lote && ` · Lote: ${m.numero_lote}`}
                        {m.data_validade && ` · Val: ${m.data_validade}`}
                      </div>
                    </div>
                    <div className="text-slate-400 shrink-0">
                      {m.usuario_nome} · {m.data_operacao} {m.hora_operacao}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

