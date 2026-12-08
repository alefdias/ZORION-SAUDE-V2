import React, { useState, useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { db } from "@/api/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  LifeBuoy,
  Search,
  Clock,
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Lock,
  UserCheck,
  Paperclip,
} from "lucide-react";
import { toast } from "sonner";
import { BaseConhecimentoTab } from "@/components/ti/BaseConhecimentoTab";
import { ManutencaoTab } from "@/components/ti/ManutencaoTab";
import { UsuariosAcessosTab } from "@/components/ti/UsuariosAcessosTab";
import { ConfiguracoesTITab } from "@/components/ti/ConfiguracoesTITab";
import { EtiquetadoraConfigTab } from "@/components/ti/EtiquetadoraConfigTab";

const STATUS_LIST = [
  "Aberto",
  "Em análise",
  "Aguardando solicitante",
  "Resolvido",
  "Fechado",
  "Reaberto",
];

const PRIORIDADE_BADGE = {
  Crítica: "bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300",
  Alta: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950 dark:text-orange-300",
  Normal: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300",
  Baixa: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
};

const STATUS_BADGE = {
  Aberto: "bg-amber-100 text-amber-800 border-amber-200",
  "Em análise": "bg-blue-100 text-blue-800 border-blue-200",
  "Aguardando solicitante": "bg-purple-100 text-purple-800 border-purple-200",
  Resolvido: "bg-emerald-100 text-emerald-800 border-emerald-200",
  Fechado: "bg-slate-200 text-slate-700 border-slate-300",
  Reaberto: "bg-rose-100 text-rose-800 border-rose-200",
};

function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function isSlaEstourado(chamado) {
  if (!chamado?.sla_prazo) return false;
  if (["Resolvido", "Fechado"].includes(chamado.status)) return false;
  return new Date(chamado.sla_prazo).getTime() < Date.now();
}

export default function TI() {
  const [user, setUser] = useState(null);
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const urlTab = params.get("tab") || "painel";

  const [activeTab, setActiveTab] = useState(urlTab);
  const [chamados, setChamados] = useState([]);
  const [auditoria, setAuditoria] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  // Filtros da fila
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("ativos");
  const [filtroPrioridade, setFiltroPrioridade] = useState("todas");

  // Filtros de auditoria
  const [auditoriaBusca, setAuditoriaBusca] = useState("");
  const [auditoriaDataInicio, setAuditoriaDataInicio] = useState("");
  const [auditoriaDataFim, setAuditoriaDataFim] = useState("");

  // Detalhe do chamado
  const [selecionado, setSelecionado] = useState(null);
  const [interacoes, setInteracoes] = useState([]);
  const [artigosKb, setArtigosKb] = useState([]);
  const [novaMensagem, setNovaMensagem] = useState("");
  const [tipoMensagem, setTipoMensagem] = useState("comentario");
  const [enviandoMsg, setEnviandoMsg] = useState(false);

  useEffect(() => {
    setActiveTab(urlTab);
  }, [urlTab]);

  const carregarDados = async () => {
    setLoading(true);
    try {
      const lista = await db.entities.ChamadoTI.list();
      const ordenados = [...(lista || [])].sort(
        (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
      );
      setChamados(ordenados);

      db.entities.BaseConhecimentoTI.list()
        .then((kbs) => setArtigosKb((kbs || []).filter((k) => !k.deleted_at)))
        .catch(() => {});

      if (selecionado) {
        const atualizado = ordenados.find((c) => c.id === selecionado.id);
        if (atualizado) setSelecionado(atualizado);
      }
    } catch (err) {
      console.error("Erro ao carregar chamados TI:", err);
    } finally {
      setLoading(false);
    }
  };

  const carregarAuditoria = async () => {
    try {
      const logs = await db.entities.Auditoria.list();
      const ordenados = [...(logs || [])].sort(
        (a, b) => new Date(b.data_hora || b.created_at || 0) - new Date(a.data_hora || a.created_at || 0)
      );
      setAuditoria(ordenados);
    } catch {
      setAuditoria([]);
    }
  };

  useEffect(() => {
    try {
      const raw =
        localStorage.getItem("pharma_user") ||
        localStorage.getItem("zorion_current_user");
      if (raw) setUser(JSON.parse(raw));
    } catch {
      // ignore
    }
    carregarDados();
    const timer = setInterval(() => {
      carregarDados();
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (activeTab === "auditoria") {
      carregarAuditoria();
      const timer = setInterval(carregarAuditoria, 15000);
      return () => clearInterval(timer);
    }
  }, [activeTab]);

  const carregarInteracoes = async (chamadoId) => {
    try {
      const todas = await db.entities.ChamadoTIInteracao.filter({ chamado_id: chamadoId });
      const ordenadas = [...(todas || [])].sort(
        (a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0)
      );
      setInteracoes(ordenadas);
    } catch {
      setInteracoes([]);
    }
  };

  const selecionarChamado = (chamado) => {
    setSelecionado(chamado);
    carregarInteracoes(chamado.id);
  };

  const alterarStatus = async (chamado, novoStatus) => {
    if (!chamado || chamado.status === novoStatus) return;
    try {
      const now = new Date().toISOString();
      const patch = { status: novoStatus, updated_at: now };
      if (novoStatus === "Resolvido") patch.resolvido_em = now;
      if (novoStatus === "Fechado") patch.fechado_em = now;

      await db.entities.ChamadoTI.update(chamado.id, patch);
      await db.entities.ChamadoTIInteracao.create({
        chamado_id: chamado.id,
        autor_id: user?.id || "",
        autor_nome: user?.full_name || "TI",
        tipo: "status",
        mensagem: `Status alterado de "${chamado.status}" para "${novoStatus}".`,
        status_anterior: chamado.status,
        status_novo: novoStatus,
        created_at: now,
      });

      try {
        await db.entities.NotificacaoFarmacia.create({
          titulo: `Chamado ${chamado.numero}: ${novoStatus}`,
          mensagem: `Seu chamado "${chamado.titulo}" agora está como ${novoStatus}.`,
          tipo: "chamado_ti_status",
          lida: false,
          modulo: chamado.modulo_origem || "ti",
          created_at: now,
        });
      } catch {
        // best effort
      }

      toast.success(`Status atualizado para ${novoStatus}`);
      await carregarDados();
      await carregarInteracoes(chamado.id);
    } catch (err) {
      console.error(err);
      toast.error("Erro ao atualizar status do chamado.");
    }
  };

  const assumirChamado = async (chamado) => {
    try {
      const now = new Date().toISOString();
      const respNome = user?.full_name || "Técnico TI";
      const respId = user?.id || "";
      await db.entities.ChamadoTI.update(chamado.id, {
        responsavel_id: respId,
        responsavel_nome: respNome,
        status: chamado.status === "Aberto" ? "Em análise" : chamado.status,
        updated_at: now,
      });
      await db.entities.ChamadoTIInteracao.create({
        chamado_id: chamado.id,
        autor_id: respId,
        autor_nome: respNome,
        tipo: "atribuicao",
        mensagem: `Chamado assumido por ${respNome}.`,
        status_anterior: chamado.status,
        status_novo: chamado.status === "Aberto" ? "Em análise" : chamado.status,
        created_at: now,
      });
      toast.success("Chamado atribuído a você.");
      await carregarDados();
      await carregarInteracoes(chamado.id);
    } catch {
      toast.error("Erro ao assumir chamado.");
    }
  };

  const vincularArtigoNoChamado = async (artigoId) => {
    const art = artigosKb.find((a) => a.id === artigoId);
    if (!art || !selecionado) return;
    const texto = `📘 Artigo da Base de Conhecimento: ${art.titulo}\n\n${art.conteudo}`;
    setTipoMensagem("comentario");
    setNovaMensagem((prev) => (prev.trim() ? `${prev}\n\n${texto}` : texto));
    try {
      await db.entities.ChamadoTI.update(selecionado.id, {
        artigo_kb_id: art.id,
        updated_at: new Date().toISOString(),
      });
      setSelecionado((prev) => (prev ? { ...prev, artigo_kb_id: art.id } : prev));
      toast.success(`Artigo "${art.titulo}" vinculado e inserido na resposta.`);
    } catch {
      // mantém o texto inserido mesmo se o vínculo falhar
    }
  };

  const enviarInteracao = async (e) => {
    e.preventDefault();
    if (!selecionado || !novaMensagem.trim()) return;
    setEnviandoMsg(true);
    try {
      const now = new Date().toISOString();
      await db.entities.ChamadoTIInteracao.create({
        chamado_id: selecionado.id,
        autor_id: user?.id || "",
        autor_nome: user?.full_name || "TI",
        tipo: tipoMensagem,
        mensagem: novaMensagem.trim(),
        status_anterior: selecionado.status,
        status_novo: selecionado.status,
        created_at: now,
      });
      await db.entities.ChamadoTI.update(selecionado.id, { updated_at: now });

      if (tipoMensagem === "comentario") {
        try {
          await db.entities.NotificacaoFarmacia.create({
            titulo: `Nova resposta no chamado ${selecionado.numero}`,
            mensagem: `${user?.full_name || "TI"}: ${novaMensagem.trim().slice(0, 100)}`,
            tipo: "chamado_ti_resposta",
            lida: false,
            modulo: selecionado.modulo_origem || "ti",
            created_at: now,
          });
        } catch {
          // best effort
        }
      }

      setNovaMensagem("");
      await carregarInteracoes(selecionado.id);
      toast.success(tipoMensagem === "nota_interna" ? "Nota interna adicionada." : "Comentário enviado.");
    } catch {
      toast.error("Erro ao enviar interação.");
    } finally {
      setEnviandoMsg(false);
    }
  };

  // Métricas do Painel
  const metricas = useMemo(() => {
    const abertos = chamados.filter((c) => !["Resolvido", "Fechado"].includes(c.status));
    const slaVencido = abertos.filter(isSlaEstourado);
    const criticos = abertos.filter((c) => ["Crítica", "Alta"].includes(c.prioridade));
    const hojeStr = new Date().toISOString().slice(0, 10);
    const resolvidosHoje = chamados.filter(
      (c) => c.resolvido_em && c.resolvido_em.slice(0, 10) === hojeStr
    );

    const porModulo = {};
    const porCategoria = {};
    abertos.forEach((c) => {
      const m = c.modulo_origem || "Geral";
      const cat = c.categoria || "Outros";
      porModulo[m] = (porModulo[m] || 0) + 1;
      porCategoria[cat] = (porCategoria[cat] || 0) + 1;
    });

    return { abertos, slaVencido, criticos, resolvidosHoje, porModulo, porCategoria };
  }, [chamados]);

  const chamadosFiltrados = useMemo(() => {
    return chamados.filter((c) => {
      if (filtroStatus === "ativos" && ["Resolvido", "Fechado"].includes(c.status)) return false;
      if (filtroStatus !== "ativos" && filtroStatus !== "todos" && c.status !== filtroStatus) return false;
      if (filtroPrioridade !== "todas" && c.prioridade !== filtroPrioridade) return false;
      if (busca.trim()) {
        const q = busca.toLowerCase();
        const match =
          (c.numero || "").toLowerCase().includes(q) ||
          (c.titulo || "").toLowerCase().includes(q) ||
          (c.solicitante_nome || "").toLowerCase().includes(q) ||
          (c.modulo_origem || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [chamados, filtroStatus, filtroPrioridade, busca]);

  const auditoriaFiltrada = useMemo(() => {
    return auditoria.filter((log) => {
      const dataStr = (log.data_hora || log.created_at || "").slice(0, 10);
      if (auditoriaDataInicio && dataStr < auditoriaDataInicio) return false;
      if (auditoriaDataFim && dataStr > auditoriaDataFim) return false;
      if (auditoriaBusca.trim()) {
        const q = auditoriaBusca.toLowerCase();
        const match =
          (log.acao || "").toLowerCase().includes(q) ||
          (log.entidade || "").toLowerCase().includes(q) ||
          (log.usuario || "").toLowerCase().includes(q) ||
          (log.detalhes || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [auditoria, auditoriaDataInicio, auditoriaDataFim, auditoriaBusca]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <LifeBuoy className="w-6 h-6 text-blue-600" />
            Console de TI & Central de Chamados
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Atendimento aos módulos, diagnóstico, manutenção e auditoria do Zorion
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        {/* PAINEL TI */}
        <TabsContent value="painel" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Chamados Abertos</CardDescription>
                <CardTitle className="text-2xl">{metricas.abertos.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">Em atendimento ou aguardando</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1 text-red-600">
                  <Clock className="w-3.5 h-3.5" /> SLA Estourado
                </CardDescription>
                <CardTitle className="text-2xl text-red-600">{metricas.slaVencido.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">Prazo ultrapassado</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1 text-orange-600">
                  <AlertTriangle className="w-3.5 h-3.5" /> Alta / Crítica
                </CardDescription>
                <CardTitle className="text-2xl text-orange-600">{metricas.criticos.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">Prioridade elevada</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1 text-emerald-600">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Resolvidos Hoje
                </CardDescription>
                <CardTitle className="text-2xl text-emerald-600">{metricas.resolvidosHoje.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">Concluídos no dia</CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Chamados Abertos por Módulo</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {Object.keys(metricas.porModulo).length === 0 ? (
                  <p className="text-sm text-slate-500">Nenhum chamado aberto no momento.</p>
                ) : (
                  Object.entries(metricas.porModulo).map(([mod, qtd]) => (
                    <div key={mod} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
                      <span className="font-medium">{mod}</span>
                      <Badge variant="secondary">{qtd}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Chamados Abertos por Categoria</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {Object.keys(metricas.porCategoria).length === 0 ? (
                  <p className="text-sm text-slate-500">Nenhum chamado aberto no momento.</p>
                ) : (
                  Object.entries(metricas.porCategoria).map(([cat, qtd]) => (
                    <div key={cat} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
                      <span className="font-medium">{cat}</span>
                      <Badge variant="secondary">{qtd}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* CHAMADOS */}
        <TabsContent value="chamados" className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
              <Input
                placeholder="Buscar por número, assunto, solicitante ou módulo..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-8"
              />
            </div>
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ativos">Ativos (não fechados)</SelectItem>
                <SelectItem value="todos">Todos os status</SelectItem>
                {STATUS_LIST.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filtroPrioridade} onValueChange={setFiltroPrioridade}>
              <SelectTrigger className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas prioridades</SelectItem>
                <SelectItem value="Crítica">Crítica</SelectItem>
                <SelectItem value="Alta">Alta</SelectItem>
                <SelectItem value="Normal">Normal</SelectItem>
                <SelectItem value="Baixa">Baixa</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Lista */}
            <div className="lg:col-span-5 space-y-2 max-h-[65vh] overflow-y-auto pr-1">
              {loading ? (
                <Card><CardContent className="p-6 text-sm text-slate-500">Carregando chamados...</CardContent></Card>
              ) : chamadosFiltrados.length === 0 ? (
                <Card><CardContent className="p-6 text-sm text-slate-500">Nenhum chamado encontrado.</CardContent></Card>
              ) : (
                chamadosFiltrados.map((c) => (
                  <Card
                    key={c.id}
                    onClick={() => selecionarChamado(c)}
                    className={`cursor-pointer transition-colors hover:border-blue-400 ${
                      selecionado?.id === c.id ? "border-blue-600 ring-1 ring-blue-600/30" : ""
                    }`}
                  >
                    <CardContent className="p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-slate-500">{c.numero}</span>
                        <div className="flex items-center gap-1">
                          {isSlaEstourado(c) && (
                            <Badge variant="destructive" className="text-[10px] px-1.5 py-0">SLA</Badge>
                          )}
                          <Badge variant="outline" className={`text-[10px] ${PRIORIDADE_BADGE[c.prioridade] || ""}`}>
                            {c.prioridade}
                          </Badge>
                          <Badge variant="outline" className={`text-[10px] ${STATUS_BADGE[c.status] || ""}`}>
                            {c.status}
                          </Badge>
                        </div>
                      </div>
                      <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 line-clamp-1">
                        {c.titulo}
                      </p>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>{c.modulo_origem} · {c.solicitante_nome}</span>
                        <span>{formatDateTime(c.created_at)}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>

            {/* Detalhes */}
            <div className="lg:col-span-7">
              {!selecionado ? (
                <Card>
                  <CardContent className="p-10 text-center text-sm text-slate-500">
                    Selecione um chamado na lista ao lado para ver detalhes, alterar status e responder.
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader className="pb-3 border-b">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                          <span className="font-mono font-bold">{selecionado.numero}</span>
                          <span>·</span>
                          <span>{selecionado.categoria}</span>
                          <span>·</span>
                          <span>Módulo: <strong>{selecionado.modulo_origem}</strong></span>
                        </div>
                        <CardTitle className="text-lg">{selecionado.titulo}</CardTitle>
                        <CardDescription className="mt-1">
                          Aberto por <strong>{selecionado.solicitante_nome}</strong> em {formatDateTime(selecionado.created_at)}
                          {selecionado.responsavel_nome && (
                            <> · Responsável: <strong>{selecionado.responsavel_nome}</strong></>
                          )}
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        {!selecionado.responsavel_nome && (
                          <Button size="sm" variant="outline" onClick={() => assumirChamado(selecionado)} className="gap-1">
                            <UserCheck className="w-3.5 h-3.5" /> Assumir
                          </Button>
                        )}
                        <Select
                          value={selecionado.status}
                          onValueChange={(val) => alterarStatus(selecionado, val)}
                        >
                          <SelectTrigger className="w-[185px] h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_LIST.map((s) => (
                              <SelectItem key={s} value={s}>{s}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-4 space-y-4">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 text-sm whitespace-pre-wrap">
                      {selecionado.descricao}
                    </div>

                    {selecionado.contexto_label && (
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        <strong>Contexto ({selecionado.contexto_tipo}):</strong> {selecionado.contexto_label}
                      </div>
                    )}

                    {selecionado.anexo_data && (
                      <div className="space-y-1">
                        <div className="text-xs font-medium flex items-center gap-1 text-slate-500">
                          <Paperclip className="w-3.5 h-3.5" /> Anexo: {selecionado.anexo_nome}
                        </div>
                        {selecionado.anexo_data.startsWith("data:image") && (
                          <img
                            src={selecionado.anexo_data}
                            alt={selecionado.anexo_nome}
                            className="max-h-48 rounded border"
                          />
                        )}
                      </div>
                    )}

                    {/* Timeline */}
                    <div className="space-y-2 pt-2 border-t">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Histórico e Interações
                      </h4>
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {interacoes.map((it) => (
                          <div
                            key={it.id}
                            className={`p-2.5 rounded-lg text-xs border ${
                              it.tipo === "nota_interna"
                                ? "bg-amber-50/70 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900"
                                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                                {it.tipo === "nota_interna" && <Lock className="w-3 h-3 text-amber-600" />}
                                {it.autor_nome}
                                {it.tipo === "nota_interna" && " (Nota interna)"}
                              </span>
                              <span>{formatDateTime(it.created_at)}</span>
                            </div>
                            <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{it.mensagem}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Nova interação */}
                    <form onSubmit={enviarInteracao} className="space-y-2 pt-2 border-t">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={tipoMensagem === "comentario" ? "default" : "outline"}
                            onClick={() => setTipoMensagem("comentario")}
                            className="h-7 text-xs gap-1"
                          >
                            <MessageSquare className="w-3 h-3" /> Comentário público
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={tipoMensagem === "nota_interna" ? "default" : "outline"}
                            onClick={() => setTipoMensagem("nota_interna")}
                            className="h-7 text-xs gap-1"
                          >
                            <Lock className="w-3 h-3" /> Nota interna (só TI)
                          </Button>
                        </div>
                        {artigosKb.length > 0 && (
                          <Select onValueChange={vincularArtigoNoChamado}>
                            <SelectTrigger className="w-[230px] h-7 text-xs">
                              <SelectValue placeholder="Inserir artigo da Base (KB)..." />
                            </SelectTrigger>
                            <SelectContent>
                              {artigosKb.map((art) => (
                                <SelectItem key={art.id} value={art.id} className="text-xs">
                                  [{art.modulo || "Geral"}] {art.titulo}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                      <Textarea
                        placeholder={
                          tipoMensagem === "nota_interna"
                            ? "Escreva uma nota interna visível apenas para a equipe de TI..."
                            : "Escreva uma resposta para o solicitante..."
                        }
                        value={novaMensagem}
                        onChange={(e) => setNovaMensagem(e.target.value)}
                        rows={2}
                      />
                      <div className="flex justify-end">
                        <Button type="submit" size="sm" disabled={enviandoMsg || !novaMensagem.trim()}>
                          {enviandoMsg ? "Enviando..." : "Enviar"}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        {/* AUDITORIA & LOGS */}
        <TabsContent value="auditoria" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Auditoria do Sistema ({auditoriaFiltrada.length} registros)</CardTitle>
              <CardDescription>Ações registradas automaticamente pelas entidades do Zorion (atualização automática)</CardDescription>
              <div className="flex flex-wrap gap-2 pt-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
                  <Input
                    placeholder="Buscar por ação, entidade, usuário ou detalhe..."
                    value={auditoriaBusca}
                    onChange={(e) => setAuditoriaBusca(e.target.value)}
                    className="pl-8 h-9 text-xs"
                  />
                </div>
                <Input
                  type="date"
                  value={auditoriaDataInicio}
                  onChange={(e) => setAuditoriaDataInicio(e.target.value)}
                  className="w-[150px] h-9 text-xs"
                  title="Data inicial"
                />
                <Input
                  type="date"
                  value={auditoriaDataFim}
                  onChange={(e) => setAuditoriaDataFim(e.target.value)}
                  className="w-[150px] h-9 text-xs"
                  title="Data final"
                />
                {(auditoriaBusca || auditoriaDataInicio || auditoriaDataFim) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setAuditoriaBusca("");
                      setAuditoriaDataInicio("");
                      setAuditoriaDataFim("");
                    }}
                    className="h-9 text-xs"
                  >
                    Limpar
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="max-h-[60vh] overflow-y-auto">
              {auditoriaFiltrada.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhum registro de auditoria encontrado.</p>
              ) : (
                <div className="divide-y text-xs">
                  {auditoriaFiltrada.map((log) => (
                    <div key={log.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div>
                        <span className="font-semibold">{log.acao}</span> ·{" "}
                        <span className="text-blue-600">{log.entidade}</span>{" "}
                        {log.entidade_id && <span className="text-slate-400">({log.entidade_id})</span>}
                        <p className="text-slate-500 truncate max-w-2xl">{log.detalhes}</p>
                      </div>
                      <div className="text-slate-400 shrink-0">
                        {log.usuario} · {formatDateTime(log.data_hora || log.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* BASE DE CONHECIMENTO */}
        <TabsContent value="kb">
          <BaseConhecimentoTab user={user} />
        </TabsContent>

        {/* MANUTENÇÃO DO SISTEMA */}
        <TabsContent value="manutencao">
          <ManutencaoTab />
        </TabsContent>

        {/* USUÁRIOS & ACESSOS */}
        <TabsContent value="usuarios">
          <UsuariosAcessosTab />
        </TabsContent>

        {/* CONFIGURAÇÕES TI */}
        <TabsContent value="config">
          <ConfiguracoesTITab />
        </TabsContent>

        {/* ETIQUETADORA — LAYOUTS DO TXT */}
        <TabsContent value="etiquetadora">
          <EtiquetadoraConfigTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

