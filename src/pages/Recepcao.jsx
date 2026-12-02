import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import { normalizeSearch } from "@/utils/searchUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  ArrowLeftRight,
  BedDouble,
  Building2,
  CalendarDays,
  DoorOpen,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Printer,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import RecepcaoAcolhimentoTab from "@/components/recepcao/RecepcaoAcolhimentoTab";
import RecepcaoRelatorioTab from "@/components/recepcao/RecepcaoRelatorioTab";
import TermoPertencesTab from "@/components/shared/TermoPertencesTab";
import AltaSeguraTab from "@/components/shared/AltaSeguraTab";
import CalendarioInternacoesTab from "@/components/shared/CalendarioInternacoesTab";
import EtiquetaVisitanteModal from "@/components/recepcao/EtiquetaVisitanteModal";

const TABS = [
  { id: "acolhimento", label: "Acolhimento / Chegada", icon: LogIn },
  { id: "calendario", label: "Calendário de Internações", icon: CalendarDays },
  { id: "pertences", label: "Pertences & Valores", icon: Building2 },
  { id: "alta_segura", label: "Alta Segura", icon: DoorOpen },
  { id: "relatorio", label: "Relatório de Tempos", icon: Building2 },
  { id: "pacientes", label: "Pacientes", icon: Users },
  { id: "leitos", label: "Mapa de Leitos", icon: BedDouble },
  { id: "visitas", label: "Visitas", icon: UserCheck },
];

function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

function fmtDate(value) {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [ano, mes, dia] = iso.split("-");
  if (!ano || !mes || !dia) return String(value);
  return `${dia}/${mes}/${ano}`;
}

function fmtDateTime(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(value);
  }
}

function statusPaciente(paciente) {
  return String(paciente?.status || "Ativo").trim();
}

function pacienteAtivo(paciente) {
  return !paciente?.deleted_at && statusPaciente(paciente) !== "Alta";
}

function pacienteNaAla(paciente, ala) {
  const nomeAla = String(ala?.nome || "").trim();
  return (
    String(paciente?.alaId || paciente?.ala_id) === String(ala?.id) ||
    Boolean(nomeAla) && String(paciente?.alaNome || "").trim() === nomeAla
  );
}

const PACIENTE_INICIAL = {
  nome: "",
  prontuario: "",
  dataNascimento: "",
  idade: "",
  alaId: "",
  leito: "",
  status: "Ativo",
  observacoes: "",
};

const VISITA_INICIAL = {
  pacienteId: "",
  visitanteNome: "",
  tipoDocumento: "RG",
  documentoNumero: "",
  parentesco: "",
  observacoes: "",
};

export default function Recepcao() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const usuario = useMemo(() => getActiveUser() || {}, []);
  const tabParam = searchParams.get("tab");
  const validTab = TABS.some((t) => t.id === tabParam) ? tabParam : "acolhimento";
  const [tab, setTab] = useState(validTab);

  useEffect(() => {
    if (tabParam && TABS.some((t) => t.id === tabParam)) {
      setTab(tabParam);
    }
  }, [tabParam]);
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("ativos");

  const [pacienteModalOpen, setPacienteModalOpen] = useState(false);
  const [editingPaciente, setEditingPaciente] = useState(null);
  const [pacienteForm, setPacienteForm] = useState(PACIENTE_INICIAL);
  const [savingPaciente, setSavingPaciente] = useState(false);

  const [transferPaciente, setTransferPaciente] = useState(null);
  const [transferAlaId, setTransferAlaId] = useState("");
  const [transferLeito, setTransferLeito] = useState("");

  const [visitaModalOpen, setVisitaModalOpen] = useState(false);
  const [etiquetaVisita, setEtiquetaVisita] = useState(null);
  const [visitaForm, setVisitaForm] = useState(VISITA_INICIAL);
  const [savingVisita, setSavingVisita] = useState(false);

  const { data: pacientes = [] } = useQuery({
    queryKey: ["recepcao-pacientes"],
    queryFn: () => db.entities.Paciente.list("nome"),
    refetchInterval: 10000,
  });

  const { data: alas = [] } = useQuery({
    queryKey: ["recepcao-alas"],
    queryFn: () => db.entities.Ala.list("nome"),
  });

  const { data: visitas = [] } = useQuery({
    queryKey: ["recepcao-visitas"],
    queryFn: () => db.entities.Visita.list("-dataHoraEntrada"),
    refetchInterval: 10000,
  });

  const { data: restricoesVisitaRaw = [] } = useQuery({
    queryKey: ["restricoes_visita"],
    queryFn: async () => {
      try {
        const list = await db.entities.RestricaoVisita.list();
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 15000,
  });

  // Restrições ativas para o paciente selecionado no modal de Visita
  const restricoesPacienteVisita = useMemo(() => {
    if (!visitaForm.pacienteId) return [];
    const hoje = hojeISO();
    return (restricoesVisitaRaw || []).filter((r) => {
      if (r.deleted_at) return false;
      if (r.ativo === false || r.ativo === 0 || r.ativo === "false") return false;
      if (r.data_validade && r.data_validade < hoje) return false;
      return String(r.paciente_id) === String(visitaForm.pacienteId);
    });
  }, [restricoesVisitaRaw, visitaForm.pacienteId]);

  const visitaBloqueadaPorRestricao = useMemo(() => {
    if (restricoesPacienteVisita.length === 0) return null;
    const suspensaoTotal = restricoesPacienteVisita.find(
      (r) => r.tipo === "Suspensão Total"
    );
    if (suspensaoTotal) return suspensaoTotal;
    const nomeDig = normalizeSearch(visitaForm.visitanteNome);
    if (nomeDig.length >= 3) {
      const matchNome = restricoesPacienteVisita.find((r) => {
        const restrNorm = normalizeSearch(r.visitante_restrito);
        return restrNorm && (restrNorm.includes(nomeDig) || nomeDig.includes(restrNorm));
      });
      if (matchNome) return matchNome;
    }
    return null;
  }, [restricoesPacienteVisita, visitaForm.visitanteNome]);

  const pacientesValidos = useMemo(
    () => (Array.isArray(pacientes) ? pacientes : []).filter((p) => !p.deleted_at),
    [pacientes]
  );

  const pacientesAtivos = useMemo(
    () => pacientesValidos.filter(pacienteAtivo),
    [pacientesValidos]
  );

  const altasHoje = useMemo(
    () =>
      pacientesValidos.filter(
        (p) =>
          statusPaciente(p) === "Alta" &&
          String(p.dataAlta || "").slice(0, 10) === hojeISO()
      ).length,
    [pacientesValidos]
  );

  const visitasValidas = useMemo(
    () => (Array.isArray(visitas) ? visitas : []).filter((v) => !v.deleted_at),
    [visitas]
  );

  const visitasAtivas = useMemo(
    () => visitasValidas.filter((v) => String(v.status || "") === "Em Andamento"),
    [visitasValidas]
  );

  const totalLeitos = useMemo(
    () => alas.reduce((total, ala) => total + (Number(ala.leitos) || 0), 0),
    [alas]
  );

  const pacientesFiltrados = useMemo(() => {
    const termo = normalizeSearch(busca);
    return pacientesValidos.filter((paciente) => {
      const status = statusPaciente(paciente);
      if (filtroStatus === "ativos" && status === "Alta") return false;
      if (filtroStatus === "altas" && status !== "Alta") return false;
      if (!termo) return true;
      return [paciente.nome, paciente.prontuario, paciente.alaNome, paciente.leito]
        .some((campo) => normalizeSearch(campo).includes(termo));
    });
  }, [pacientesValidos, filtroStatus, busca]);

  const visitasFiltradas = useMemo(() => {
    const termo = normalizeSearch(busca);
    if (!termo) return visitasValidas;
    return visitasValidas.filter((visita) =>
      [visita.pacienteNome, visita.visitanteNome, visita.documentoNumero, visita.alaNome]
        .some((campo) => normalizeSearch(campo).includes(termo))
    );
  }, [visitasValidas, busca]);

  const abrirNovoPaciente = (ala = null, leito = "") => {
    setEditingPaciente(null);
    setPacienteForm({
      ...PACIENTE_INICIAL,
      alaId: ala?.id || "",
      leito: leito || "",
    });
    setPacienteModalOpen(true);
  };

  const abrirEditarPaciente = (paciente) => {
    setEditingPaciente(paciente);
    setPacienteForm({
      nome: paciente.nome || "",
      prontuario: paciente.prontuario || "",
      dataNascimento: String(paciente.data_nascimento || "").slice(0, 10),
      idade: paciente.idade ?? "",
      alaId: paciente.alaId || paciente.ala_id || "",
      leito: paciente.leito || "",
      status: paciente.status || "Ativo",
      observacoes: paciente.observacoes || "",
    });
    setPacienteModalOpen(true);
  };

  const salvarPaciente = async (event) => {
    event.preventDefault();
    if (!pacienteForm.nome.trim()) {
      toast.error("Informe o nome do paciente.");
      return;
    }

    const ala = alas.find((item) => String(item.id) === String(pacienteForm.alaId));
    const status = pacienteForm.status || "Ativo";
    const leito = pacienteForm.leito.trim();

    if (ala && leito) {
      const ocupado = pacientesAtivos.find(
        (paciente) =>
          String(paciente.id) !== String(editingPaciente?.id) &&
          pacienteNaAla(paciente, ala) &&
          String(paciente.leito || "").trim() === leito
      );
      if (ocupado) {
        toast.error(`Leito ${leito} já está ocupado por ${ocupado.nome}.`);
        return;
      }
    }
    const payload = {
      nome: pacienteForm.nome.trim(),
      prontuario: pacienteForm.prontuario.trim(),
      data_nascimento: pacienteForm.dataNascimento || null,
      idade: pacienteForm.idade ? Number(pacienteForm.idade) : null,
      alaId: ala?.id || null,
      alaNome: ala?.nome || "",
      leito,
      status,
      dataAlta:
        status === "Alta"
          ? statusPaciente(editingPaciente) === "Alta"
            ? editingPaciente?.dataAlta || hojeISO()
            : hojeISO()
          : null,
      observacoes: pacienteForm.observacoes.trim(),
    };

    setSavingPaciente(true);
    try {
      if (editingPaciente) {
        await db.entities.Paciente.update(editingPaciente.id, payload);
        toast.success("Paciente atualizado.");
      } else {
        await db.entities.Paciente.create(payload);
        toast.success("Paciente admitido com sucesso.");
      }
      await queryClient.invalidateQueries({ queryKey: ["recepcao-pacientes"] });
      setPacienteModalOpen(false);
      setEditingPaciente(null);
    } catch (error) {
      toast.error(`Erro ao salvar paciente: ${error?.message || error}`);
    } finally {
      setSavingPaciente(false);
    }
  };

  const darAlta = async (paciente) => {
    if (
      !window.confirm(
        `Confirmar alta de ${paciente.nome}? O paciente sairá da lista de ativos.`
      )
    ) {
      return;
    }
    try {
      await db.entities.Paciente.update(paciente.id, {
        status: "Alta",
        dataAlta: hojeISO(),
      });
      await queryClient.invalidateQueries({ queryKey: ["recepcao-pacientes"] });
      toast.success("Alta registrada.");
    } catch (error) {
      toast.error(`Erro ao registrar alta: ${error?.message || error}`);
    }
  };

  const reinternar = async (paciente) => {
    try {
      await db.entities.Paciente.update(paciente.id, {
        status: "Ativo",
        dataAlta: null,
      });
      await queryClient.invalidateQueries({ queryKey: ["recepcao-pacientes"] });
      toast.success("Paciente reinternado.");
    } catch (error) {
      toast.error(`Erro ao reinternar: ${error?.message || error}`);
    }
  };

  const abrirTransferencia = (paciente) => {
    setTransferPaciente(paciente);
    setTransferAlaId(paciente.alaId || paciente.ala_id || "");
    setTransferLeito(paciente.leito || "");
  };

  const salvarTransferencia = async () => {
    if (!transferPaciente) return;
    const ala = alas.find((item) => String(item.id) === String(transferAlaId));
    if (!ala) {
      toast.error("Selecione a ala de destino.");
      return;
    }
    const leito = transferLeito.trim();
    if (leito) {
      const ocupado = pacientesAtivos.find(
        (paciente) =>
          String(paciente.id) !== String(transferPaciente.id) &&
          pacienteNaAla(paciente, ala) &&
          String(paciente.leito || "").trim() === leito
      );
      if (ocupado) {
        toast.error(`Leito ${leito} já está ocupado por ${ocupado.nome}.`);
        return;
      }
    }
    try {
      await db.entities.Paciente.update(transferPaciente.id, {
        alaId: ala.id,
        alaNome: ala.nome,
        leito,
      });
      await queryClient.invalidateQueries({ queryKey: ["recepcao-pacientes"] });
      toast.success("Paciente transferido.");
      setTransferPaciente(null);
    } catch (error) {
      toast.error(`Erro ao transferir: ${error?.message || error}`);
    }
  };

  const abrirNovaVisita = (paciente = null) => {
    setVisitaForm({
      ...VISITA_INICIAL,
      pacienteId: paciente?.id || "",
    });
    setVisitaModalOpen(true);
  };

  const salvarVisita = async (event) => {
    event.preventDefault();
    const paciente = pacientesAtivos.find(
      (item) => String(item.id) === String(visitaForm.pacienteId)
    );
    if (!paciente) {
      toast.error("Selecione o paciente.");
      return;
    }
    if (!visitaForm.visitanteNome.trim() || !visitaForm.documentoNumero.trim()) {
      toast.error("Informe o visitante e o documento.");
      return;
    }

    setSavingVisita(true);
    try {
      const novaVisitaPayload = {
        pacienteId: paciente.id,
        pacienteNome: paciente.nome,
        prontuario: paciente.prontuario || "",
        alaNome: paciente.alaNome || "",
        leito: paciente.leito || "",
        visitanteNome: visitaForm.visitanteNome.trim(),
        tipoDocumento: visitaForm.tipoDocumento,
        documentoNumero: visitaForm.documentoNumero.trim(),
        parentesco: visitaForm.parentesco.trim(),
        dataHoraEntrada: new Date().toISOString(),
        status: "Em Andamento",
        observacoes: visitaForm.observacoes.trim(),
        recepcionista: usuario.nome || "Recepção",
      };
      const criada = await db.entities.Visita.create(novaVisitaPayload);
      await queryClient.invalidateQueries({ queryKey: ["recepcao-visitas"] });
      toast.success("Entrada de visitante registrada! Etiqueta pronta para impressão.");
      setVisitaModalOpen(false);
      setEtiquetaVisita({ ...novaVisitaPayload, id: criada?.id || Date.now() });
    } catch (error) {
      toast.error(`Erro ao registrar visita: ${error?.message || error}`);
    } finally {
      setSavingVisita(false);
    }
  };

  const finalizarVisita = async (visita) => {
    try {
      await db.entities.Visita.update(visita.id, {
        dataHoraSaida: new Date().toISOString(),
        status: "Finalizada",
      });
      await queryClient.invalidateQueries({ queryKey: ["recepcao-visitas"] });
      toast.success("Saída do visitante registrada.");
    } catch (error) {
      toast.error(`Erro ao finalizar visita: ${error?.message || error}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f8fb] px-4 py-6 dark:bg-slate-950 md:px-8">
      <div className="mx-auto max-w-[1400px] space-y-5">
        <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Recepção
              </h1>
              <p className="text-sm text-slate-500">
                Pré-cadastro de chegada, acompanhamento NIR, leitos e visitas ·{" "}
                {usuario.nome || "Recepção"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => abrirNovaVisita()}
              className="gap-1.5"
            >
              <UserCheck className="h-4 w-4" />
              Nova visita
            </Button>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Pacientes ativos",
              value: pacientesAtivos.length,
              icon: Users,
              tone: "text-sky-600",
            },
            {
              label: "Leitos ocupados",
              value: `${pacientesAtivos.length}/${totalLeitos}`,
              icon: BedDouble,
              tone: "text-indigo-600",
            },
            {
              label: "Altas hoje",
              value: altasHoje,
              icon: LogOut,
              tone: "text-emerald-600",
            },
            {
              label: "Visitas em andamento",
              value: visitasAtivas.length,
              icon: UserCheck,
              tone: "text-amber-600",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Card
                key={card.label}
                className="flex items-center justify-between rounded-2xl border-slate-200/80 p-4 dark:border-slate-800"
              >
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {card.label}
                  </p>
                  <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                    {card.value}
                  </p>
                </div>
                <Icon className={cn("h-7 w-7", card.tone)} />
              </Card>
            );
          })}
        </div>

        {tab === "acolhimento" && (
          <RecepcaoAcolhimentoTab pacientes={pacientes} usuario={usuario} />
        )}
        {tab === "calendario" && (
          <CalendarioInternacoesTab mode="recepcao" pacientes={pacientes} />
        )}

        {tab === "relatorio" && <RecepcaoRelatorioTab usuario={usuario} />}
        {tab === "pertences" && <TermoPertencesTab origem="Recepção" />}
        {tab === "alta_segura" && <AltaSeguraTab origem="Recepção" />}

        {tab === "pacientes" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Pacientes
                </h2>
                <p className="text-xs text-slate-500">
                  {pacientesAtivos.length} ativo(s) · {altasHoje} alta(s) hoje
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar paciente, prontuário, ala ou leito"
                    className="h-9 w-full pl-8 text-xs sm:w-72"
                  />
                </div>
                <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                  <SelectTrigger className="h-9 w-[150px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativos">Ativos</SelectItem>
                    <SelectItem value="altas">Altas</SelectItem>
                    <SelectItem value="todos">Todos</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Paciente</TableHead>
                    <TableHead>Prontuário</TableHead>
                    <TableHead>Nascimento / Idade</TableHead>
                    <TableHead>Ala / Leito</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Alta</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pacientesFiltrados.map((paciente) => (
                    <TableRow key={paciente.id}>
                      <TableCell>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {paciente.nome}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {paciente.foto ? "Com foto" : "Sem foto"}
                        </p>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {paciente.prontuario || "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {fmtDate(paciente.data_nascimento)}
                        {paciente.idade ? ` · ${paciente.idade} anos` : ""}
                      </TableCell>
                      <TableCell className="text-xs">
                        {paciente.alaNome || "—"} / {paciente.leito || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            statusPaciente(paciente) === "Alta"
                              ? "border-slate-200 bg-slate-100 text-slate-600"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700"
                          }
                        >
                          {statusPaciente(paciente)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {fmtDate(paciente.dataAlta)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => abrirEditarPaciente(paciente)}
                            title="Editar paciente"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          {statusPaciente(paciente) !== "Alta" ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => abrirTransferencia(paciente)}
                                title="Transferir de ala/leito"
                              >
                                <ArrowLeftRight className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-rose-200 text-rose-600"
                                onClick={() => darAlta(paciente)}
                                title="Dar alta"
                              >
                                <LogOut className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-emerald-200 text-emerald-700"
                              onClick={() => reinternar(paciente)}
                              title="Reinternar"
                            >
                              <LogIn className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {pacientesFiltrados.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-8 text-center text-sm text-slate-500"
                      >
                        Nenhum paciente encontrado.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        )}

        {tab === "leitos" && (
          <div className="grid gap-4 lg:grid-cols-2">
            {alas.map((ala) => {
              const ocupados = pacientesAtivos.filter((paciente) =>
                pacienteNaAla(paciente, ala)
              );
              const total = Number(ala.leitos) || 0;
              const livres = Math.max(0, total - ocupados.length);
              return (
                <Card
                  key={ala.id}
                  className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800"
                >
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                        <Building2 className="h-4 w-4 text-sky-600" />
                        {ala.nome}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {ala.descricao || "Ala de internação"}
                      </p>
                    </div>
                    <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-700">
                      {ocupados.length}/{total} leitos
                    </Badge>
                  </div>

                  <div className="mb-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-slate-200 p-2">
                      <p className="text-[10px] text-slate-500">Ocupados</p>
                      <p className="text-lg font-bold text-slate-900 dark:text-white">
                        {ocupados.length}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2">
                      <p className="text-[10px] text-slate-500">Livres</p>
                      <p className="text-lg font-bold text-emerald-600">{livres}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2">
                      <p className="text-[10px] text-slate-500">Total</p>
                      <p className="text-lg font-bold text-slate-900 dark:text-white">
                        {total}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {ocupados.map((paciente) => (
                      <span
                        key={paciente.id}
                        className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-1 text-[10px] font-semibold text-sky-800"
                        title={`${paciente.nome} · Leito ${paciente.leito || "—"}`}
                      >
                        <BedDouble className="h-3 w-3" />
                        {paciente.leito || "S/L"} · {paciente.nome}
                      </span>
                    ))}
                    {Array.from({ length: livres }).map((_, index) => (
                      <span
                        key={`livre-${index}`}
                        className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2 py-1 text-[10px] font-semibold text-slate-500"
                      >
                        <DoorOpen className="h-3 w-3" />
                        Livre
                      </span>
                    ))}
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3 w-full border-sky-200 text-sky-700"
                    onClick={() => abrirNovoPaciente(ala)}
                  >
                    <Plus className="mr-2 h-3.5 w-3.5" />
                    Admitir nesta ala
                  </Button>
                </Card>
              );
            })}
            {alas.length === 0 && (
              <Card className="rounded-2xl border-slate-200/80 p-6 text-center text-sm text-slate-500">
                Nenhuma ala cadastrada. Cadastre as alas no módulo RT/Cadastros.
              </Card>
            )}
          </div>
        )}

        {tab === "visitas" && (
          <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Visitas
                </h2>
                <p className="text-xs text-slate-500">
                  {visitasAtivas.length} em andamento · {visitasValidas.length} no
                  histórico
                </p>
              </div>
              <div className="flex gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar visitante, paciente ou documento"
                    className="h-9 w-full pl-8 text-xs sm:w-72"
                  />
                </div>
                <Button
                  onClick={() => abrirNovaVisita()}
                  className="gap-1.5 bg-sky-600 text-white hover:bg-sky-700"
                >
                  <Plus className="h-4 w-4" />
                  Nova
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Paciente</TableHead>
                    <TableHead>Visitante</TableHead>
                    <TableHead>Documento</TableHead>
                    <TableHead>Entrada</TableHead>
                    <TableHead>Saída</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visitasFiltradas.map((visita) => (
                    <TableRow key={visita.id}>
                      <TableCell className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {visita.pacienteNome || "—"}
                        <p className="text-[10px] font-normal text-slate-500">
                          {visita.alaNome || "—"} / {visita.leito || "—"}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs">
                        {visita.visitanteNome || "—"}
                        <p className="text-[10px] text-slate-500">
                          {visita.parentesco || "—"}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs">
                        {visita.tipoDocumento || "RG"}{" "}
                        {visita.documentoNumero || "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {fmtDateTime(visita.dataHoraEntrada)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {fmtDateTime(visita.dataHoraSaida)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            String(visita.status) === "Em Andamento"
                              ? "border-amber-200 bg-amber-50 text-amber-700"
                              : "border-slate-200 bg-slate-100 text-slate-600"
                          }
                        >
                          {visita.status || "Em Andamento"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-blue-200 text-blue-700 hover:bg-blue-50"
                            onClick={() => setEtiquetaVisita(visita)}
                            title="Imprimir etiqueta adesiva do visitante"
                          >
                            <Printer className="mr-1 h-3.5 w-3.5" />
                            Etiqueta
                          </Button>
                          {String(visita.status) === "Em Andamento" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-emerald-200 text-emerald-700"
                              onClick={() => finalizarVisita(visita)}
                            >
                              <LogOut className="mr-1 h-3.5 w-3.5" />
                              Registrar saída
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {visitasFiltradas.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-8 text-center text-sm text-slate-500"
                      >
                        Nenhuma visita registrada.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        )}
      </div>

      <Dialog open={pacienteModalOpen} onOpenChange={setPacienteModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-sky-600" />
              {editingPaciente ? "Editar paciente" : "Admissão de paciente"}
            </DialogTitle>
            <DialogDescription>
              A Recepção cadastra e movimenta pacientes. Prescrição e prontuário
              clínico são do módulo Médico.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarPaciente} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Nome do paciente *</Label>
                <Input
                  value={pacienteForm.nome}
                  onChange={(e) =>
                    setPacienteForm((prev) => ({ ...prev, nome: e.target.value }))
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Prontuário</Label>
                <Input
                  value={pacienteForm.prontuario}
                  onChange={(e) =>
                    setPacienteForm((prev) => ({
                      ...prev,
                      prontuario: e.target.value,
                    }))
                  }
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Data de nascimento</Label>
                <Input
                  type="date"
                  value={pacienteForm.dataNascimento}
                  onChange={(e) =>
                    setPacienteForm((prev) => ({
                      ...prev,
                      dataNascimento: e.target.value,
                    }))
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Idade</Label>
                <Input
                  type="number"
                  min="0"
                  value={pacienteForm.idade}
                  onChange={(e) =>
                    setPacienteForm((prev) => ({ ...prev, idade: e.target.value }))
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Ala</Label>
                <Select
                  value={pacienteForm.alaId || "nenhuma"}
                  onValueChange={(value) =>
                    setPacienteForm((prev) => ({
                      ...prev,
                      alaId: value === "nenhuma" ? "" : value,
                    }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Selecione a ala" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhuma">Sem ala</SelectItem>
                    {alas.map((ala) => (
                      <SelectItem key={ala.id} value={ala.id}>
                        {ala.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Leito</Label>
                <Input
                  value={pacienteForm.leito}
                  onChange={(e) =>
                    setPacienteForm((prev) => ({ ...prev, leito: e.target.value }))
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={pacienteForm.status}
                  onValueChange={(value) =>
                    setPacienteForm((prev) => ({ ...prev, status: value }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Ativo">Ativo</SelectItem>
                    <SelectItem value="Alta">Alta</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Observações administrativas</Label>
                <Textarea
                  value={pacienteForm.observacoes}
                  onChange={(e) =>
                    setPacienteForm((prev) => ({
                      ...prev,
                      observacoes: e.target.value,
                    }))
                  }
                  rows={2}
                  className="text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPacienteModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={savingPaciente}
                className="bg-sky-600 text-white hover:bg-sky-700"
              >
                {savingPaciente ? "Salvando..." : "Salvar paciente"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!transferPaciente}
        onOpenChange={(open) => !open && setTransferPaciente(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowLeftRight className="h-5 w-5 text-sky-600" />
              Transferir paciente
            </DialogTitle>
            <DialogDescription>
              {transferPaciente?.nome} · {transferPaciente?.alaNome || "Sem ala"} /{" "}
              {transferPaciente?.leito || "Sem leito"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Ala de destino *</Label>
              <Select value={transferAlaId} onValueChange={setTransferAlaId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Selecione a ala" />
                </SelectTrigger>
                <SelectContent>
                  {alas.map((ala) => (
                    <SelectItem key={ala.id} value={ala.id}>
                      {ala.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Novo leito</Label>
              <Input
                value={transferLeito}
                onChange={(e) => setTransferLeito(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferPaciente(null)}>
              Cancelar
            </Button>
            <Button
              className="bg-sky-600 text-white hover:bg-sky-700"
              onClick={salvarTransferencia}
            >
              Transferir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={visitaModalOpen} onOpenChange={setVisitaModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-sky-600" />
              Entrada de visitante
            </DialogTitle>
            <DialogDescription>
              Registre a entrada e a saída do visitante.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarVisita} className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Paciente *</Label>
              <Select
                value={visitaForm.pacienteId}
                onValueChange={(value) =>
                  setVisitaForm((prev) => ({ ...prev, pacienteId: value }))
                }
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Selecione o paciente" />
                </SelectTrigger>
                <SelectContent>
                  {pacientesAtivos.map((paciente) => (
                    <SelectItem key={paciente.id} value={paciente.id}>
                      {paciente.nome} · {paciente.alaNome || "Sem ala"} /{" "}
                      {paciente.leito || "S/L"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {restricoesPacienteVisita.length > 0 && (
              <div className="rounded-xl border-2 border-rose-400 bg-rose-50 p-3 text-xs text-rose-950 space-y-1.5">
                <p className="font-black uppercase tracking-wide text-rose-700">
                  ⚠ ATENÇÃO: RESTRIÇÃO DE VISITA ATIVA PARA ESTE PACIENTE
                </p>
                {restricoesPacienteVisita.map((r) => (
                  <div key={r.id} className="text-[11px] leading-snug">
                    <strong>{r.tipo}</strong>
                    {r.visitante_restrito ? ` (${r.visitante_restrito})` : ""}:{" "}
                    {r.motivo} —{" "}
                    <span className="text-rose-700 font-semibold">
                      {r.setor_origem || "Equipe"}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Visitante *</Label>
                <Input
                  value={visitaForm.visitanteNome}
                  onChange={(e) =>
                    setVisitaForm((prev) => ({
                      ...prev,
                      visitanteNome: e.target.value,
                    }))
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tipo de documento</Label>
                <Select
                  value={visitaForm.tipoDocumento}
                  onValueChange={(value) =>
                    setVisitaForm((prev) => ({
                      ...prev,
                      tipoDocumento: value,
                    }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RG">RG</SelectItem>
                    <SelectItem value="CPF">CPF</SelectItem>
                    <SelectItem value="CNH">CNH</SelectItem>
                    <SelectItem value="Outro">Outro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Documento *</Label>
                <Input
                  value={visitaForm.documentoNumero}
                  onChange={(e) =>
                    setVisitaForm((prev) => ({
                      ...prev,
                      documentoNumero: e.target.value,
                    }))
                  }
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Parentesco</Label>
                <Input
                  value={visitaForm.parentesco}
                  onChange={(e) =>
                    setVisitaForm((prev) => ({
                      ...prev,
                      parentesco: e.target.value,
                    }))
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Observações</Label>
                <Input
                  value={visitaForm.observacoes}
                  onChange={(e) =>
                    setVisitaForm((prev) => ({
                      ...prev,
                      observacoes: e.target.value,
                    }))
                  }
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setVisitaModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={savingVisita || Boolean(visitaBloqueadaPorRestricao)}
                className="bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {visitaBloqueadaPorRestricao
                  ? "Visita Bloqueada"
                  : savingVisita
                  ? "Salvando..."
                  : "Registrar entrada"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <EtiquetaVisitanteModal
        visita={etiquetaVisita}
        onClose={() => setEtiquetaVisita(null)}
      />
    </div>
  );
}
