import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { normalizeSearch } from "@/utils/searchUtils";
import PacienteFotoCapture from "@/components/shared/PacienteFotoCapture";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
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
  CheckCircle2,
  Clock,
  FileCheck2,
  Plus,
  Printer,
  Search,
  Send,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

const ORIGENS_CHEGADA = [
  "Demanda espontânea",
  "SAMU / Ambulância",
  "UPA / Pronto-Socorro",
  "CROSS / Regulação",
  "Transferência externa",
  "Ordem Judicial",
  "Retorno / Reinternação",
  "Outro",
];

const PRIORIDADES = ["Normal", "Prioritária", "Urgente"];

const DOCS_PADRAO = {
  rg: false,
  cpf: false,
  cns: false,
  comprovante: false,
  guia: false,
  xerox: false,
  sem_documentos: false,
};

const DOCS_LABELS = [
  { key: "rg", label: "RG" },
  { key: "cpf", label: "CPF" },
  { key: "cns", label: "Cartão SUS (CNS)" },
  { key: "comprovante", label: "Comprovante residência" },
  { key: "guia", label: "Guia / Encaminhamento" },
  { key: "xerox", label: "Xerox arquivado" },
  { key: "sem_documentos", label: "Sem documentos" },
];

const FORM_INICIAL = {
  paciente_id: "",
  paciente_nome: "",
  cpf: "",
  rg: "",
  cns: "",
  data_nascimento: "",
  nome_mae: "",
  telefone: "",
  municipio: "",
  acompanhante_nome: "",
  acompanhante_parentesco: "",
  acompanhante_telefone: "",
  origem_chegada: "Demanda espontânea",
  prioridade: "Normal",
  motivo_chegada: "",
  observacoes: "",
  prontuario_liberado: "",
  foto: "",
  docs: { ...DOCS_PADRAO },
};

function fmtHora(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function fmtDataHora(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function parseDocs(raw) {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return { ...DOCS_PADRAO, ...(parsed || {}) };
  } catch {
    return { ...DOCS_PADRAO };
  }
}

function gerarCodigoAtendimento(existentes = []) {
  const hoje = new Date();
  const ymd = `${hoje.getFullYear()}${String(hoje.getMonth() + 1).padStart(
    2,
    "0"
  )}${String(hoje.getDate()).padStart(2, "0")}`;
  const prefixo = `ATD-${ymd}-`;
  let max = 0;
  existentes.forEach((item) => {
    const cod = String(item?.codigo_atendimento || "");
    if (cod.startsWith(prefixo)) {
      const n = parseInt(cod.slice(prefixo.length), 10);
      if (!Number.isNaN(n) && n > max) max = n;
    }
  });
  return `${prefixo}${String(max + 1).padStart(3, "0")}`;
}

function badgeStatus(status) {
  if (status === "Internado")
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "Recusado")
    return "bg-rose-50 text-rose-700 border-rose-200";
  if (status === "Liberado")
    return "bg-slate-100 text-slate-700 border-slate-200";
  if (status === "Em acolhimento no NIR")
    return "bg-blue-50 text-blue-700 border-blue-200";
  if (status === "Aguardando NIR")
    return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-slate-50 text-slate-700 border-slate-200";
}

export default function RecepcaoAcolhimentoTab({ pacientes = [], usuario = {} }) {
  const queryClient = useQueryClient();
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("ativos");
  const [modalOpen, setModalOpen] = useState(false);
  const [buscaExistente, setBuscaExistente] = useState("");
  const [form, setForm] = useState(FORM_INICIAL);
  const [saving, setSaving] = useState(false);
  const [fichaPrint, setFichaPrint] = useState(null);

  const { data: atendimentos = [] } = useQuery({
    queryKey: ["recepcao-atendimentos"],
    queryFn: async () => {
      try {
        const list = await db.entities.RecepcaoAtendimento.list("-hora_chegada");
        return Array.isArray(list) ? list : [];
      } catch {
        try {
          const list = await db.entities.RecepcaoAtendimento.list();
          return Array.isArray(list) ? list : [];
        } catch {
          return [];
        }
      }
    },
    refetchInterval: 4000,
  });

  const listaLimpa = useMemo(
    () =>
      (atendimentos || [])
        .filter((a) => !a.deleted_at)
        .sort((a, b) =>
          String(b.hora_chegada || b.created_at || "").localeCompare(
            String(a.hora_chegada || a.created_at || "")
          )
        ),
    [atendimentos]
  );

  const kpis = useMemo(() => {
    const hoje = new Date().toISOString().slice(0, 10);
    const doDia = listaLimpa.filter(
      (a) => String(a.hora_chegada || a.created_at || "").slice(0, 10) === hoje
    );
    return {
      naRecepcao: listaLimpa.filter((a) => a.status === "Na Recepção").length,
      aguardandoNir: listaLimpa.filter((a) => a.status === "Aguardando NIR")
        .length,
      emNir: listaLimpa.filter((a) => a.status === "Em acolhimento no NIR")
        .length,
      internadosHoje: doDia.filter((a) => a.status === "Internado").length,
      recusadosHoje: doDia.filter(
        (a) => a.status === "Recusado" || a.status === "Liberado"
      ).length,
    };
  }, [listaLimpa]);

  const filtrados = useMemo(() => {
    const termo = normalizeSearch(busca);
    return listaLimpa.filter((item) => {
      if (
        filtroStatus === "ativos" &&
        ["Internado", "Recusado", "Liberado"].includes(item.status)
      ) {
        return false;
      }
      if (
        filtroStatus !== "ativos" &&
        filtroStatus !== "todos" &&
        item.status !== filtroStatus
      ) {
        return false;
      }
      if (!termo) return true;
      return [
        item.codigo_atendimento,
        item.paciente_nome,
        item.cpf,
        item.cns,
        item.prontuario_liberado,
        item.origem_chegada,
        item.acompanhante_nome,
      ].some((c) => normalizeSearch(c).includes(termo));
    });
  }, [listaLimpa, busca, filtroStatus]);

  const sugestoesPacientes = useMemo(() => {
    const termo = normalizeSearch(buscaExistente);
    if (!termo || termo.length < 2) return [];
    return (pacientes || [])
      .filter((p) => !p.deleted_at)
      .filter((p) =>
        [p.nome, p.cpf, p.cns, p.prontuario].some((c) =>
          normalizeSearch(c).includes(termo)
        )
      )
      .slice(0, 6);
  }, [pacientes, buscaExistente]);

  const abrirNovo = () => {
    setForm({ ...FORM_INICIAL, docs: { ...DOCS_PADRAO } });
    setBuscaExistente("");
    setModalOpen(true);
  };

  const selecionarPacienteExistente = (pac) => {
    setForm((prev) => ({
      ...prev,
      paciente_id: String(pac.id),
      paciente_nome: pac.nome || "",
      cpf: pac.cpf || "",
      rg: pac.rg || "",
      cns: pac.cns || "",
      data_nascimento: pac.dataNascimento || "",
      nome_mae: pac.nome_mae || "",
      telefone: pac.telefone || "",
      municipio: pac.municipio || "",
      prontuario_liberado: pac.prontuario || "",
      foto: pac.foto || "",
      origem_chegada: "Retorno / Reinternação",
    }));
    setBuscaExistente("");
    toast.info(
      pac.prontuario
        ? `Cadastro anterior encontrado — Prontuário ${pac.prontuario} reaproveitado.`
        : "Cadastro anterior carregado."
    );
  };

  const salvarChegada = async (enviarDiretoNir = false) => {
    if (!form.paciente_nome.trim()) {
      toast.error("Informe o nome do paciente.");
      return;
    }
    setSaving(true);
    try {
      const agora = new Date().toISOString();
      const codigo = gerarCodigoAtendimento(listaLimpa);
      await db.entities.RecepcaoAtendimento.create({
        codigo_atendimento: codigo,
        paciente_id: form.paciente_id || null,
        paciente_nome: form.paciente_nome.trim(),
        cpf: form.cpf.trim() || null,
        rg: form.rg.trim() || null,
        cns: form.cns.trim() || null,
        data_nascimento: form.data_nascimento || null,
        nome_mae: form.nome_mae.trim() || null,
        telefone: form.telefone.trim() || null,
        municipio: form.municipio.trim() || null,
        acompanhante_nome: form.acompanhante_nome.trim() || null,
        acompanhante_parentesco: form.acompanhante_parentesco.trim() || null,
        acompanhante_telefone: form.acompanhante_telefone.trim() || null,
        origem_chegada: form.origem_chegada,
        prioridade: form.prioridade,
        motivo_chegada: form.motivo_chegada.trim() || null,
        observacoes: form.observacoes.trim() || null,
        foto: form.foto || null,
        docs_json: JSON.stringify(form.docs),
        hora_chegada: agora,
        hora_encaminhado_nir: enviarDiretoNir ? agora : null,
        status: enviarDiretoNir ? "Aguardando NIR" : "Na Recepção",
        prontuario_liberado: form.prontuario_liberado || null,
        recepcionista_nome: usuario?.nome || "Recepção",
        created_at: agora,
      });

      await queryClient.invalidateQueries({
        queryKey: ["recepcao-atendimentos"],
      });
      setModalOpen(false);
      toast.success(
        enviarDiretoNir
          ? `Chegada ${codigo} registrada e enviada ao NIR!`
          : `Pré-cadastro ${codigo} registrado na Recepção.`
      );
    } catch (error) {
      toast.error(`Erro ao registrar chegada: ${error?.message || error}`);
    } finally {
      setSaving(false);
    }
  };

  const encaminharAoNir = async (item) => {
    try {
      await db.entities.RecepcaoAtendimento.update(item.id, {
        status: "Aguardando NIR",
        hora_encaminhado_nir: new Date().toISOString(),
      });
      await queryClient.invalidateQueries({
        queryKey: ["recepcao-atendimentos"],
      });
      toast.success(
        `${item.paciente_nome} encaminhado(a) ao NIR! Horário registrado.`
      );
    } catch (error) {
      toast.error(`Erro ao encaminhar ao NIR: ${error?.message || error}`);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPIs do dia */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Na Recepção", value: kpis.naRecepcao, icon: Clock },
          { label: "Aguardando NIR", value: kpis.aguardandoNir, icon: Send },
          {
            label: "Em acolhimento (NIR)",
            value: kpis.emNir,
            icon: UserCheck,
          },
          {
            label: "Internados hoje",
            value: kpis.internadosHoje,
            icon: CheckCircle2,
          },
          {
            label: "Recusados / Liberados",
            value: kpis.recusadosHoje,
            icon: XCircle,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Card
              key={card.label}
              className="flex items-center justify-between rounded-2xl border-slate-200/80 p-4"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {card.label}
                </p>
                <p className="mt-1 text-2xl font-black text-slate-900">
                  {card.value}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Icon className="h-5 w-5" />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Barra de ações + Tabela */}
      <Card className="rounded-2xl border-slate-200/80 p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Chegada / Pré-cadastro da Recepção
            </h2>
            <p className="text-xs text-slate-500">
              Registre a chegada, confira a documentação (xerox) e encaminhe ao NIR. O nº de prontuário definitivo é liberado pelo NIR após avaliação.
            </p>
          </div>
          <Button
            size="sm"
            onClick={abrirNovo}
            className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700 shrink-0"
          >
            <Plus className="h-4 w-4" /> Registrar chegada
          </Button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome, código ATD, CPF, CNS ou prontuário..."
              className="h-9 pl-8 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "ativos", label: "Em andamento" },
              { id: "Aguardando NIR", label: "Aguardando NIR" },
              { id: "Internado", label: "Internados" },
              { id: "Recusado", label: "Recusados" },
              { id: "todos", label: "Todos" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltroStatus(f.id)}
                className={
                  filtroStatus === f.id
                    ? "rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    : "rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                }
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Atendimento</TableHead>
              <TableHead>Paciente</TableHead>
              <TableHead>Horários</TableHead>
              <TableHead>Prontuário</TableHead>
              <TableHead>Status / Desfecho</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtrados.map((item) => {
              const docs = parseDocs(item.docs_json);
              const docsOk = DOCS_LABELS.filter(
                (d) => d.key !== "sem_documentos" && docs[d.key]
              ).length;
              return (
                <TableRow key={item.id}>
                  <TableCell className="text-xs">
                    <div className="font-mono font-bold text-slate-900">
                      {item.codigo_atendimento || "ATD"}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {item.origem_chegada}
                    </div>
                    {item.prioridade === "Urgente" && (
                      <Badge className="mt-1 bg-rose-600 text-white border-0 text-[9.5px]">
                        Urgente
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-bold text-slate-900">
                      {item.paciente_nome}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {item.cpf ? `CPF: ${item.cpf}` : "CPF não inf."}
                      {item.cns ? ` · CNS: ${item.cns}` : ""}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {docs.sem_documentos
                        ? "Sem documentos"
                        : `${docsOk} doc(s) conferido(s)${
                            docs.xerox ? " · Xerox ✔" : ""
                          }`}
                    </div>
                  </TableCell>
                  <TableCell className="text-[11px] font-mono text-slate-700 space-y-0.5">
                    <div>Chegada: {fmtHora(item.hora_chegada)}</div>
                    <div>
                      Enviado NIR:{" "}
                      {item.hora_encaminhado_nir
                        ? fmtHora(item.hora_encaminhado_nir)
                        : "—"}
                    </div>
                    <div>
                      Início NIR:{" "}
                      {item.hora_inicio_nir
                        ? fmtHora(item.hora_inicio_nir)
                        : "—"}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {item.prontuario_liberado ? (
                      <Badge className="bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold">
                        Nº {item.prontuario_liberado}
                      </Badge>
                    ) : (
                      <span className="text-[11px] italic text-slate-400">
                        Aguardando NIR
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    <Badge
                      variant="outline"
                      className={badgeStatus(item.status)}
                    >
                      {item.status}
                    </Badge>
                    {item.ala_nome && item.status === "Internado" && (
                      <div className="mt-1 text-[10.5px] font-semibold text-emerald-700">
                        {item.ala_nome}
                        {item.leito ? ` · Leito ${item.leito}` : ""}
                      </div>
                    )}
                    {item.motivo_desfecho &&
                      (item.status === "Recusado" ||
                        item.status === "Liberado") && (
                        <div className="mt-1 max-w-[200px] truncate text-[10.5px] text-slate-500">
                          {item.motivo_desfecho}
                        </div>
                      )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1.5">
                      {item.status === "Na Recepção" && (
                        <Button
                          size="sm"
                          onClick={() => encaminharAoNir(item)}
                          className="h-8 gap-1 bg-blue-600 text-white hover:bg-blue-700 text-xs"
                        >
                          <Send className="h-3.5 w-3.5" /> Enviar ao NIR
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setFichaPrint(item)}
                        className="h-8 gap-1 text-xs"
                        title="Imprimir Ficha de Chegada / Admissão A4"
                      >
                        <Printer className="h-3.5 w-3.5" /> Ficha
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {filtrados.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-xs text-slate-500"
                >
                  Nenhuma chegada registrada para este filtro.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Modal Registrar Chegada / Pré-cadastro */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              Registrar Chegada — Pré-cadastro da Recepção
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              O horário de chegada é gravado automaticamente. O nº de prontuário só será liberado pelo NIR (ou reaproveitado se for retorno).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Busca rápida de paciente já cadastrado (Retorno/Reinternação) */}
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-3 space-y-2">
              <Label className="text-xs font-bold text-blue-900">
                Verificar se paciente já tem cadastro anterior (Retorno / Reinternação)
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={buscaExistente}
                  onChange={(e) => setBuscaExistente(e.target.value)}
                  placeholder="Digite nome, CPF, CNS ou prontuário para puxar dados..."
                  className="h-8 bg-white pl-8 text-xs"
                />
              </div>
              {sugestoesPacientes.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                  {sugestoesPacientes.map((pac) => (
                    <button
                      key={pac.id}
                      type="button"
                      onClick={() => selecionarPacienteExistente(pac)}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-blue-50 flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-bold text-slate-900">
                        {pac.nome}
                      </span>
                      <span className="font-mono text-[11px] text-blue-700">
                        {pac.prontuario
                          ? `Prontuário ${pac.prontuario}`
                          : "Sem prontuário"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {form.prontuario_liberado && (
                <p className="text-[11px] font-bold text-emerald-700">
                  ✔ Cadastro anterior vinculado — Prontuário{" "}
                  {form.prontuario_liberado} mantido.
                </p>
              )}
            </div>

            <PacienteFotoCapture
              value={form.foto}
              onChange={(val) => setForm((p) => ({ ...p, foto: val }))}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs font-semibold">
                  Nome completo do paciente *
                </Label>
                <Input
                  value={form.paciente_nome}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, paciente_nome: e.target.value }))
                  }
                  placeholder="Nome completo"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">CPF</Label>
                <Input
                  value={form.cpf}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, cpf: e.target.value }))
                  }
                  placeholder="000.000.000-00"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">RG</Label>
                <Input
                  value={form.rg}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, rg: e.target.value }))
                  }
                  placeholder="Nº do RG"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Cartão SUS (CNS)</Label>
                <Input
                  value={form.cns}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, cns: e.target.value }))
                  }
                  placeholder="15 dígitos do CNS"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Data de nascimento</Label>
                <Input
                  type="date"
                  value={form.data_nascimento}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, data_nascimento: e.target.value }))
                  }
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Nome da mãe</Label>
                <Input
                  value={form.nome_mae}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, nome_mae: e.target.value }))
                  }
                  placeholder="Nome da mãe"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Telefone / Município</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={form.telefone}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, telefone: e.target.value }))
                    }
                    placeholder="Telefone"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={form.municipio}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, municipio: e.target.value }))
                    }
                    placeholder="Município"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Origem da chegada</Label>
                <Select
                  value={form.origem_chegada}
                  onValueChange={(v) =>
                    setForm((p) => ({ ...p, origem_chegada: v }))
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORIGENS_CHEGADA.map((o) => (
                      <SelectItem key={o} value={o}>
                        {o}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Prioridade</Label>
                <Select
                  value={form.prioridade}
                  onValueChange={(v) =>
                    setForm((p) => ({ ...p, prioridade: v }))
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORIDADES.map((pr) => (
                      <SelectItem key={pr} value={pr}>
                        {pr}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">
                  Acompanhante / Responsável (Nome, Parentesco e Telefone)
                </Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Input
                    value={form.acompanhante_nome}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        acompanhante_nome: e.target.value,
                      }))
                    }
                    placeholder="Nome do acompanhante"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={form.acompanhante_parentesco}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        acompanhante_parentesco: e.target.value,
                      }))
                    }
                    placeholder="Parentesco (ex: Mãe)"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={form.acompanhante_telefone}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        acompanhante_telefone: e.target.value,
                      }))
                    }
                    placeholder="Telefone"
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              {/* Checklist de documentos */}
              <div className="space-y-2 sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <Label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileCheck2 className="h-3.5 w-3.5 text-blue-600" />
                  Checklist de Documentos e Xerox
                </Label>
                <div className="flex flex-wrap gap-2">
                  {DOCS_LABELS.map((doc) => {
                    const checked = Boolean(form.docs[doc.key]);
                    return (
                      <button
                        key={doc.key}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            docs: { ...p.docs, [doc.key]: !checked },
                          }))
                        }
                        className={
                          checked
                            ? "rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                            : "rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        }
                      >
                        {checked ? "✔ " : ""}
                        {doc.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Motivo da chegada / Observações</Label>
                <Textarea
                  rows={2}
                  value={form.motivo_chegada}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, motivo_chegada: e.target.value }))
                  }
                  placeholder="Resumo breve da chegada ou documentos pendentes..."
                  className="text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => salvarChegada(false)}
            >
              Salvar na Recepção
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => salvarChegada(true)}
              className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
            >
              <Send className="h-3.5 w-3.5" />
              {saving ? "Salvando..." : "Salvar e Enviar ao NIR"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Impressão Ficha de Chegada / Admissão A4 */}
      <Dialog
        open={Boolean(fichaPrint)}
        onOpenChange={(open) => !open && setFichaPrint(null)}
      >
        <DialogContent className="max-w-3xl max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-2xl">
          <style>{`
            @media print {
              body * { visibility: hidden !important; }
              #recepcao-ficha-print, #recepcao-ficha-print * { visibility: visible !important; }
              #recepcao-ficha-print {
                position: fixed !important; inset: 0 !important; width: 100% !important;
                margin: 0 !important; padding: 20px !important; background: #fff !important;
                box-shadow: none !important; border: none !important;
                -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
              }
            }
          `}</style>
          <DialogHeader className="flex flex-row items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <DialogTitle className="text-base font-black text-slate-900">
                Ficha de Chegada / Admissão (A4)
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Registro de horários Recepção ⇄ NIR e documentação conferida.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2 pr-6">
              <Button
                type="button"
                onClick={() => window.print()}
                className="h-9 gap-1.5 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
              >
                <Printer className="h-4 w-4" /> Imprimir (A4)
              </Button>
            </div>
          </DialogHeader>
          {fichaPrint && (
            <div className="flex-1 overflow-y-auto p-5 bg-slate-50">
              {(() => {
                const cfg = getReceitaHeaderConfig();
                const logo = getReceitaLogoSrc(cfg);
                const docs = parseDocs(fichaPrint.docs_json);
                return (
                  <div
                    id="recepcao-ficha-print"
                    className="mx-auto max-w-[780px] space-y-4 rounded-xl border border-slate-200 bg-white p-7 text-slate-900"
                  >
                    <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={logo}
                          alt="Brasão Oficial"
                          className="h-14 w-auto max-w-[130px] object-contain"
                        />
                        <div className="space-y-0.5">
                          <p className="text-[11px] font-black uppercase">
                            {cfg.governo}
                          </p>
                          <p className="text-[10px] font-bold uppercase text-slate-700">
                            {cfg.secretaria}
                          </p>
                          <p className="text-sm font-black uppercase">
                            {cfg.unidade}
                          </p>
                          <p className="text-[9.5px] text-slate-600">
                            CNES: {cfg.cnes} · {cfg.endereco}
                          </p>
                        </div>
                      </div>
                      <div className="border-l border-slate-300 pl-3 text-right">
                        <span className="inline-block rounded border-2 border-slate-900 px-2 py-0.5 text-[10px] font-black uppercase">
                          RECEPÇÃO / NIR
                        </span>
                        <p className="mt-1 font-mono text-xs font-black">
                          {fichaPrint.codigo_atendimento}
                        </p>
                        <p className="font-mono text-[11px] font-bold text-blue-800">
                          {fichaPrint.prontuario_liberado
                            ? `Prontuário: ${fichaPrint.prontuario_liberado}`
                            : "Prontuário: Pendente"}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-300 p-3 text-xs">
                      <div className="col-span-2">
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          Paciente
                        </span>
                        <p className="text-sm font-black">
                          {fichaPrint.paciente_nome}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          CPF / RG
                        </span>
                        <p className="font-semibold">
                          {fichaPrint.cpf || "—"} · {fichaPrint.rg || "—"}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          Cartão SUS (CNS)
                        </span>
                        <p className="font-semibold">
                          {fichaPrint.cns || "—"}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          Mãe
                        </span>
                        <p className="font-semibold">
                          {fichaPrint.nome_mae || "—"}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          Município / Telefone
                        </span>
                        <p className="font-semibold">
                          {fichaPrint.municipio || "—"} ·{" "}
                          {fichaPrint.telefone || "—"}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          Acompanhante / Responsável
                        </span>
                        <p className="font-semibold">
                          {fichaPrint.acompanhante_nome || "Desacompanhado"}
                          {fichaPrint.acompanhante_parentesco
                            ? ` (${fichaPrint.acompanhante_parentesco})`
                            : ""}
                          {fichaPrint.acompanhante_telefone
                            ? ` · Tel: ${fichaPrint.acompanhante_telefone}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs">
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Chegada
                        </span>
                        <strong className="font-mono">
                          {fmtDataHora(fichaPrint.hora_chegada)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Enviado ao NIR
                        </span>
                        <strong className="font-mono">
                          {fmtDataHora(fichaPrint.hora_encaminhado_nir)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Início NIR
                        </span>
                        <strong className="font-mono">
                          {fmtDataHora(fichaPrint.hora_inicio_nir)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                          Desfecho
                        </span>
                        <strong>{fichaPrint.status}</strong>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-300 p-3 text-xs space-y-1">
                      <p className="text-[10px] font-black uppercase text-slate-600">
                        Documentação conferida na Recepção
                      </p>
                      <p>
                        {DOCS_LABELS.filter((d) => docs[d.key])
                          .map((d) => `☑ ${d.label}`)
                          .join("   ") || "Nenhum documento assinalado."}
                      </p>
                    </div>

                    {fichaPrint.motivo_chegada && (
                      <div className="rounded-lg border border-slate-300 p-3 text-xs">
                        <p className="text-[10px] font-black uppercase text-slate-600">
                          Observações / Motivo da chegada
                        </p>
                        <p className="mt-1">{fichaPrint.motivo_chegada}</p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs">
                      <div className="border-t border-slate-900 pt-1.5">
                        <p className="font-bold">
                          {fichaPrint.recepcionista_nome || "Recepção"}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Responsável pela Recepção
                        </p>
                      </div>
                      <div className="border-t border-slate-900 pt-1.5">
                        <p className="font-bold">
                          {fichaPrint.regulador_nir_nome || "Equipe NIR"}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Núcleo Interno de Regulação (NIR)
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

