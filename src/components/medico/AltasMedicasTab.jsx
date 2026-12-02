import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import {
  TIPOS_ALTA,
  diasAteAlta,
  fmtDataBR,
  formatarContagemAlta,
  getTipoAltaMeta,
  hojeISO,
  somarDiasISO,
} from "@/utils/altaUtils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  DoorOpen,
  FileText,
  Gavel,
  Pencil,
  Plus,
  Printer,
  Search,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

const ATALHOS_DIAS = [1, 3, 5, 7, 15];

function criarFormInicial(paciente = null) {
  return {
    paciente_id: paciente ? String(paciente.id) : "",
    tipo: "Alta Programada",
    data_prevista: somarDiasISO(3),
    dias_programados: "3",
    numero_processo: "",
    solicitante_nome: "",
    solicitante_documento: "",
    solicitante_parentesco: "Próprio Paciente",
    destino_transferencia: "",
    resumo: "",
    orientacoes_saida: "",
    observacoes: "",
    efetivar_agora: false,
  };
}

export default function AltasMedicasTab({ pacientes = [] }) {
  const queryClient = useQueryClient();
  const user = getActiveUser();

  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("ativas");
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(() => criarFormInicial());
  const [salvando, setSalvando] = useState(false);
  const [docImpressao, setDocImpressao] = useState(null);

  const { data: altasRaw = [], isLoading } = useQuery({
    queryKey: ["nir_altas"],
    queryFn: () =>
      db.entities.NIRAlta ? db.entities.NIRAlta.list("-created_at") : [],
    refetchInterval: 30000,
  });

  const pacientesAtivos = useMemo(
    () =>
      (pacientes || []).filter(
        (p) => !p?.deleted_at && String(p?.status || "Ativo").trim() !== "Alta"
      ),
    [pacientes]
  );

  const altas = useMemo(
    () => (altasRaw || []).filter((a) => !a?.deleted_at),
    [altasRaw]
  );

  const kpis = useMemo(() => {
    const pendentes = altas.filter(
      (a) => !["Liberado Portaria", "Concluída", "Cancelada"].includes(a.status)
    );
    const programadas = pendentes.filter((a) =>
      String(a.tipo || "").toLowerCase().includes("program")
    );
    const hojeOuAtrasadas = pendentes.filter((a) => {
      const d = diasAteAlta(a.data_prevista);
      return d !== null && d <= 0;
    });
    const judiciaisOuPedido = pendentes.filter((a) => {
      const t = String(a.tipo || "").toLowerCase();
      return t.includes("judicial") || t.includes("pedido");
    });
    const concluidas = altas.filter((a) =>
      ["Liberado Portaria", "Concluída"].includes(a.status)
    );
    return {
      programadas: programadas.length,
      hojeOuAtrasadas: hojeOuAtrasadas.length,
      judiciaisOuPedido: judiciaisOuPedido.length,
      concluidas: concluidas.length,
    };
  }, [altas]);

  const altasFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return altas.filter((item) => {
      const st = String(item.status || "");
      const tipo = String(item.tipo || "").toLowerCase();
      const concluida = ["Liberado Portaria", "Concluída"].includes(st);
      const cancelada = st === "Cancelada";

      if (filtro === "ativas" && (concluida || cancelada)) return false;
      if (filtro === "programadas" && (!tipo.includes("program") || concluida || cancelada))
        return false;
      if (filtro === "judiciais" && !tipo.includes("judicial")) return false;
      if (filtro === "pedido" && !tipo.includes("pedido")) return false;
      if (filtro === "concluidas" && !concluida) return false;

      if (!q) return true;
      return [
        item.paciente_nome,
        item.prontuario,
        item.ala_nome,
        item.tipo,
        item.numero_processo,
        item.profissional,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [altas, filtro, busca]);

  const abrirNovaAlta = () => {
    setEditando(null);
    setForm(criarFormInicial());
    setModalAberto(true);
  };

  const abrirEdicao = (item) => {
    setEditando(item);
    const d = diasAteAlta(item.data_prevista);
    setForm({
      paciente_id: String(item.paciente_id || ""),
      tipo: item.tipo || "Alta Médica / Melhorada",
      data_prevista: String(item.data_prevista || hojeISO()).slice(0, 10),
      dias_programados: String(item.dias_programados || (d > 0 ? d : 0)),
      numero_processo: item.numero_processo || "",
      solicitante_nome: item.solicitante_nome || "",
      solicitante_documento: item.solicitante_documento || "",
      solicitante_parentesco: item.solicitante_parentesco || "Próprio Paciente",
      destino_transferencia: item.destino_transferencia || "",
      resumo: item.resumo || "",
      orientacoes_saida: item.orientacoes_saida || "",
      observacoes: item.observacoes || "",
      efetivar_agora: item.status === "Confirmada",
    });
    setModalAberto(true);
  };

  const selecionarTipo = (novoTipo) => {
    setForm((prev) => {
      if (novoTipo === "Alta Programada") {
        const dias = Math.max(1, Number(prev.dias_programados) || 3);
        return {
          ...prev,
          tipo: novoTipo,
          dias_programados: String(dias),
          data_prevista: somarDiasISO(dias),
          efetivar_agora: false,
        };
      }
      return {
        ...prev,
        tipo: novoTipo,
        data_prevista: hojeISO(),
        dias_programados: "0",
        efetivar_agora: true,
      };
    });
  };

  const aplicarAtalhoDias = (dias) => {
    setForm((prev) => ({
      ...prev,
      dias_programados: String(dias),
      data_prevista: somarDiasISO(dias),
    }));
  };

  const notificarFarmaciaAlta = async (paciente, tipo, dataPrevista) => {
    if (!db.entities.NotificacaoFarmacia) return;
    try {
      await db.entities.NotificacaoFarmacia.create({
        paciente_id: String(paciente.id),
        paciente_nome: paciente.nome,
        mensagem: `${tipo} registrada para ${paciente.nome} (${paciente.alaNome || "Ala"} / Leito ${paciente.leito || "—"}) — data prevista ${fmtDataBR(dataPrevista)}.`,
        tipo: "alta",
        lida: false,
        created_at: new Date().toISOString(),
      });
    } catch {
      // notificação complementar não bloqueia o registro principal
    }
  };

  const salvarAlta = async (e) => {
    e.preventDefault();
    const pac =
      pacientes.find((p) => String(p.id) === String(form.paciente_id)) || null;
    if (!pac && !editando) {
      toast.error("Selecione o paciente.");
      return;
    }
    if (form.tipo === "Alta Judicial" && !form.numero_processo.trim()) {
      toast.error("Informe o Número do Processo ou Ofício Judicial.");
      return;
    }
    if (form.tipo === "Alta a Pedido" && !form.solicitante_nome.trim()) {
      toast.error("Informe o nome do solicitante da Alta a Pedido.");
      return;
    }

    setSalvando(true);
    try {
      const agora = new Date().toISOString();
      const ehProgramada = form.tipo === "Alta Programada";
      const statusFinal = ehProgramada
        ? "Prevista"
        : form.efetivar_agora
        ? "Confirmada"
        : "Prevista";

      const diasCalc = diasAteAlta(form.data_prevista);

      const payload = {
        paciente_id: pac ? String(pac.id) : editando.paciente_id,
        paciente_nome: pac ? pac.nome : editando.paciente_nome,
        prontuario: pac ? pac.prontuario || "" : editando.prontuario || "",
        ala_nome: pac ? pac.alaNome || "" : editando.ala_nome || "",
        leito: pac ? pac.leito || "" : editando.leito || "",
        tipo: form.tipo,
        data_prevista: form.data_prevista || hojeISO(),
        dias_programados: ehProgramada ? Math.max(0, diasCalc ?? 0) : 0,
        status: statusFinal,
        numero_processo: form.numero_processo.trim() || null,
        solicitante_nome: form.solicitante_nome.trim() || null,
        solicitante_documento: form.solicitante_documento.trim() || null,
        solicitante_parentesco:
          form.tipo === "Alta a Pedido"
            ? form.solicitante_parentesco.trim() || "Próprio Paciente"
            : null,
        destino_transferencia: form.destino_transferencia.trim() || null,
        resumo: form.resumo.trim() || `${form.tipo} registrada pelo módulo médico.`,
        orientacoes_saida: form.orientacoes_saida.trim() || null,
        observacoes: form.observacoes.trim() || null,
        profissional: user?.nome || user?.email || "Médico Plantonista",
        crm_profissional: user?.crm || user?.registro_conselho || null,
        origem_registro: "Médico",
        updated_at: agora,
      };

      if (editando) {
        await db.entities.NIRAlta.update(editando.id, payload);
        toast.success("Registro de alta atualizado.");
      } else {
        await db.entities.NIRAlta.create({
          ...payload,
          created_at: agora,
        });
        toast.success(
          ehProgramada
            ? `Alta Programada em contagem regressiva para ${fmtDataBR(payload.data_prevista)}! Enfermagem, Serviço Social, NIR e Recepção já foram sinalizados.`
            : `${form.tipo} registrada! O paciente já entrou no checklist de Alta Segura.`
        );
      }

      if (pac && statusFinal === "Confirmada") {
        await notificarFarmaciaAlta(pac, form.tipo, payload.data_prevista);
      }

      setModalAberto(false);
      queryClient.invalidateQueries({ queryKey: ["nir_altas"] });
      queryClient.invalidateQueries({ queryKey: ["pacientes"] });
    } catch (err) {
      console.error("Erro ao salvar alta:", err);
      toast.error("Não foi possível salvar o registro de alta.");
    } finally {
      setSalvando(false);
    }
  };

  const efetivarAltaAgora = async (item) => {
    try {
      const agora = new Date().toISOString();
      const novoTipo =
        item.tipo === "Alta Programada" ? "Alta Médica / Melhorada" : item.tipo;
      await db.entities.NIRAlta.update(item.id, {
        tipo: novoTipo,
        status: "Confirmada",
        data_prevista: hojeISO(),
        updated_at: agora,
      });
      const pac = pacientes.find((p) => String(p.id) === String(item.paciente_id));
      if (pac) {
        await notificarFarmaciaAlta(pac, novoTipo, hojeISO());
      }
      toast.success(
        `Alta liberada para ${item.paciente_nome}! Recepção e NIR já podem concluir no Alta Segura.`
      );
      queryClient.invalidateQueries({ queryKey: ["nir_altas"] });
    } catch (err) {
      console.error("Erro ao efetivar alta:", err);
      toast.error("Erro ao liberar a alta.");
    }
  };

  const cancelarAlta = async (item) => {
    try {
      await db.entities.NIRAlta.update(item.id, {
        status: "Cancelada",
        updated_at: new Date().toISOString(),
      });
      toast.success("Alta cancelada.");
      queryClient.invalidateQueries({ queryKey: ["nir_altas"] });
    } catch (err) {
      console.error("Erro ao cancelar alta:", err);
      toast.error("Não foi possível cancelar.");
    }
  };

  const imprimirDocumento = (item) => {
    setDocImpressao(item);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const diasPreview = diasAteAlta(form.data_prevista);

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <DoorOpen className="w-5 h-5 text-blue-600" />
            Altas Médicas &amp; Alta Programada
          </h2>
          <p className="text-sm text-slate-500">
            Programe altas com contagem regressiva (prepara família, Enfermagem,
            Serviço Social e Recepção) ou registre Alta Médica, A Pedido e Judicial.
          </p>
        </div>

        <Button
          className="bg-blue-600 hover:bg-blue-700 text-white"
          onClick={abrirNovaAlta}
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Programar / Dar Alta
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
        <Card className="p-4 border-l-4 border-l-blue-600">
          <div className="text-xs font-medium text-slate-500 uppercase">
            Em Contagem Regressiva
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {kpis.programadas}
          </div>
          <div className="text-xs text-slate-500">Altas programadas ativas</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-amber-500">
          <div className="text-xs font-medium text-slate-500 uppercase">
            Previstas p/ Hoje / Vencidas
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-700">
            {kpis.hojeOuAtrasadas}
          </div>
          <div className="text-xs text-slate-500">Aguardando liberação/saída</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-red-500">
          <div className="text-xs font-medium text-slate-500 uppercase">
            Judiciais / A Pedido
          </div>
          <div className="mt-1 text-2xl font-bold text-red-700">
            {kpis.judiciaisOuPedido}
          </div>
          <div className="text-xs text-slate-500">Atenção documental/legal</div>
        </Card>

        <Card className="p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-medium text-slate-500 uppercase">
            Altas Concluídas
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">
            {kpis.concluidas}
          </div>
          <div className="text-xs text-slate-500">Liberadas na portaria</div>
        </Card>
      </div>

      {/* Filtros e Busca */}
      <Card className="p-4 print:hidden">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "ativas", label: "Em Andamento" },
              { id: "programadas", label: "Programadas" },
              { id: "judiciais", label: "Judiciais" },
              { id: "pedido", label: "A Pedido" },
              { id: "concluidas", label: "Concluídas" },
              { id: "todas", label: "Todas" },
            ].map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant={filtro === f.id ? "default" : "outline"}
                className={
                  filtro === f.id
                    ? "bg-blue-600 hover:bg-blue-700 text-white"
                    : ""
                }
                onClick={() => setFiltro(f.id)}
              >
                {f.label}
              </Button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Buscar paciente, ala, processo..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
        </div>

        {/* Lista */}
        <div className="mt-4 space-y-3">
          {isLoading ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Carregando registros de alta...
            </div>
          ) : altasFiltradas.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-lg">
              <CalendarClock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">
                Nenhuma alta encontrada neste filtro.
              </p>
            </div>
          ) : (
            altasFiltradas.map((item) => {
              const tipoMeta = getTipoAltaMeta(item.tipo);
              const contagem = formatarContagemAlta(
                item.data_prevista,
                item.status
              );
              const ehJudicial = String(item.tipo || "")
                .toLowerCase()
                .includes("judicial");
              const ehPedido = String(item.tipo || "")
                .toLowerCase()
                .includes("pedido");
              const podeEfetivar =
                !["Confirmada", "Liberado Portaria", "Concluída", "Cancelada"].includes(
                  item.status
                );

              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border transition-colors ${
                    ehJudicial
                      ? "border-red-200 bg-red-50"
                      : item.status === "Cancelada"
                      ? "border-slate-200 bg-slate-50 opacity-70"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-base">
                          {item.paciente_nome || "Paciente"}
                        </span>
                        {item.prontuario && (
                          <span className="text-xs text-slate-500">
                            Pront. {item.prontuario}
                          </span>
                        )}
                        {item.ala_nome && (
                          <Badge variant="outline" className="bg-white text-xs">
                            {item.ala_nome}
                            {item.leito ? ` · Leito ${item.leito}` : ""}
                          </Badge>
                        )}
                        <Badge
                          variant="outline"
                          className={`text-xs ${tipoMeta.badgeClass}`}
                        >
                          {ehJudicial && <Gavel className="w-3 h-3 mr-1" />}
                          {item.tipo || tipoMeta.label}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={`text-xs font-semibold ${contagem.badgeClass}`}
                        >
                          {contagem.texto}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          <strong>Data Prevista:</strong>{" "}
                          {fmtDataBR(item.data_prevista)}
                        </span>
                        <span>
                          <strong>Status:</strong> {item.status}
                        </span>
                        <span>
                          <strong>Médico:</strong>{" "}
                          {item.profissional || "—"}
                        </span>
                        {item.numero_processo && (
                          <span className="text-red-700 font-semibold">
                            Processo / Ofício: {item.numero_processo}
                          </span>
                        )}
                        {item.solicitante_nome && (
                          <span className="text-amber-800 font-medium">
                            Solicitante: {item.solicitante_nome}
                            {item.solicitante_parentesco
                              ? ` (${item.solicitante_parentesco})`
                              : ""}
                          </span>
                        )}
                        {item.destino_transferencia && (
                          <span>
                            <strong>Destino:</strong>{" "}
                            {item.destino_transferencia}
                          </span>
                        )}
                      </div>

                      {item.resumo && (
                        <p className="text-xs text-slate-700 pt-1">
                          <strong>Resumo:</strong> {item.resumo}
                        </p>
                      )}
                      {item.orientacoes_saida && (
                        <p className="text-xs text-blue-800 bg-blue-50 px-2.5 py-1.5 rounded border border-blue-100">
                          <strong>Orientações p/ Equipe e Família:</strong>{" "}
                          {item.orientacoes_saida}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {podeEfetivar && (
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => efetivarAltaAgora(item)}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Liberar Alta Hoje
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => imprimirDocumento(item)}
                        title={
                          ehPedido
                            ? "Imprimir Termo de Alta a Pedido"
                            : "Imprimir Resumo / Comprovante de Alta"
                        }
                      >
                        <Printer className="w-3.5 h-3.5 mr-1" />
                        {ehPedido
                          ? "Termo A Pedido"
                          : ehJudicial
                          ? "Doc. Judicial"
                          : "Imprimir"}
                      </Button>

                      {item.status !== "Cancelada" &&
                        item.status !== "Liberado Portaria" && (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => abrirEdicao(item)}
                              title="Editar"
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-red-500 hover:text-red-700"
                              onClick={() => cancelarAlta(item)}
                              title="Cancelar alta"
                            >
                              <XCircle className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* Modal Programar / Registrar Alta */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <DoorOpen className="w-5 h-5 text-blue-600" />
              {editando
                ? "Editar Registro de Alta"
                : "Programar ou Registrar Alta Hospitalar"}
            </DialogTitle>
            <DialogDescription>
              Escolha o tipo de alta. Na Alta Programada, toda a equipe
              (Enfermagem, Serviço Social, NIR e Recepção) acompanha a contagem
              regressiva até a data definida.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarAlta} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Paciente *</Label>
                <Select
                  value={form.paciente_id}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, paciente_id: v }))
                  }
                  disabled={Boolean(editando)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o paciente internado" />
                  </SelectTrigger>
                  <SelectContent>
                    {pacientesAtivos.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.nome}
                        {p.alaNome ? ` — ${p.alaNome}` : ""}
                        {p.leito ? ` / ${p.leito}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Tipo de Alta *</Label>
                <Select value={form.tipo} onValueChange={selecionarTipo}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_ALTA.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Bloco especial para Alta Programada (Contagem Regressiva) */}
            {form.tipo === "Alta Programada" && (
              <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 space-y-2.5">
                <div className="text-xs font-bold text-blue-800 uppercase flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4" />
                  Contagem Regressiva para Alta Definitiva
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-blue-700 mr-1">
                    Atalhos rápidos:
                  </span>
                  {ATALHOS_DIAS.map((d) => (
                    <Button
                      key={d}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs bg-white border-blue-300 text-blue-800 hover:bg-blue-100"
                      onClick={() => aplicarAtalhoDias(d)}
                    >
                      +{d} {d === 1 ? "dia" : "dias"}
                    </Button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <Label className="text-xs text-blue-900">
                      Data Prevista da Alta *
                    </Label>
                    <Input
                      type="date"
                      className="bg-white"
                      value={form.data_prevista}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          data_prevista: e.target.value,
                        }))
                      }
                      required
                    />
                  </div>
                  <div className="text-xs font-semibold text-blue-900 pb-2">
                    {diasPreview !== null && diasPreview > 0
                      ? `Contagem regressiva: faltam ${diasPreview} dia(s) (${fmtDataBR(form.data_prevista)})`
                      : diasPreview === 0
                      ? "Prevista para HOJE"
                      : "Informe uma data futura para contagem regressiva."}
                  </div>
                </div>
              </div>
            )}

            {/* Data para os demais tipos */}
            {form.tipo !== "Alta Programada" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Data da Alta *</Label>
                  <Input
                    type="date"
                    value={form.data_prevista}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, data_prevista: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.efetivar_agora}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          efetivar_agora: e.target.checked,
                        }))
                      }
                      className="rounded border-slate-300"
                    />
                    <span>
                      Liberar alta imediatamente para Alta Segura (Recepção/NIR)
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* Campos específicos: Alta Judicial */}
            {form.tipo === "Alta Judicial" && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 space-y-2">
                <div className="text-xs font-bold text-red-800 uppercase flex items-center gap-1.5">
                  <Gavel className="w-4 h-4" />
                  Dados da Determinação Judicial
                </div>
                <div>
                  <Label className="text-red-900">
                    Nº do Processo / Ofício Judicial *
                  </Label>
                  <Input
                    className="bg-white"
                    placeholder="Ex.: Processo nº 1002345-88.2026.8.26.0322 / Ofício 412"
                    value={form.numero_processo}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        numero_processo: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
              </div>
            )}

            {/* Campos específicos: Alta a Pedido */}
            {form.tipo === "Alta a Pedido" && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 space-y-3">
                <div className="text-xs font-bold text-amber-900 uppercase flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Termo de Alta a Pedido (Responsabilidade)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-amber-950">
                      Nome do Solicitante *
                    </Label>
                    <Input
                      className="bg-white"
                      placeholder="Nome completo"
                      value={form.solicitante_nome}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          solicitante_nome: e.target.value,
                        }))
                      }
                      required
                    />
                  </div>
                  <div>
                    <Label className="text-amber-950">Documento (RG/CPF)</Label>
                    <Input
                      className="bg-white"
                      placeholder="RG ou CPF"
                      value={form.solicitante_documento}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          solicitante_documento: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-amber-950">Vínculo / Parentesco</Label>
                    <Input
                      className="bg-white"
                      placeholder="Ex.: Mãe, Curador, Próprio"
                      value={form.solicitante_parentesco}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          solicitante_parentesco: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Campos específicos: Transferência Externa */}
            {form.tipo === "Transferência Externa" && (
              <div>
                <Label>Unidade / Destino da Transferência</Label>
                <Input
                  placeholder="Ex.: Santa Casa de Lins, CAPS II, Residência Terapêutica..."
                  value={form.destino_transferencia}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      destino_transferencia: e.target.value,
                    }))
                  }
                />
              </div>
            )}

            <div>
              <Label>Resumo Clínico / Motivo da Alta</Label>
              <Textarea
                rows={2}
                placeholder="Ex.: Paciente estabilizado clinicamente, adesão medicamentosa satisfatória..."
                value={form.resumo}
                onChange={(e) =>
                  setForm((f) => ({ ...f, resumo: e.target.value }))
                }
              />
            </div>

            <div>
              <Label>
                Orientações para Enfermagem, Serviço Social e Família
              </Label>
              <Textarea
                rows={2}
                placeholder="Ex.: Providenciar receita de controle especial, contato com família/CAPS para transporte..."
                value={form.orientacoes_saida}
                onChange={(e) =>
                  setForm((f) => ({ ...f, orientacoes_saida: e.target.value }))
                }
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalAberto(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvando}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                {salvando
                  ? "Salvando..."
                  : editando
                  ? "Salvar Alterações"
                  : form.tipo === "Alta Programada"
                  ? "Iniciar Contagem Regressiva"
                  : "Registrar Alta"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Documento Oficial para Impressão Nativa (@media print) */}
      {docImpressao && (
        <div className="hidden print:block p-8 bg-white text-slate-900">
          <div className="border-b-2 border-slate-900 pb-3 mb-6 text-center">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Governo do Estado de São Paulo · Secretaria de Estado da Saúde
            </div>
            <div className="text-base font-extrabold uppercase mt-0.5">
              CAIS Clemente Ferreira de Lins — CNES 2081725
            </div>
            <div className="text-xs text-slate-600">
              Estrada Lins-Guaiçara, S/N – KM 04 · CEP 16400-970 · Lins/SP · Tel: (14) 3533-1600
            </div>
          </div>

          <h1 className="text-lg font-extrabold uppercase text-center mb-5 flex items-center justify-center gap-2">
            <FileText className="w-5 h-5" />
            {String(docImpressao.tipo || "").toLowerCase().includes("pedido")
              ? "Termo de Alta a Pedido e Responsabilidade"
              : String(docImpressao.tipo || "").toLowerCase().includes("judicial")
              ? "Comprovante de Cumprimento de Alta Judicial"
              : "Resumo de Alta Hospitalar"}
          </h1>

          <div className="grid grid-cols-2 gap-3 text-sm border border-slate-300 rounded p-4 mb-5">
            <div>
              <strong>Paciente:</strong> {docImpressao.paciente_nome || "—"}
            </div>
            <div>
              <strong>Prontuário:</strong> {docImpressao.prontuario || "—"}
            </div>
            <div>
              <strong>Ala / Leito:</strong> {docImpressao.ala_nome || "—"} /{" "}
              {docImpressao.leito || "—"}
            </div>
            <div>
              <strong>Data da Alta:</strong>{" "}
              {fmtDataBR(docImpressao.data_prevista)}
            </div>
            <div>
              <strong>Tipo de Alta:</strong> {docImpressao.tipo || "—"}
            </div>
            <div>
              <strong>Médico Responsável:</strong>{" "}
              {docImpressao.profissional || "—"}
              {docImpressao.crm_profissional
                ? ` (${docImpressao.crm_profissional})`
                : ""}
            </div>
            {docImpressao.numero_processo && (
              <div className="col-span-2">
                <strong>Processo / Ofício Judicial:</strong>{" "}
                {docImpressao.numero_processo}
              </div>
            )}
            {docImpressao.destino_transferencia && (
              <div className="col-span-2">
                <strong>Destino da Transferência:</strong>{" "}
                {docImpressao.destino_transferencia}
              </div>
            )}
          </div>

          {String(docImpressao.tipo || "").toLowerCase().includes("pedido") && (
            <div className="text-sm leading-relaxed border border-slate-300 rounded p-4 mb-5">
              <p className="mb-3">
                Eu, <strong>{docImpressao.solicitante_nome || "__________________________________"}</strong>
                {docImpressao.solicitante_documento
                  ? `, portador(a) do documento ${docImpressao.solicitante_documento}`
                  : ""}
                {docImpressao.solicitante_parentesco
                  ? `, na qualidade de ${docImpressao.solicitante_parentesco}`
                  : ""}
                , declaro estar ciente das orientações médicas e assumo integral
                responsabilidade pela solicitação de <strong>Alta a Pedido</strong>{" "}
                do(a) paciente acima identificado(a), isentando a instituição e a
                equipe assistencial de eventuais intercorrências decorrentes da
                interrupção antecipada da internação.
              </p>
            </div>
          )}

          {docImpressao.resumo && (
            <div className="mb-4 text-sm">
              <strong>Resumo Clínico / Motivo:</strong>
              <p className="mt-1 whitespace-pre-line">{docImpressao.resumo}</p>
            </div>
          )}

          {docImpressao.orientacoes_saida && (
            <div className="mb-8 text-sm">
              <strong>Orientações de Saída:</strong>
              <p className="mt-1 whitespace-pre-line">
                {docImpressao.orientacoes_saida}
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-10 mt-14 text-center text-xs">
            <div>
              <div className="border-t border-slate-800 pt-1.5 font-semibold">
                {docImpressao.profissional || "Médico Responsável"}
              </div>
              <div className="text-slate-600">Carimbo e Assinatura Médica</div>
            </div>
            <div>
              <div className="border-t border-slate-800 pt-1.5 font-semibold">
                {docImpressao.solicitante_nome || "Paciente / Responsável Legal"}
              </div>
              <div className="text-slate-600">Assinatura e Documento</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

