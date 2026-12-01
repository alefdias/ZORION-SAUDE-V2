import { useMemo, useState } from "react";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
import { normalizeSearch } from "@/utils/searchUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  FileText,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";

const STORAGE_MEMOS_KEY = "zorion_enfermagem_memorandos_v1";
const STORAGE_ALTAS_IMPRESSAS_KEY = "zorion_enfermagem_altas_impressas_v1";

const TIPOS_MEMORANDO = [
  {
    id: "alta_farmacia",
    label: "Memorando de Alta para Farmácia",
    paraPadrao: "Farmácia Hospitalar / Satélite",
    assuntoPadrao: "Solicitação de Medicação de Alta Hospitalar",
    modelo:
      "Comunicamos à Farmácia que o(a) paciente acima identificado(a) recebeu alta médica e solicitamos a conferência, separação e dispensação das medicações de alta prescritas, bem como a devolução de eventuais sobras de medicação da unidade.",
  },
  {
    id: "solicitacao_farmacia",
    label: "Solicitação de Medicação / Material à Farmácia",
    paraPadrao: "Farmácia Hospitalar / Satélite",
    assuntoPadrao: "Solicitação Extraordinária de Medicação / Insumos",
    modelo:
      "Solicitamos com brevidade o fornecimento dos medicamentos/materiais abaixo relacionados para atendimento assistencial nesta ala, considerando a necessidade clínica imediata.",
  },
  {
    id: "comunicacao_interna",
    label: "Comunicação Interna (Diretoria / Coordenação / NIR)",
    paraPadrao: "Coordenação de Enfermagem / Diretoria / NIR",
    assuntoPadrao: "Comunicação Interna de Ocorrência / Fluxo Assistencial",
    modelo:
      "Vimos por meio deste comunicar a ocorrência / solicitação descrita abaixo para ciência e providências cabíveis junto à coordenação.",
  },
  {
    id: "manutencao",
    label: "Solicitação de Manutenção / Infraestrutura",
    paraPadrao: "Setor de Manutenção / Hotelaria Hospitalar",
    assuntoPadrao: "Solicitação de Reparo / Manutenção em Equipamento ou Leito",
    modelo:
      "Solicitamos avaliação técnica e reparo com urgência no equipamento/instalação abaixo descrito nesta unidade de internação, visando garantir a segurança do paciente e da equipe.",
  },
  {
    id: "multiprofissional",
    label: "Encaminhamento Multiprofissional (SS / TO / Psicologia)",
    paraPadrao: "Equipe Multiprofissional (Serviço Social / TO / Psicologia)",
    assuntoPadrao: "Solicitação de Avaliação Multiprofissional",
    modelo:
      "Solicitamos avaliação e acompanhamento multiprofissional para o(a) paciente acima identificado(a), conforme demanda observada pela equipe de Enfermagem.",
  },
  {
    id: "livre",
    label: "Memorando Livre / Personalizado",
    paraPadrao: "",
    assuntoPadrao: "",
    modelo: "",
  },
];

function gerarProximoNumeroMemo(memorandosExistentes = []) {
  const ano = new Date().getFullYear();
  let maior = 0;
  (memorandosExistentes || []).forEach((m) => {
    const match = String(m?.numero || "").match(/(\d+)\s*\/\s*(\d{4})/);
    if (match && Number(match[2]) === ano) {
      const seq = parseInt(match[1], 10);
      if (!Number.isNaN(seq) && seq > maior) maior = seq;
    }
  });
  return `MEMO Nº ${String(maior + 1).padStart(3, "0")}/${ano}-ENF`;
}

function carregarLista(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function fmtDataBR(iso) {
  if (!iso) return new Date().toLocaleDateString("pt-BR");
  const d = String(iso).slice(0, 10).split("-");
  if (d.length !== 3) return String(iso);
  return `${d[2]}/${d[1]}/${d[0]}`;
}

export default function MemorandosEnfermagemTab({
  altasMedicasPendentes = [],
  pacientes = [],
  usuario = {},
  onAbrirMemorandoAlta,
}) {
  const [memorandos, setMemorandos] = useState(() =>
    carregarLista(STORAGE_MEMOS_KEY)
  );
  const [altasImpressas, setAltasImpressas] = useState(() =>
    carregarLista(STORAGE_ALTAS_IMPRESSAS_KEY)
  );
  const [tipo, setTipo] = useState("alta_farmacia");
  const [numero, setNumero] = useState(() =>
    gerarProximoNumeroMemo(carregarLista(STORAGE_MEMOS_KEY))
  );
  const [deSetor, setDeSetor] = useState("Enfermagem");
  const [paraSetor, setParaSetor] = useState(TIPOS_MEMORANDO[0].paraPadrao);
  const [assunto, setAssunto] = useState(TIPOS_MEMORANDO[0].assuntoPadrao);
  const [corpo, setCorpo] = useState(TIPOS_MEMORANDO[0].modelo);
  const [pacienteId, setPacienteId] = useState("");
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [listaPacientesAberta, setListaPacientesAberta] = useState(false);
  const [memoPrint, setMemoPrint] = useState(null);

  const selecionarTipo = (novoTipo) => {
    setTipo(novoTipo);
    const meta = TIPOS_MEMORANDO.find((t) => t.id === novoTipo);
    if (meta) {
      setParaSetor(meta.paraPadrao);
      setAssunto(meta.assuntoPadrao);
      setCorpo(meta.modelo);
    }
  };

  const pacientesFiltrados = useMemo(() => {
    const termo = normalizeSearch(buscaPaciente);
    return (pacientes || [])
      .filter((p) => !p.deleted_at)
      .filter((p) => {
        if (!termo) return true;
        return [p.nome, p.prontuario, p.alaNome, p.leito].some((c) =>
          normalizeSearch(c).includes(termo)
        );
      })
      .slice(0, 60);
  }, [pacientes, buscaPaciente]);

  const pacienteSelecionado = useMemo(
    () => (pacientes || []).find((p) => String(p.id) === String(pacienteId)),
    [pacientes, pacienteId]
  );

  const marcarAltaImpressa = (altaId) => {
    setAltasImpressas((prev) => {
      const next = [...new Set([...prev, String(altaId)])];
      try {
        localStorage.setItem(STORAGE_ALTAS_IMPRESSAS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const salvarEVisualizar = (event) => {
    event.preventDefault();
    if (!paraSetor.trim() || !assunto.trim() || !corpo.trim()) {
      toast.error("Preencha Destinatário (Para), Assunto e Texto do memorando.");
      return;
    }
    const meta = TIPOS_MEMORANDO.find((t) => t.id === tipo);
    const registro = {
      id: `${Date.now()}`,
      numero: numero.trim() || gerarProximoNumeroMemo(memorandos),
      tipo,
      tipoLabel: meta?.label || "Memorando",
      deSetor: deSetor.trim() || "Enfermagem",
      paraSetor: paraSetor.trim(),
      assunto: assunto.trim(),
      corpo: corpo.trim(),
      paciente: pacienteSelecionado
        ? {
            id: pacienteSelecionado.id,
            nome: pacienteSelecionado.nome,
            prontuario: pacienteSelecionado.prontuario || "S/N",
            alaNome: pacienteSelecionado.alaNome || "—",
            leito: pacienteSelecionado.leito || "S/L",
          }
        : null,
      autorNome: usuario?.nome || "Enfermagem",
      autorCoren: usuario?.coren || "",
      createdAt: new Date().toISOString(),
    };

    const proximaLista = [registro, ...memorandos].slice(0, 100);
    setMemorandos(proximaLista);
    try {
      localStorage.setItem(STORAGE_MEMOS_KEY, JSON.stringify(proximaLista));
    } catch {
      // ignore
    }

    setNumero(gerarProximoNumeroMemo(proximaLista));
    setMemoPrint(registro);
    toast.success("Memorando salvo e pronto para impressão A4!");
  };

  const excluirMemo = (id) => {
    setMemorandos((prev) => {
      const next = prev.filter((m) => m.id !== id);
      try {
        localStorage.setItem(STORAGE_MEMOS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    toast.success("Memorando removido do histórico.");
  };

  const altasAindaPendentes = useMemo(
    () =>
      (altasMedicasPendentes || []).filter(
        (a) => !altasImpressas.includes(String(a.id))
      ),
    [altasMedicasPendentes, altasImpressas]
  );

  const cfg = getReceitaHeaderConfig();
  const logo = getReceitaLogoSrc(cfg);

  return (
    <div className="space-y-5">
      {/* 1. Pendentes de Impressão vindos do Médico (Altas Médicas) */}
      <Card className="rounded-2xl border-emerald-200 bg-emerald-50/50 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black text-emerald-950">
              <Clock className="h-4 w-4 text-emerald-700" />
              Memorandos Médicos de Alta — Pendentes para Imprimir (
              {altasAindaPendentes.length})
            </h2>
            <p className="text-xs text-emerald-800/90">
              Toda vez que o médico concede alta ao paciente, o memorando de alta aparece automaticamente aqui para a Enfermagem imprimir e levar à Farmácia.
            </p>
          </div>
          {altasMedicasPendentes.length > altasAindaPendentes.length && (
            <Badge
              variant="outline"
              className="bg-white text-emerald-700 border-emerald-200 text-[11px]"
            >
              {altasMedicasPendentes.length - altasAindaPendentes.length} já
              impresso(s)
            </Badge>
          )}
        </div>

        {altasMedicasPendentes.length === 0 ? (
          <div className="rounded-xl border border-emerald-200/70 bg-white/80 p-5 text-center text-xs text-slate-500">
            Nenhuma alta médica pendente de memorando no momento.
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {altasMedicasPendentes.map((alta) => {
              const pac = (pacientes || []).find(
                (p) => String(p.id) === String(alta.paciente_id)
              );
              const jaImpresso = altasImpressas.includes(String(alta.id));
              return (
                <div
                  key={alta.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white p-3.5 shadow-2xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-extrabold text-slate-900">
                        {pac?.nome || alta.paciente_nome}
                      </p>
                      {jaImpresso ? (
                        <Badge className="bg-slate-100 text-slate-600 border-0 text-[9.5px]">
                          Impresso
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-100 text-amber-800 border-0 text-[9.5px]">
                          Pendente
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Pront. {pac?.prontuario || alta.prontuario || "S/N"} ·{" "}
                      {pac?.alaNome || "—"} / Leito {pac?.leito || "S/L"}
                    </p>
                    <p className="text-[10.5px] font-semibold text-emerald-700 mt-0.5">
                      Alta {alta.tipo || "Hospitalar"} ·{" "}
                      {fmtDataBR(alta.data_prevista)} ·{" "}
                      {alta.profissional || "Médico"}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      onClick={() => {
                        marcarAltaImpressa(alta.id);
                        if (typeof onAbrirMemorandoAlta === "function") {
                          onAbrirMemorandoAlta(alta, pac);
                        }
                      }}
                      className="h-8 gap-1.5 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      {jaImpresso ? "Reimprimir" : "Imprimir Alta"}
                    </Button>
                    {!jaImpresso && (
                      <button
                        type="button"
                        onClick={() => marcarAltaImpressa(alta.id)}
                        className="inline-flex items-center justify-center gap-1 text-[10.5px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Marcar impresso
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* 2. Novo Memorando (vários tipos com cabeçalho/logo oficial) */}
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3 rounded-2xl border-slate-200/80 p-5">
          <div className="mb-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Plus className="h-4 w-4 text-blue-600" />
              Emitir Novo Memorando (com Logo Oficial)
            </h2>
            <p className="text-xs text-slate-500">
              Escolha o tipo de memorando para carregar o modelo pronto e imprima em A4 com o brasão institucional.
            </p>
          </div>

          <form onSubmit={salvarEVisualizar} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Tipo de Memorando</Label>
                <Select value={tipo} onValueChange={selecionarTipo}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_MEMORANDO.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Nº do Memorando</Label>
                <Input
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">De (Origem)</Label>
                <Input
                  value={deSetor}
                  onChange={(e) => setDeSetor(e.target.value)}
                  placeholder="Ex: Enfermagem — Ala R1M"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Para (Destino) *</Label>
                <Input
                  value={paraSetor}
                  onChange={(e) => setParaSetor(e.target.value)}
                  placeholder="Ex: Farmácia Hospitalar / Diretoria"
                  className="h-9 text-xs"
                  required
                />
              </div>
            </div>

            {/* Vínculo rápido por busca instantânea de paciente cadastrado */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-slate-800">
                  Vincular Paciente (opcional)
                </Label>
                {pacienteSelecionado && (
                  <button
                    type="button"
                    onClick={() => {
                      setPacienteId("");
                      setBuscaPaciente("");
                      setListaPacientesAberta(false);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    <X className="h-3 w-3" /> Remover vínculo
                  </button>
                )}
              </div>

              {pacienteSelecionado ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserCheck className="h-4 w-4 text-blue-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-blue-950">
                        {pacienteSelecionado.nome}
                      </p>
                      <p className="text-[11px] text-blue-800">
                        Pront. {pacienteSelecionado.prontuario || "S/N"} ·{" "}
                        {pacienteSelecionado.alaNome || "Sem ala"} / Leito{" "}
                        {pacienteSelecionado.leito || "S/L"}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={buscaPaciente}
                    onFocus={() => setListaPacientesAberta(true)}
                    onChange={(e) => {
                      setBuscaPaciente(e.target.value);
                      setListaPacientesAberta(true);
                    }}
                    placeholder="Digite o nome, prontuário ou ala e clique no paciente..."
                    className="h-9 bg-white pl-9 text-xs"
                  />
                  {listaPacientesAberta && (
                    <div className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-md divide-y divide-slate-100">
                      {pacientesFiltrados.length === 0 ? (
                        <p className="p-3 text-center text-xs text-slate-400">
                          Nenhum paciente encontrado para &ldquo;{buscaPaciente}&rdquo;.
                        </p>
                      ) : (
                        pacientesFiltrados.slice(0, 12).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setPacienteId(String(p.id));
                              setBuscaPaciente("");
                              setListaPacientesAberta(false);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900">
                                {p.nome}
                              </p>
                              <p className="text-[10.5px] text-slate-500">
                                {p.alaNome || "Sem ala"} / Leito {p.leito || "S/L"}
                              </p>
                            </div>
                            <span className="font-mono text-[10.5px] font-semibold text-blue-700 shrink-0">
                              Pront. {p.prontuario || "S/N"}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Assunto *</Label>
              <Input
                value={assunto}
                onChange={(e) => setAssunto(e.target.value)}
                placeholder="Assunto do memorando"
                className="h-9 text-xs"
                required
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Texto do Memorando *</Label>
              <Textarea
                rows={6}
                value={corpo}
                onChange={(e) => setCorpo(e.target.value)}
                placeholder="Escreva o conteúdo do memorando..."
                className="text-xs"
                required
              />
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                className="gap-1.5 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
              >
                <Printer className="h-4 w-4" />
                Salvar e Imprimir Memorando (A4)
              </Button>
            </div>
          </form>
        </Card>

        {/* 3. Histórico de Memorandos Emitidos */}
        <Card className="lg:col-span-2 rounded-2xl border-slate-200/80 p-5 space-y-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <FileText className="h-4 w-4 text-blue-600" />
              Histórico de Memorandos ({memorandos.length})
            </h2>
            <p className="text-xs text-slate-500">
              Reimprima memorandos emitidos anteriormente a qualquer momento.
            </p>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {memorandos.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                Nenhum memorando emitido ainda.
              </p>
            ) : (
              memorandos.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[10.5px] font-bold text-blue-700">
                        {m.numero}
                      </p>
                      <p className="truncate text-xs font-bold text-slate-900">
                        {m.assunto}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Para: {m.paraSetor}
                        {m.paciente ? ` · Pac.: ${m.paciente.nome}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-7 w-7"
                        title="Visualizar e Imprimir A4"
                        onClick={() => setMemoPrint(m)}
                      >
                        <Printer className="h-3.5 w-3.5 text-blue-600" />
                      </Button>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-7 w-7 border-rose-200 text-rose-600 hover:bg-rose-50"
                        title="Excluir do histórico"
                        onClick={() => excluirMemo(m.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    {fmtDataBR(m.createdAt)} · {m.tipoLabel}
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Modal de Impressão A4 (Memorando Geral com Logo Oficial SP/CAIS) */}
      <Dialog
        open={Boolean(memoPrint)}
        onOpenChange={(v) => !v && setMemoPrint(null)}
      >
        <DialogContent className="max-w-3xl max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-2xl">
          <style>{`
            @media print {
              body * { visibility: hidden !important; }
              #memorando-enf-print, #memorando-enf-print * { visibility: visible !important; }
              #memorando-enf-print {
                position: fixed !important; inset: 0 !important; width: 100% !important;
                margin: 0 !important; padding: 24px !important; background: #fff !important;
                box-shadow: none !important; border: none !important;
                -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
              }
            }
          `}</style>
          <DialogHeader className="flex flex-row items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
            <div>
              <DialogTitle className="text-base font-black text-slate-900">
                Visualizar e Imprimir Memorando (A4)
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                {memoPrint?.numero} · {memoPrint?.tipoLabel}
              </DialogDescription>
            </div>
            <div className="pr-6">
              <Button
                type="button"
                onClick={() => window.print()}
                className="h-9 gap-1.5 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
              >
                <Printer className="h-4 w-4" /> Imprimir (A4)
              </Button>
            </div>
          </DialogHeader>
          {memoPrint && (
            <div className="flex-1 overflow-y-auto bg-slate-50 p-5">
              <div
                id="memorando-enf-print"
                className="mx-auto max-w-[780px] space-y-5 rounded-xl border border-slate-200 bg-white p-8 text-slate-900"
              >
                <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3.5">
                  <div className="flex items-center gap-3.5">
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
                  <div className="border-l border-slate-300 pl-3 text-right shrink-0">
                    <span className="inline-block rounded border-2 border-slate-900 px-2 py-0.5 text-[10px] font-black uppercase">
                      MEMORANDO
                    </span>
                    <p className="mt-1 font-mono text-[11px] font-bold">
                      {memoPrint.numero}
                    </p>
                    <p className="font-mono text-[10.5px] text-slate-600">
                      {fmtDataBR(memoPrint.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500">
                      DE:
                    </span>{" "}
                    <strong>{memoPrint.deSetor}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500">
                      PARA:
                    </span>{" "}
                    <strong>{memoPrint.paraSetor}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[10px] font-bold uppercase text-slate-500">
                      ASSUNTO:
                    </span>{" "}
                    <strong>{memoPrint.assunto}</strong>
                  </div>
                </div>

                {memoPrint.paciente && (
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-300 p-3 text-xs">
                    <div className="col-span-2">
                      <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                        Paciente
                      </span>
                      <strong className="text-sm font-black">
                        {memoPrint.paciente.nome}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9.5px] font-bold uppercase text-slate-500">
                        Prontuário
                      </span>
                      <strong className="font-mono">
                        {memoPrint.paciente.prontuario}
                      </strong>
                    </div>
                    <div className="col-span-3 text-[11px] text-slate-600">
                      Ala: <strong>{memoPrint.paciente.alaNome}</strong> · Leito:{" "}
                      <strong>{memoPrint.paciente.leito}</strong>
                    </div>
                  </div>
                )}

                <div className="min-h-[180px] text-xs leading-relaxed whitespace-pre-line">
                  {memoPrint.corpo}
                </div>

                <div className="grid grid-cols-2 gap-8 pt-12 text-center text-xs">
                  <div className="border-t-2 border-slate-900 pt-2">
                    <p className="font-black uppercase">
                      {memoPrint.autorNome}
                    </p>
                    <p className="text-[10.5px] text-slate-600">
                      {memoPrint.autorCoren
                        ? `COREN ${memoPrint.autorCoren}`
                        : "Enfermagem"}{" "}
                      · Emissor
                    </p>
                  </div>
                  <div className="border-t-2 border-slate-900 pt-2">
                    <p className="font-black uppercase">
                      {memoPrint.paraSetor}
                    </p>
                    <p className="text-[10.5px] text-slate-600">
                      Recebido por / Carimbo e Data
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

