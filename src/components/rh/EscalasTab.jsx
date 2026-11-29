import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  listarEscalas,
  listarItensEscala,
  salvarEscala,
  excluirEscala,
} from "@/api/rhService";
import { addDaysISO, diasEntre, hojeISO } from "@/utils/medicoUtils";
import {
  EQUIPES,
  STATUS_ESCALA,
  TURNOS_ESCALA,
  chaveEscala,
  datasDoPeriodo,
  detectarConflitos,
  diaDaSemanaCurto,
  formatarDataCurta,
  formatarPeriodo,
  funcionariosDaEquipe,
  resumoEscala,
  rotuloEquipe,
  turnoInfo,
} from "@/utils/escalaUtils";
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
  AlertTriangle,
  CalendarDays,
  Check,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function ehFimDeSemana(iso) {
  const data = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  const dia = data.getUTCDay();
  return dia === 0 || dia === 6;
}

function criarFormInicial() {
  const inicio = hojeISO();
  return {
    nome: "",
    equipe: "enfermagem",
    setor: "",
    dataInicio: inicio,
    dataFim: addDaysISO(inicio, 6),
    turnoPadrao: "diurno",
    status: "Publicada",
    observacoes: "",
    selecionados: [],
    celulas: {},
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function EscalasTab({
  usuarios = [],
  setores = [],
  currentUser,
  podeGerenciar = true,
}) {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [searchEscala, setSearchEscala] = useState("");
  const [searchFuncionario, setSearchFuncionario] = useState("");
  const [filtroEquipe, setFiltroEquipe] = useState("todas");
  const [form, setForm] = useState(criarFormInicial);

  const { data: escalas = [] } = useQuery({
    queryKey: ["rh-escalas"],
    queryFn: listarEscalas,
  });

  const { data: itens = [] } = useQuery({
    queryKey: ["rh-escala-itens"],
    queryFn: listarItensEscala,
  });

  const datas = useMemo(
    () => datasDoPeriodo(form.dataInicio, form.dataFim),
    [form.dataInicio, form.dataFim]
  );

  const funcionariosEquipe = useMemo(
    () =>
      funcionariosDaEquipe(usuarios, form.equipe).filter(
        (funcionario) =>
          String(funcionario.status_funcionario || "Ativo") !== "Desligado"
      ),
    [usuarios, form.equipe]
  );

  const funcionariosFiltrados = useMemo(() => {
    const termo = String(searchFuncionario || "").trim().toLowerCase();
    if (!termo) return funcionariosEquipe;
    return funcionariosEquipe.filter((funcionario) =>
      `${funcionario.nome || ""} ${funcionario.perfil || ""} ${
        funcionario.matricula || ""
      }`
        .toLowerCase()
        .includes(termo)
    );
  }, [funcionariosEquipe, searchFuncionario]);

  const escalasFiltradas = useMemo(() => {
    return (Array.isArray(escalas) ? escalas : []).filter((escala) => {
      if (escala.deleted_at) return false;
      if (filtroEquipe !== "todas" && escala.equipe !== filtroEquipe) return false;
      const termo = String(searchEscala || "").trim().toLowerCase();
      if (!termo) return true;
      return `${escala.nome || ""} ${escala.equipe || ""} ${escala.setor || ""}`
        .toLowerCase()
        .includes(termo);
    });
  }, [escalas, filtroEquipe, searchEscala]);

  const itensDaEscala = (escalaId) =>
    (Array.isArray(itens) ? itens : []).filter(
      (item) =>
        !item.deleted_at && String(item.escala_id) === String(escalaId)
    );

  const abrirNova = () => {
    setEditingId(null);
    setSearchFuncionario("");
    setForm(criarFormInicial());
    setModalOpen(true);
  };

  const abrirEdicao = (escala) => {
    const itensEscala = itensDaEscala(escala.id);
    const celulas = {};
    const selecionados = [];
    itensEscala.forEach((item) => {
      const funcionarioId = String(item.funcionario_id);
      if (!selecionados.includes(funcionarioId)) selecionados.push(funcionarioId);
      celulas[chaveEscala(funcionarioId, item.data)] = item.turno;
    });
    setEditingId(escala.id);
    setSearchFuncionario("");
    setForm({
      nome: escala.nome || "",
      equipe: escala.equipe || "enfermagem",
      setor: escala.setor || "",
      dataInicio: String(escala.data_inicio || hojeISO()).slice(0, 10),
      dataFim: String(escala.data_fim || hojeISO()).slice(0, 10),
      turnoPadrao: escala.turno_padrao || "diurno",
      status: escala.status || "Publicada",
      observacoes: escala.observacoes || "",
      selecionados,
      celulas,
    });
    setModalOpen(true);
  };

  const selecionarEquipe = (equipe) => {
    setForm((prev) => ({
      ...prev,
      equipe,
      selecionados: [],
      celulas: {},
    }));
  };

  const toggleFuncionario = (funcionario) => {
    setForm((prev) => {
      const id = String(funcionario.id);
      const ativo = prev.selecionados.includes(id);
      const selecionados = ativo
        ? prev.selecionados.filter((item) => item !== id)
        : [...prev.selecionados, id];
      const celulas = { ...prev.celulas };
      datasDoPeriodo(prev.dataInicio, prev.dataFim).forEach((data) => {
        const chave = chaveEscala(id, data);
        if (ativo) {
          delete celulas[chave];
        } else if (!celulas[chave]) {
          celulas[chave] = ehFimDeSemana(data)
            ? "folga"
            : prev.turnoPadrao || "diurno";
        }
      });
      return { ...prev, selecionados, celulas };
    });
  };

  const alterarCelula = (funcionarioId, data, turno) => {
    setForm((prev) => ({
      ...prev,
      celulas: {
        ...prev.celulas,
        [chaveEscala(funcionarioId, data)]: turno,
      },
    }));
  };

  const montarItensNovos = () => {
    const novos = [];
    form.selecionados.forEach((funcionarioId) => {
      const funcionario = usuarios.find(
        (item) => String(item.id) === String(funcionarioId)
      );
      if (!funcionario) return;
      if (String(funcionario.status_funcionario || "Ativo") === "Desligado") {
        return;
      }
      datas.forEach((data) => {
        const turno =
          form.celulas[chaveEscala(funcionarioId, data)] ||
          (ehFimDeSemana(data) ? "folga" : form.turnoPadrao || "diurno");
        if (turno === "folga") return;
        novos.push({
          funcionario_id: funcionarioId,
          funcionario_nome: funcionario.nome || "",
          data,
          turno,
          funcao: funcionario.perfil || "",
        });
      });
    });
    return novos;
  };

  const salvar = async () => {
    if (!form.nome.trim()) {
      toast.error("Informe o nome da escala.");
      return;
    }
    if (!form.equipe) {
      toast.error("Selecione a equipe.");
      return;
    }
    if (!form.dataInicio || !form.dataFim) {
      toast.error("Informe o período da escala.");
      return;
    }
    if (diasEntre(form.dataInicio, form.dataFim) < 0) {
      toast.error("A data final não pode ser anterior à data inicial.");
      return;
    }
    if (diasEntre(form.dataInicio, form.dataFim) > 30) {
      toast.error("O período máximo da escala é de 31 dias.");
      return;
    }
    if (form.selecionados.length === 0) {
      toast.error("Selecione pelo menos um funcionário.");
      return;
    }

    const itensNovos = montarItensNovos();
    if (itensNovos.length === 0) {
      toast.error("Defina pelo menos um plantão na escala.");
      return;
    }

    const conflitos = detectarConflitos({
      itensNovos,
      itensExistentes: itens,
      escalaId: editingId,
    });
    if (conflitos.length > 0) {
      const exemplos = conflitos
        .slice(0, 3)
        .map(
          (conflito) =>
            `${conflito.funcionario_nome || "Funcionário"} em ${formatarDataCurta(
              conflito.data
            )}`
        )
        .join(", ");
      toast.error(
        `Conflito de escala: ${exemplos}. Verifique outra escala no mesmo dia.`
      );
      return;
    }

    setSaving(true);
    try {
      await salvarEscala({
        escala: {
          ...form,
          id: editingId,
          criadoPorId: currentUser?.id,
          criadoPorNome: currentUser?.nome,
        },
        itens: itensNovos,
        usuario: currentUser,
      });
      await queryClient.invalidateQueries({ queryKey: ["rh-escalas"] });
      await queryClient.invalidateQueries({ queryKey: ["rh-escala-itens"] });
      toast.success(
        editingId ? "Escala atualizada com sucesso." : "Escala criada com sucesso."
      );
      setModalOpen(false);
    } catch (error) {
      toast.error(`Erro ao salvar escala: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const remover = async (escala) => {
    if (
      !window.confirm(
        `Excluir a escala "${escala.nome}"? Os plantões vinculados serão removidos.`
      )
    ) {
      return;
    }
    try {
      await excluirEscala(escala.id);
      await queryClient.invalidateQueries({ queryKey: ["rh-escalas"] });
      await queryClient.invalidateQueries({ queryKey: ["rh-escala-itens"] });
      toast.success("Escala excluída.");
    } catch (error) {
      toast.error(`Erro ao excluir escala: ${error?.message || error}`);
    }
  };

  const imprimir = (escala) => {
    const escalaItens = itensDaEscala(escala.id);
    const funcionarios = Array.from(
      new Map(
        escalaItens.map((item) => [
          item.funcionario_id,
          item.funcionario_nome || "Funcionário",
        ])
      ).entries()
    );
    const datasEscala = datasDoPeriodo(escala.data_inicio, escala.data_fim);

    const mapa = new Map(
      escalaItens.map((item) => [
        `${item.funcionario_id}|${item.data}`,
        item.turno,
      ])
    );

    const janela = window.open("", "_blank", "width=1100,height=760");
    if (!janela) {
      toast.error("Libere pop-ups para imprimir a escala.");
      return;
    }

    const linhas = funcionarios
      .map(
        ([id, nome]) => `
          <tr>
            <td>${escapeHtml(nome)}</td>
            ${datasEscala
              .map((data) => {
                const turno = mapa.get(`${id}|${data}`);
                return `<td>${turno ? escapeHtml(turnoInfo(turno).label) : "—"}</td>`;
              })
              .join("")}
          </tr>`
      )
      .join("");

    janela.document.write(`
      <html>
        <head>
          <title>Escala — ${escapeHtml(escala.nome)}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 32px; color: #0f172a; }
            h1 { font-size: 18px; margin: 0 0 4px; }
            .muted { color: #64748b; font-size: 12px; margin-bottom: 18px; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th, td { border: 1px solid #cbd5e1; padding: 6px; text-align: center; }
            th:first-child, td:first-child { text-align: left; width: 220px; }
            th { background: #f1f5f9; }
          </style>
        </head>
        <body>
          <h1>Escala — ${escapeHtml(escala.nome)}</h1>
          <div class="muted">
            Equipe: ${escapeHtml(rotuloEquipe(escala.equipe))} ·
            Período: ${escapeHtml(formatarPeriodo(escala.data_inicio, escala.data_fim))} ·
            Setor: ${escapeHtml(escala.setor || "Geral")}
          </div>
          <table>
            <thead>
              <tr>
                <th>Funcionário</th>
                ${datasEscala
                  .map(
                    (data) =>
                      `<th>${escapeHtml(diaDaSemanaCurto(data))}<br/>${escapeHtml(
                        formatarDataCurta(data)
                      )}</th>`
                  )
                  .join("")}
              </tr>
            </thead>
            <tbody>${linhas}</tbody>
          </table>
          <script>window.onload = () => window.print();</script>
        </body>
      </html>
    `);
    janela.document.close();
  };

  const resumoGeral = useMemo(() => {
    const ativos = (Array.isArray(itens) ? itens : []).filter(
      (item) => !item.deleted_at && String(item.status || "Ativo") !== "Cancelado"
    );
    return {
      escalas: (Array.isArray(escalas) ? escalas : []).filter((e) => !e.deleted_at)
        .length,
      publicadas: (Array.isArray(escalas) ? escalas : []).filter(
        (e) => !e.deleted_at && e.status === "Publicada"
      ).length,
      plantoes: ativos.length,
      funcionarios: new Set(ativos.map((item) => item.funcionario_id)).size,
    };
  }, [escalas, itens]);

  const equipeAtual = EQUIPES.find((equipe) => equipe.id === form.equipe);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Escalas", value: resumoGeral.escalas, icon: CalendarDays },
          { label: "Publicadas", value: resumoGeral.publicadas, icon: Check },
          { label: "Plantões", value: resumoGeral.plantoes, icon: CalendarDays },
          { label: "Funcionários escalados", value: resumoGeral.funcionarios, icon: Users },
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
              <Icon className="h-7 w-7 text-indigo-500" />
            </Card>
          );
        })}
      </div>

      <Card className="rounded-2xl border-slate-200/80 p-5 dark:border-slate-800">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Escalas de trabalho
            </h2>
            <p className="text-xs text-slate-500">
              Enfermagem junto com técnicos; farmácia junto com auxiliares.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchEscala}
                onChange={(e) => setSearchEscala(e.target.value)}
                placeholder="Buscar escala"
                className="h-9 w-full pl-8 text-xs sm:w-56"
              />
            </div>
            <Select value={filtroEquipe} onValueChange={setFiltroEquipe}>
              <SelectTrigger className="h-9 w-[170px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as equipes</SelectItem>
                {EQUIPES.map((equipe) => (
                  <SelectItem key={equipe.id} value={equipe.id}>
                    {equipe.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {podeGerenciar && (
              <Button
                onClick={abrirNova}
                className="h-9 gap-1.5 bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                Nova escala
              </Button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Escala</TableHead>
                <TableHead>Equipe</TableHead>
                <TableHead>Período</TableHead>
                <TableHead>Turno padrão</TableHead>
                <TableHead>Funcionários</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {escalasFiltradas.map((escala) => {
                const escalaItens = itensDaEscala(escala.id);
                const resumo = resumoEscala(escalaItens);
                return (
                  <TableRow key={escala.id}>
                    <TableCell className="font-semibold text-slate-800 dark:text-slate-100">
                      {escala.nome}
                      <p className="text-[10px] font-normal text-slate-500">
                        {escala.setor || "Geral"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {rotuloEquipe(escala.equipe)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {formatarPeriodo(escala.data_inicio, escala.data_fim)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {turnoInfo(escala.turno_padrao).label}
                    </TableCell>
                    <TableCell className="text-xs">
                      {resumo.funcionarios} pessoa(s) · {resumo.total} plantão(ões)
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          escala.status === "Publicada"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 bg-slate-100 text-slate-600"
                        }
                      >
                        {escala.status || "Publicada"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => imprimir(escala)}
                          title="Imprimir escala"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                        {podeGerenciar && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => abrirEdicao(escala)}
                              title="Editar escala"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-rose-200 text-rose-600"
                              onClick={() => remover(escala)}
                              title="Excluir escala"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {escalasFiltradas.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-sm text-slate-500"
                  >
                    Nenhuma escala encontrada.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[94vh] w-[96vw] max-w-[1400px] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-indigo-600" />
              {editingId ? "Editar escala" : "Nova escala"}
            </DialogTitle>
            <DialogDescription>
              Monte a escala por equipe. Enfermagem agrupa enfermeiros e técnicos;
              farmácia agrupa farmacêuticos e auxiliares.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5 lg:col-span-2">
                <Label className="text-xs">Nome da escala *</Label>
                <Input
                  value={form.nome}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, nome: e.target.value }))
                  }
                  placeholder="Ex: Escala Enfermagem — Semana 01"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Equipe *</Label>
                <Select value={form.equipe} onValueChange={selecionarEquipe}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EQUIPES.map((equipe) => (
                      <SelectItem key={equipe.id} value={equipe.id}>
                        {equipe.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Setor / Ala</Label>
                <Select
                  value={form.setor || "geral"}
                  onValueChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      setor: value === "geral" ? "" : value,
                    }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="geral">Geral</SelectItem>
                    {setores.map((setor) => (
                      <SelectItem key={setor} value={setor}>
                        {setor}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Início *</Label>
                <Input
                  type="date"
                  value={form.dataInicio}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, dataInicio: e.target.value }))
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Fim *</Label>
                <Input
                  type="date"
                  value={form.dataFim}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, dataFim: e.target.value }))
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Turno padrão</Label>
                <Select
                  value={form.turnoPadrao}
                  onValueChange={(value) =>
                    setForm((prev) => ({ ...prev, turnoPadrao: value }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TURNOS_ESCALA.filter((turno) => turno.id !== "folga").map(
                      (turno) => (
                        <SelectItem key={turno.id} value={turno.id}>
                          {turno.label} ({turno.inicio}–{turno.fim})
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(value) =>
                    setForm((prev) => ({ ...prev, status: value }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_ESCALA.map((status) => (
                      <SelectItem key={status} value={status}>
                        {status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2 text-xs text-indigo-800">
              <Users className="h-4 w-4" />
              <span className="font-semibold">{equipeAtual?.label}</span>
              <span className="text-indigo-600">{equipeAtual?.descricao}</span>
              <span className="ml-auto font-semibold">
                {datas.length} dia(s) · {form.selecionados.length} selecionado(s)
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Label className="text-xs">Funcionários e plantões</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={searchFuncionario}
                    onChange={(e) => setSearchFuncionario(e.target.value)}
                    placeholder="Buscar funcionário"
                    className="h-8 w-full pl-8 text-xs sm:w-56"
                  />
                </div>
              </div>

              <div className="max-h-[46vh] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900">
                    <TableRow>
                      <TableHead className="min-w-[220px]">Funcionário</TableHead>
                      {datas.map((data) => (
                        <TableHead key={data} className="text-center min-w-[110px]">
                          <div className="text-[10px] font-bold">
                            {diaDaSemanaCurto(data)}
                          </div>
                          <div className="text-[10px] font-normal text-slate-500">
                            {formatarDataCurta(data)}
                          </div>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {funcionariosFiltrados.map((funcionario) => {
                      const id = String(funcionario.id);
                      const selecionado = form.selecionados.includes(id);
                      return (
                        <TableRow
                          key={id}
                          className={cn(selecionado && "bg-indigo-50/40")}
                        >
                          <TableCell>
                            <button
                              type="button"
                              onClick={() => toggleFuncionario(funcionario)}
                              className="flex items-center gap-2 text-left"
                            >
                              <span
                                className={cn(
                                  "flex h-4 w-4 items-center justify-center rounded border",
                                  selecionado
                                    ? "border-indigo-600 bg-indigo-600 text-white"
                                    : "border-slate-300"
                                )}
                              >
                                {selecionado && <Check className="h-3 w-3" />}
                              </span>
                              <span>
                                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                                  {funcionario.nome}
                                </span>
                                <span className="block text-[10px] text-slate-500">
                                  {funcionario.perfil || "—"} ·{" "}
                                  {funcionario.matricula || "sem matrícula"}
                                </span>
                              </span>
                            </button>
                          </TableCell>
                          {datas.map((data) => (
                            <TableCell key={data} className="text-center">
                              <Select
                                value={
                                  form.celulas[chaveEscala(id, data)] ||
                                  (ehFimDeSemana(data) ? "folga" : form.turnoPadrao)
                                }
                                onValueChange={(value) =>
                                  alterarCelula(id, data, value)
                                }
                                disabled={!selecionado}
                              >
                                <SelectTrigger
                                  className={cn(
                                    "h-8 w-[104px] text-[11px]",
                                    !selecionado && "opacity-50"
                                  )}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {TURNOS_ESCALA.map((turno) => (
                                    <SelectItem key={turno.id} value={turno.id}>
                                      {turno.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                          ))}
                        </TableRow>
                      );
                    })}
                    {funcionariosFiltrados.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={datas.length + 1}
                          className="py-6 text-center text-xs text-slate-500"
                        >
                          Nenhum funcionário nesta equipe. Cadastre o funcionário no
                          perfil correto.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              <p className="text-[10px] text-slate-500">
                Fins de semana começam como folga. Você pode alterar cada dia
                individualmente. Conflitos com outra escala no mesmo dia são
                bloqueados.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Observações</Label>
              <Textarea
                value={form.observacoes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, observacoes: e.target.value }))
                }
                placeholder="Informações da escala, trocas autorizadas, observações gerais"
                rows={2}
              />
            </div>

            {diasEntre(form.dataInicio, form.dataFim) > 30 && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <AlertTriangle className="h-4 w-4" />
                O período máximo é de 31 dias.
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button
              onClick={salvar}
              disabled={saving}
              className="bg-indigo-600 font-bold text-white hover:bg-indigo-700"
            >
              {saving ? "Salvando..." : editingId ? "Salvar alterações" : "Criar escala"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default EscalasTab;
