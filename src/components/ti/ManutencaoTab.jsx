import React, { useState, useEffect } from "react";
import { db } from "@/api/db";
import {
  testarConexaoPostgres,
  testarTrackerHL7,
  executarChecagemIntegridade,
  recalcularEstoquePorLotes,
  consolidarDuplicadosAnvisa,
  reatribuirLeitoPaciente,
  corrigirPrescricoesVencidas,
  executarMonitoramentoAutomatico,
  exportarTabelaJSON,
  limparAuditoriaAntiga,
  carregarAvisoGlobal,
  salvarAvisoGlobal,
  AVISO_GLOBAL_PADRAO,
} from "@/api/tiService";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Database,
  Printer,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Download,
  Trash2,
  Megaphone,
  Wrench,
  Activity,
  History,
} from "lucide-react";
import { toast } from "sonner";

const TABELAS_EXPORT = [
  "Medicamento",
  "Lote",
  "Entrada",
  "Saida",
  "Paciente",
  "PrescricaoPaciente",
  "Usuario",
  "ChamadoTI",
  "Auditoria",
];

export function ManutencaoTab() {
  const [pgStatus, setPgStatus] = useState(null);
  const [pgLoading, setPgLoading] = useState(false);

  const [hl7Status, setHl7Status] = useState(null);
  const [hl7Loading, setHl7Loading] = useState(false);

  const [integridade, setIntegridade] = useState(null);
  const [intLoading, setIntLoading] = useState(false);
  const [recalcLoading, setRecalcLoading] = useState(false);

  const [tabelaExport, setTabelaExport] = useState("Medicamento");
  const [exportLoading, setExportLoading] = useState(false);
  const [diasRetencao, setDiasRetencao] = useState(90);
  const [limpandoLogs, setLimpandoLogs] = useState(false);

  const [aviso, setAviso] = useState(AVISO_GLOBAL_PADRAO);
  const [salvandoAviso, setSalvandoAviso] = useState(false);

  const [logsTI, setLogsTI] = useState([]);
  const [pacientes, setPacientes] = useState([]);
  const [alas, setAlas] = useState([]);
  const [pacId, setPacId] = useState("");
  const [novaAlaId, setNovaAlaId] = useState("");
  const [novoLeito, setNovoLeito] = useState("");
  const [corrigindoLeito, setCorrigindoLeito] = useState(false);
  const [corrigindoPresc, setCorrigindoPresc] = useState(false);
  const [rodandoMonitor, setRodandoMonitor] = useState(false);
  const [consolidandoChave, setConsolidandoChave] = useState("");

  const carregarLogsTI = async () => {
    try {
      const lista = await db.entities.TILogOperacao.list();
      setLogsTI(
        [...(lista || [])]
          .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
          .slice(0, 30)
      );
    } catch {
      setLogsTI([]);
    }
  };

  useEffect(() => {
    carregarAvisoGlobal().then(setAviso).catch(() => {});
    carregarLogsTI();
    db.entities.Paciente.list()
      .then((list) => setPacientes((list || []).filter((p) => String(p.status || "Ativo") === "Ativo")))
      .catch(() => {});
    db.entities.Ala.list()
      .then((list) => setAlas(list || []))
      .catch(() => {});
  }, []);

  const handleTestarPg = async () => {
    setPgLoading(true);
    const res = await testarConexaoPostgres();
    setPgStatus(res);
    setPgLoading(false);
    if (res.ok) toast.success(`PostgreSQL OK (${res.latenciaMs} ms)`);
    else toast.error("Falha na conexão PostgreSQL");
    carregarLogsTI();
  };

  const handleTestarHL7 = async () => {
    setHl7Loading(true);
    const res = await testarTrackerHL7();
    setHl7Status(res);
    setHl7Loading(false);
    if (res.ok) toast.success(`Tracker HL7 respondeu (${res.latenciaMs} ms)`);
    else toast.error("Tracker HL7 não respondeu");
    carregarLogsTI();
  };

  const handleIntegridade = async () => {
    setIntLoading(true);
    try {
      const res = await executarChecagemIntegridade();
      setIntegridade(res);
      toast.success(`Integridade verificada em ${res.duracaoMs} ms.`);
      carregarLogsTI();
    } catch (err) {
      toast.error("Erro na checagem: " + (err?.message || err));
    } finally {
      setIntLoading(false);
    }
  };

  const handleRecalcularEstoque = async () => {
    if (!integridade?.divergencias?.length) return;
    const ok = window.confirm(
      `Recalcular estoque_atual de ${integridade.divergencias.length} medicamento(s) com base na soma dos lotes? Esta ação será registrada na Auditoria.`
    );
    if (!ok) return;
    setRecalcLoading(true);
    try {
      const res = await recalcularEstoquePorLotes(integridade.divergencias);
      toast.success(`${res.corrigidos} medicamento(s) recalculados com sucesso.`);
      await handleIntegridade();
    } catch (err) {
      toast.error("Erro ao recalcular estoque: " + (err?.message || err));
    } finally {
      setRecalcLoading(false);
    }
  };

  const handleConsolidarDuplicado = async (dup) => {
    const ok = window.confirm(
      `Consolidar ${dup.quantidade} cadastros duplicados de "${dup.nome} ${dup.concentracao || ""}" em um único registro e unificar seus lotes? Ação auditada.`
    );
    if (!ok) return;
    setConsolidandoChave(dup.chave);
    try {
      const res = await consolidarDuplicadosAnvisa(dup);
      toast.success(`${res.consolidados} cadastro(s) duplicado(s) consolidado(s)!`);
      await handleIntegridade();
    } catch (err) {
      toast.error("Erro ao consolidar: " + (err?.message || err));
    } finally {
      setConsolidandoChave("");
    }
  };

  const handleReatribuirLeito = async (e) => {
    e.preventDefault();
    if (!pacId || !novaAlaId) {
      toast.error("Selecione o paciente e a nova ala.");
      return;
    }
    const alaObj = alas.find((a) => a.id === novaAlaId);
    setCorrigindoLeito(true);
    try {
      await reatribuirLeitoPaciente({
        pacienteId: pacId,
        alaId: novaAlaId,
        alaNome: alaObj?.nome || "",
        leito: novoLeito,
      });
      toast.success("Ala/leito do paciente atualizado com auditoria.");
      setNovoLeito("");
      carregarLogsTI();
    } catch (err) {
      toast.error("Erro ao atualizar leito: " + (err?.message || err));
    } finally {
      setCorrigindoLeito(false);
    }
  };

  const handleCorrigirPrescricoes = async () => {
    if (!window.confirm("Encerrar todas as prescrições ainda 'Ativa' cuja data final já passou?")) return;
    setCorrigindoPresc(true);
    try {
      const qtd = await corrigirPrescricoesVencidas();
      toast.success(
        qtd > 0
          ? `${qtd} prescrição(ões) vencida(s) regularizada(s).`
          : "Nenhuma prescrição inconsistente encontrada."
      );
      carregarLogsTI();
    } catch (err) {
      toast.error("Erro ao corrigir prescrições: " + (err?.message || err));
    } finally {
      setCorrigindoPresc(false);
    }
  };

  const handleMonitoramento = async () => {
    setRodandoMonitor(true);
    try {
      const res = await executarMonitoramentoAutomatico();
      setPgStatus(res.pg);
      setIntegridade(res.integ);
      if (res.criados.length > 0) {
        toast.warning(`${res.criados.length} alerta(s) automático(s) aberto(s) na fila de chamados!`);
      } else {
        toast.success("Sistema saudável — nenhum chamado automático necessário.");
      }
      carregarLogsTI();
    } catch (err) {
      toast.error("Erro no monitoramento: " + (err?.message || err));
    } finally {
      setRodandoMonitor(false);
    }
  };

  const handleExportar = async () => {
    setExportLoading(true);
    try {
      const total = await exportarTabelaJSON(tabelaExport);
      toast.success(`Exportados ${total} registros de ${tabelaExport}.`);
      carregarLogsTI();
    } catch (err) {
      toast.error("Erro ao exportar: " + (err?.message || err));
    } finally {
      setExportLoading(false);
    }
  };

  const handleLimparLogs = async () => {
    const dias = Math.max(7, Number(diasRetencao) || 90);
    const ok1 = window.confirm(
      `Remover registros da tabela Auditoria mais antigos que ${dias} dias?`
    );
    if (!ok1) return;
    const ok2 = window.confirm(
      `CONFIRMAÇÃO FINAL: Esta limpeza de auditoria (> ${dias} dias) é irreversível. Deseja prosseguir?`
    );
    if (!ok2) return;
    setLimpandoLogs(true);
    try {
      const removidos = await limparAuditoriaAntiga(dias);
      toast.success(`${removidos} registro(s) antigos removidos da Auditoria.`);
      carregarLogsTI();
    } catch (err) {
      toast.error("Erro na limpeza: " + (err?.message || err));
    } finally {
      setLimpandoLogs(false);
    }
  };

  const handleSalvarAviso = async (e) => {
    e.preventDefault();
    setSalvandoAviso(true);
    try {
      const salvo = await salvarAvisoGlobal(aviso);
      setAviso(salvo);
      toast.success(
        salvo.ativo
          ? "Aviso global publicado em todos os módulos!"
          : "Aviso global desativado."
      );
      carregarLogsTI();
    } catch (err) {
      toast.error("Erro ao salvar aviso: " + (err?.message || err));
    } finally {
      setSalvandoAviso(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* A. Diagnóstico rápido */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-600" /> Conexão PostgreSQL
            </CardTitle>
            <CardDescription>Testa latência, versão e acesso ao servidor de banco</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button size="sm" onClick={handleTestarPg} disabled={pgLoading} className="gap-1.5">
              <Activity className="w-4 h-4" />
              {pgLoading ? "Testando..." : "Testar PostgreSQL"}
            </Button>
            {pgStatus && (
              <div
                className={`p-3 rounded-lg text-xs border ${
                  pgStatus.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"
                    : "bg-red-50 border-red-200 text-red-900 dark:bg-red-950/30 dark:text-red-200"
                }`}
              >
                {pgStatus.ok ? (
                  <div className="space-y-1">
                    <div className="font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Online · {pgStatus.latenciaMs} ms
                    </div>
                    <div>Servidor: <strong>{pgStatus.ip}</strong> · Banco: <strong>{pgStatus.banco}</strong></div>
                    <div className="opacity-80">{pgStatus.versao}</div>
                  </div>
                ) : (
                  <div>Erro: {pgStatus.erro}</div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Printer className="w-4 h-4 text-blue-600" /> Tracker HL7 / Etiquetadora
            </CardTitle>
            <CardDescription>Envia ping TCP HL7 para validar comunicação com a impressora</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button size="sm" variant="outline" onClick={handleTestarHL7} disabled={hl7Loading} className="gap-1.5">
              <Printer className="w-4 h-4" />
              {hl7Loading ? "Testando..." : "Testar Tracker HL7"}
            </Button>
            {hl7Status && (
              <div
                className={`p-3 rounded-lg text-xs border ${
                  hl7Status.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"
                    : "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
                }`}
              >
                <div>
                  Destino: <strong>{hl7Status.host}:{hl7Status.porta}</strong> ({hl7Status.latenciaMs} ms)
                </div>
                <div className="mt-1">{hl7Status.ok ? `Resposta: ${hl7Status.resposta}` : `Falha: ${hl7Status.erro}`}</div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* B. Integridade & Correção auditada */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-blue-600" /> Integridade de Dados & Correções Auditadas
            </CardTitle>
            <CardDescription>
              Contagem por tabela, estoque negativo, divergência entre estoque e soma de lotes, e duplicados ANVISA
            </CardDescription>
          </div>
          <Button size="sm" onClick={handleIntegridade} disabled={intLoading} className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white">
            <Wrench className="w-4 h-4" />
            {intLoading ? "Analisando..." : "Executar Checagem"}
          </Button>
        </CardHeader>
        {integridade && (
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
              {integridade.contagens.map((c) => (
                <div key={c.tabela} className="p-2 rounded-lg border bg-slate-50 dark:bg-slate-900/50 text-center">
                  <div className="text-[10px] text-slate-500 truncate">{c.tabela}</div>
                  <div className="text-sm font-bold">{c.total ?? "—"}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Estoque Negativo</span>
                  <Badge variant={integridade.estoqueNegativo.length ? "destructive" : "secondary"}>
                    {integridade.estoqueNegativo.length}
                  </Badge>
                </div>
                {integridade.estoqueNegativo.length === 0 ? (
                  <p className="text-xs text-emerald-600">Nenhum saldo negativo encontrado.</p>
                ) : (
                  <div className="max-h-32 overflow-y-auto space-y-1 text-xs">
                    {integridade.estoqueNegativo.slice(0, 15).map((n) => (
                      <div key={`${n.tipo}-${n.id}`} className="text-red-700 dark:text-red-300">
                        [{n.tipo}] {n.nome}: central {n.estoque_atual} / sat {n.estoque_satelite}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-lg border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Estoque ≠ Soma dos Lotes</span>
                  <Badge variant={integridade.divergencias.length ? "destructive" : "secondary"}>
                    {integridade.divergencias.length}
                  </Badge>
                </div>
                {integridade.divergencias.length === 0 ? (
                  <p className="text-xs text-emerald-600">Todos os estoques batem com os lotes.</p>
                ) : (
                  <>
                    <div className="max-h-24 overflow-y-auto space-y-1 text-xs">
                      {integridade.divergencias.slice(0, 10).map((d) => (
                        <div key={d.id}>
                          <strong>{d.nome}</strong>: atual {d.estoque_atual} → lotes {d.soma_lotes}
                        </div>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleRecalcularEstoque}
                      disabled={recalcLoading}
                      className="w-full h-7 text-xs gap-1"
                    >
                      <Wrench className="w-3 h-3" />
                      {recalcLoading ? "Recalculando..." : "Recalcular pelos lotes"}
                    </Button>
                  </>
                )}
              </div>

              <div className="p-3 rounded-lg border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Duplicados (ANVISA)</span>
                  <Badge variant={integridade.duplicados.length ? "outline" : "secondary"}>
                    {integridade.duplicados.length}
                  </Badge>
                </div>
                {integridade.duplicados.length === 0 ? (
                  <p className="text-xs text-emerald-600">Nenhum grupo duplicado detectado.</p>
                ) : (
                  <div className="max-h-32 overflow-y-auto space-y-1.5 text-xs">
                    {integridade.duplicados.slice(0, 12).map((dup) => (
                      <div key={dup.chave} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          <strong>{dup.nome}</strong> {dup.concentracao} ({dup.quantidade})
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={consolidandoChave === dup.chave}
                          onClick={() => handleConsolidarDuplicado(dup)}
                          className="h-6 px-2 text-[10px] shrink-0"
                        >
                          {consolidandoChave === dup.chave ? "..." : "Consolidar"}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* B2. Correções Clínicas & Monitoramento Automático */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-600" /> Reatribuir Leito / Ala (Auditado)
            </CardTitle>
            <CardDescription>Correção administrativa de ala/leito de paciente internado</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleReatribuirLeito} className="space-y-2.5">
              <Select value={pacId} onValueChange={setPacId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Selecione o paciente internado..." />
                </SelectTrigger>
                <SelectContent>
                  {pacientes.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.nome} ({p.alaNome || "Sem ala"} · Leito {p.leito || "—"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="grid grid-cols-2 gap-2">
                <Select value={novaAlaId} onValueChange={setNovaAlaId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Nova Ala..." />
                  </SelectTrigger>
                  <SelectContent>
                    {alas.map((a) => (
                      <SelectItem key={a.id} value={a.id} className="text-xs">{a.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  placeholder="Novo leito (ex: 08)"
                  value={novoLeito}
                  onChange={(e) => setNovoLeito(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <Button type="submit" size="sm" variant="outline" disabled={corrigindoLeito} className="gap-1.5">
                {corrigindoLeito ? "Salvando..." : "Atualizar Leito/Ala"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600" /> Prescrições & Alertas Automáticos
            </CardTitle>
            <CardDescription>
              Regularize prescrições vencidas ou rode o monitor que abre chamados sozinho em caso de falha
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={handleCorrigirPrescricoes} disabled={corrigindoPresc}>
                {corrigindoPresc ? "Verificando..." : "Encerrar Prescrições Vencidas"}
              </Button>
              <Button
                size="sm"
                onClick={handleMonitoramento}
                disabled={rodandoMonitor}
                className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
              >
                <Activity className="w-4 h-4" />
                {rodandoMonitor ? "Monitorando..." : "Executar Monitor Automático"}
              </Button>
            </div>
            <p className="text-xs text-slate-500">
              O Monitor Automático testa o PostgreSQL (&gt;800ms), saldo negativo e divergência de lotes; encontrando anomalia, abre um chamado automático na fila da TI sem duplicar chamados já abertos.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* C. Exportação & Retenção + D. Aviso Global */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Download className="w-4 h-4 text-blue-600" /> Exportação & Limpeza de Logs
            </CardTitle>
            <CardDescription>Exporte tabelas em JSON para backup ou aplique política de retenção na Auditoria</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1">
                <Label className="text-xs">Tabela para exportar (JSON)</Label>
                <Select value={tabelaExport} onValueChange={setTabelaExport}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TABELAS_EXPORT.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button size="sm" variant="outline" onClick={handleExportar} disabled={exportLoading} className="h-9 gap-1.5">
                <Download className="w-3.5 h-3.5" />
                {exportLoading ? "Exportando..." : "Exportar JSON"}
              </Button>
            </div>

            <div className="pt-3 border-t flex items-end gap-2">
              <div className="flex-1 space-y-1">
                <Label className="text-xs">Limpar Auditoria com mais de (dias)</Label>
                <Input
                  type="number"
                  min={7}
                  max={3650}
                  value={diasRetencao}
                  onChange={(e) => setDiasRetencao(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <Button
                size="sm"
                variant="destructive"
                onClick={handleLimparLogs}
                disabled={limpandoLogs}
                className="h-9 gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {limpandoLogs ? "Limpando..." : "Limpar Antigos"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-600" /> Aviso Global & Modo Manutenção
            </CardTitle>
            <CardDescription>
              Exibe um banner em todos os módulos e pode bloquear gravações durante janelas de manutenção
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSalvarAviso} className="space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-semibold">Exibir banner global em todos os módulos</span>
                <input
                  type="checkbox"
                  checked={Boolean(aviso.ativo)}
                  onChange={(e) => setAviso((p) => ({ ...p, ativo: e.target.checked }))}
                  className="h-4 w-4 accent-blue-600 rounded"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                  Ativar modo somente leitura (bloqueia gravações fora da TI)
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(aviso.somenteLeitura)}
                  onChange={(e) => setAviso((p) => ({ ...p, somenteLeitura: e.target.checked }))}
                  className="h-4 w-4 accent-red-600 rounded"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="Título do aviso"
                  value={aviso.titulo}
                  onChange={(e) => setAviso((p) => ({ ...p, titulo: e.target.value }))}
                  className="h-8 text-xs"
                />
                <Select value={aviso.nivel} onValueChange={(v) => setAviso((p) => ({ ...p, nivel: v }))}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Informativo (Azul)</SelectItem>
                    <SelectItem value="warning">Alerta (Amarelo)</SelectItem>
                    <SelectItem value="critical">Crítico (Vermelho)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Textarea
                rows={2}
                placeholder="Ex: Manutenção programada hoje às 22h. Salve seus registros."
                value={aviso.mensagem}
                onChange={(e) => setAviso((p) => ({ ...p, mensagem: e.target.value }))}
                className="text-xs"
              />
              {aviso.ativo && aviso.somenteLeitura && (
                <div className="flex items-center gap-1.5 text-[11px] text-red-700 dark:text-red-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Outros módulos ficarão impedidos de gravar dados até você desativar esta opção.
                </div>
              )}
              <Button type="submit" size="sm" disabled={salvandoAviso} className="bg-blue-600 hover:bg-blue-700 text-white">
                {salvandoAviso ? "Salvando..." : "Aplicar Comunicação Global"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* E. Histórico de operações da TI */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" /> Histórico de Operações TI
          </CardTitle>
        </CardHeader>
        <CardContent className="max-h-52 overflow-y-auto">
          {logsTI.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhuma operação registrada ainda.</p>
          ) : (
            <div className="divide-y text-xs">
              {logsTI.map((l) => (
                <div key={l.id} className="py-1.5 flex items-center justify-between gap-2">
                  <div>
                    <Badge variant={l.status === "ok" ? "secondary" : "destructive"} className="text-[10px] mr-1.5">
                      {l.tipo}
                    </Badge>
                    <span className="font-medium">{l.operacao}</span>
                    {l.duracao_ms > 0 && <span className="text-slate-400 ml-1">({l.duracao_ms} ms)</span>}
                  </div>
                  <div className="text-slate-400 shrink-0">
                    {l.usuario_nome} · {l.created_at ? new Date(l.created_at).toLocaleString("pt-BR") : ""}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
