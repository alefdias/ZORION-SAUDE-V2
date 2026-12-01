import { useMemo, useState } from "react";
import {
  FileSignature,
  Plus,
  Printer,
  Trash2,
  Save,
  History,
  AlertCircle,
  Search,
  Database,
} from "lucide-react";
import catalogoAnvisa from "@/data/catalogoAnvisa.json";
import { normalizeSearch } from "@/utils/searchUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Prontuario } from "@/api/medicoService";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";

const STORAGE_KEY = "zorion_medico_memorandos_v1";

function loadMemorandos() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveMemorandos(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function gerarNumeroMemo(lista) {
  const ano = new Date().getFullYear();
  const seq = String((lista?.length || 0) + 1).padStart(3, "0");
  return `MEMO-${ano}/${seq}`;
}

function fmtDate(value) {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [ano, mes, dia] = iso.split("-");
  if (!ano || !mes || !dia) return String(value);
  return `${dia}/${mes}/${ano}`;
}

const URGENCIAS = [
  { id: "rotina", label: "Rotina" },
  { id: "prioritaria", label: "Prioritária" },
  { id: "urgencia", label: "Urgência Clínica" },
];

export function MemorandoCompraPanel({
  pacientes = [],
  doctor = {},
  medicamentos = [],
}) {
  const [historico, setHistorico] = useState(() => loadMemorandos());
  const [saving, setSaving] = useState(false);
  const [buscaAnvisa, setBuscaAnvisa] = useState("");

  const [form, setForm] = useState(() => ({
    tipoMemo: "compra",
    numero: gerarNumeroMemo(loadMemorandos()),
    data: new Date().toISOString().slice(0, 10),
    pacienteId: "",
    destinatario: "Diretoria Técnica / Setor de Compras / Farmácia Central",
    assunto: "Solicitação de Compra de Medicamento Não Padronizado / Indisponível",
    urgencia: "prioritaria",
    cid: "",
    diagnostico: "",
    justificativa: "",
    alternativasTentadas: "",
    itens: [
      {
        medicamento: "",
        concentracao: "",
        posologia: "",
        quantidade: "",
      },
    ],
  }));

  const statusNoHospitalMap = useMemo(() => {
    const map = new Map();
    (medicamentos || []).forEach((m) => {
      if (m?.deleted_at) return;
      const chave = [
        m.nome,
        m.concentracao || m.unidade_medida,
        m.apresentacao,
      ]
        .map((v) => normalizeSearch(v).replace(/\s+/g, " "))
        .join("|");
      map.set(chave, m.padronizado ? "Padronizado" : "Não Padronizado");
    });
    return map;
  }, [medicamentos]);

  const resultadosAnvisa = useMemo(() => {
    const termos = normalizeSearch(buscaAnvisa).split(/\s+/).filter(Boolean);
    if (termos.length === 0) return [];
    return catalogoAnvisa
      .filter((item) => {
        const texto = normalizeSearch(
          `${item.n} ${item.mc || ""} ${item.c} ${item.a} ${item.g} ${item.v}`
        );
        return termos.every((t) => texto.includes(t));
      })
      .slice(0, 10);
  }, [buscaAnvisa]);

  const adicionarDoAnvisa = (item) => {
    const concStr = [item.c, item.a, item.v].filter(Boolean).join(" · ");
    setForm((prev) => {
      const temLinhaVazia =
        prev.itens.length === 1 && !prev.itens[0].medicamento.trim();
      const novo = {
        medicamento: item.n,
        concentracao: concStr,
        posologia: "",
        quantidade: "",
      };
      return {
        ...prev,
        itens: temLinhaVazia ? [novo] : [...prev.itens, novo],
      };
    });
    setBuscaAnvisa("");
    toast.success(`${item.n} (${item.c}) adicionado ao memorando!`);
  };

  const trocarTipoMemo = (tipoMemo) => {
    setForm((prev) => ({
      ...prev,
      tipoMemo,
      destinatario:
        tipoMemo === "padronizacao"
          ? "Comissão de Farmácia e Terapêutica (CFT) / Farmácia Central / Diretoria Técnica"
          : "Diretoria Técnica / Setor de Compras / Farmácia Central",
      assunto:
        tipoMemo === "padronizacao"
          ? "Solicitação de Inclusão / Padronização de Medicamento no Hospital"
          : "Solicitação de Compra de Medicamento Não Padronizado / Indisponível",
    }));
  };

  const headerConfig = useMemo(() => getReceitaHeaderConfig(), []);
  const logoSrc = getReceitaLogoSrc(headerConfig);

  const pacienteSelecionado = useMemo(
    () => pacientes.find((p) => String(p.id) === String(form.pacienteId)) || null,
    [pacientes, form.pacienteId]
  );

  const handleSelectPaciente = (pacId) => {
    const pac = pacientes.find((p) => String(p.id) === String(pacId));
    setForm((prev) => ({
      ...prev,
      pacienteId: pacId,
      cid: pac?.cid || pac?.cid10 || prev.cid,
      diagnostico: pac?.diagnostico || pac?.observacoes || prev.diagnostico,
    }));
  };

  const addItem = () => {
    setForm((prev) => ({
      ...prev,
      itens: [
        ...prev.itens,
        { medicamento: "", concentracao: "", posologia: "", quantidade: "" },
      ],
    }));
  };

  const updateItem = (idx, field, value) => {
    setForm((prev) => ({
      ...prev,
      itens: prev.itens.map((it, i) => (i === idx ? { ...it, [field]: value } : it)),
    }));
  };

  const removeItem = (idx) => {
    setForm((prev) => ({
      ...prev,
      itens: prev.itens.length > 1 ? prev.itens.filter((_, i) => i !== idx) : prev.itens,
    }));
  };

  const itensValidos = form.itens.filter((i) => i.medicamento.trim());

  const handleSalvarMemorando = async () => {
    if (form.tipoMemo !== "padronizacao" && !pacienteSelecionado) {
      toast.error("Selecione o paciente para o memorando de compra.");
      return;
    }
    if (itensValidos.length === 0) {
      toast.error("Informe ao menos um medicamento solicitado.");
      return;
    }
    if (!form.justificativa.trim()) {
      toast.error("Descreva a justificativa clínica para a solicitação.");
      return;
    }

    setSaving(true);
    try {
      const registro = {
        id: `memo_${Date.now()}`,
        ...form,
        itens: itensValidos,
        pacienteNome: pacienteSelecionado?.nome || "",
        prontuario: pacienteSelecionado?.prontuario || "",
        alaNome: pacienteSelecionado?.alaNome || "",
        leito: pacienteSelecionado?.leito || "",
        medicoNome: doctor?.nome || "Médico Solicitante",
        medicoCrm: doctor?.crm || "",
        medicoEspecialidade: doctor?.especialidade || "",
        medicoRqe: doctor?.rqe || "",
        createdAt: new Date().toISOString(),
      };

      const novaLista = [registro, ...historico];
      setHistorico(novaLista);
      saveMemorandos(novaLista);

      // Também registra automaticamente no prontuário eletrônico se houver paciente vinculado
      if (pacienteSelecionado?.id) {
        const resumoItens = itensValidos
          .map(
            (it, idx) =>
              `${idx + 1}. ${it.medicamento} ${it.concentracao ? `(${it.concentracao})` : ""} — Posologia: ${it.posologia || "—"} — Qtd.: ${it.quantidade || "—"}`
          )
          .join("\n");
        const conteudoDoc = [
          `MEMORANDO EXPLICATIVO ${registro.numero}`,
          `Destinatário: ${registro.destinatario}`,
          `Urgência: ${URGENCIAS.find((u) => u.id === registro.urgencia)?.label || registro.urgencia}`,
          registro.cid ? `CID-10: ${registro.cid}` : "",
          registro.diagnostico ? `Diagnóstico: ${registro.diagnostico}` : "",
          "",
          "MEDICAMENTOS SOLICITADOS:",
          resumoItens,
          "",
          "JUSTIFICATIVA CLÍNICA:",
          registro.justificativa,
          registro.alternativasTentadas
            ? `\nALTERNATIVAS PADRONIZADAS / TERAPIAS PRÉVIAS:\n${registro.alternativasTentadas}`
            : "",
        ]
          .filter((l) => l !== "")
          .join("\n");

        await Prontuario.createDocumento(
          pacienteSelecionado.id,
          {
            titulo: `${form.tipoMemo === "padronizacao" ? "Memorando de Padronização" : "Memorando de Compra"} (${registro.numero})`,
            categoria:
              form.tipoMemo === "padronizacao"
                ? "Memorando de Padronização"
                : "Memorando de Compra",
            conteudo: conteudoDoc,
          },
          doctor
        ).catch(() => {});
      }

      toast.success(
        pacienteSelecionado
          ? "Memorando salvo e registrado no prontuário do paciente!"
          : "Memorando de padronização salvo e pronto para impressão A4!"
      );
    } catch (err) {
      toast.error(`Erro ao salvar memorando: ${err?.message || err}`);
    } finally {
      setSaving(false);
    }
  };

  const carregarDoHistorico = (memo) => {
    setForm({
      numero: memo.numero || gerarNumeroMemo(historico),
      data: memo.data || new Date().toISOString().slice(0, 10),
      pacienteId: memo.pacienteId || "",
      destinatario: memo.destinatario || "Diretoria Técnica / Setor de Compras / Farmácia Central",
      assunto: memo.assunto || "Solicitação de Compra de Medicamento Não Padronizado / Indisponível",
      urgencia: memo.urgencia || "prioritaria",
      cid: memo.cid || "",
      diagnostico: memo.diagnostico || "",
      justificativa: memo.justificativa || "",
      alternativasTentadas: memo.alternativasTentadas || "",
      itens:
        Array.isArray(memo.itens) && memo.itens.length > 0
          ? memo.itens
          : [{ medicamento: "", concentracao: "", posologia: "", quantidade: "" }],
    });
    toast.success(`Memorando ${memo.numero} carregado para visualização/impressão.`);
  };

  const urgenciaLabel =
    URGENCIAS.find((u) => u.id === form.urgencia)?.label || "Prioritária";

  return (
    <div className="space-y-5">
      {/* Estilos de impressão A4 Retrato (nativo no Tauri sem pop-up) */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm 14mm;
          }
          body * {
            visibility: hidden !important;
          }
          #memorando-compra-print-area,
          #memorando-compra-print-area * {
            visibility: visible !important;
          }
          #memorando-compra-print-area {
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      <div className="grid gap-5 xl:grid-cols-12">
        {/* COLUNA ESQUERDA: FORMULÁRIO DO MEMORANDO */}
        <Card className="no-print xl:col-span-6 rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-blue-600" />
                Memorando Explicativo de Compra
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Justificativa médica oficial para aquisição de medicamento não padronizado ou em falta no hospital.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl h-8 text-xs font-bold"
              onClick={() =>
                setForm({
                  numero: gerarNumeroMemo(historico),
                  data: new Date().toISOString().slice(0, 10),
                  pacienteId: "",
                  destinatario: "Diretoria Técnica / Setor de Compras / Farmácia Central",
                  assunto: "Solicitação de Compra de Medicamento Não Padronizado / Indisponível",
                  urgencia: "prioritaria",
                  cid: "",
                  diagnostico: "",
                  justificativa: "",
                  alternativasTentadas: "",
                  itens: [{ medicamento: "", concentracao: "", posologia: "", quantidade: "" }],
                })
              }
            >
              Novo Memorando
            </Button>
          </div>

          {/* Seletor de Tipo de Memorando (Compra Pontual x Padronização CFT) */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "compra", label: "Compra Pontual (p/ Paciente)" },
              { id: "padronizacao", label: "Solicitar Padronização (CFT)" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => trocarTipoMemo(t.id)}
                className={
                  form.tipoMemo === t.id
                    ? "rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                    : "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                }
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Nº do Memorando</Label>
              <Input
                value={form.numero}
                onChange={(e) => setForm((p) => ({ ...p, numero: e.target.value }))}
                className="h-9 rounded-xl font-mono text-xs font-bold"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Data</Label>
              <Input
                type="date"
                value={form.data}
                onChange={(e) => setForm((p) => ({ ...p, data: e.target.value }))}
                className="h-9 rounded-xl text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Prioridade</Label>
              <Select
                value={form.urgencia}
                onValueChange={(val) => setForm((p) => ({ ...p, urgencia: val }))}
              >
                <SelectTrigger className="h-9 rounded-xl text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {URGENCIAS.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-700">Paciente *</Label>
            <Select value={form.pacienteId} onValueChange={handleSelectPaciente}>
              <SelectTrigger className="h-9 rounded-xl text-xs font-semibold">
                <SelectValue placeholder="Selecione o paciente internado..." />
              </SelectTrigger>
              <SelectContent>
                {pacientes.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.nome} · Pront. {p.prontuario || "—"} ({p.alaNome || "—"} / {p.leito || "—"})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">CID-10</Label>
              <Input
                value={form.cid}
                onChange={(e) => setForm((p) => ({ ...p, cid: e.target.value.toUpperCase() }))}
                placeholder="Ex: F20.0"
                className="h-9 rounded-xl text-xs font-mono"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs font-bold text-slate-700">Diagnóstico / Quadro Clínico</Label>
              <Input
                value={form.diagnostico}
                onChange={(e) => setForm((p) => ({ ...p, diagnostico: e.target.value }))}
                placeholder="Ex: Esquizofrenia refratária / Infecção resistente..."
                className="h-9 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Destinatário</Label>
              <Input
                value={form.destinatario}
                onChange={(e) => setForm((p) => ({ ...p, destinatario: e.target.value }))}
                className="h-9 rounded-xl text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Assunto</Label>
              <Input
                value={form.assunto}
                onChange={(e) => setForm((p) => ({ ...p, assunto: e.target.value }))}
                className="h-9 rounded-xl text-xs"
              />
            </div>
          </div>

          {/* Lista de Medicamentos Solicitados (com consulta ao Catálogo Nacional ANVISA) */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                {form.tipoMemo === "padronizacao"
                  ? "Medicamento(s) para Padronização *"
                  : "Medicamento(s) para Aquisição *"}
              </Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addItem}
                className="h-7 rounded-lg text-[11px] font-bold bg-white gap-1"
              >
                <Plus className="w-3 h-3" />
                Adicionar manual
              </Button>
            </div>

            {/* Buscador rápido no Catálogo Nacional ANVISA (4.690 itens) */}
            <div className="space-y-1.5 rounded-xl border border-blue-200/80 bg-blue-50/50 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900">
                <Database className="w-3.5 h-3.5 text-blue-600" />
                Consultar Catálogo Nacional ANVISA (clique para preencher)
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={buscaAnvisa}
                  onChange={(e) => setBuscaAnvisa(e.target.value)}
                  placeholder="Buscar por princípio ativo, marca (Haldol, Quetiapina), ampola, mg..."
                  className="h-8 bg-white pl-8 text-xs"
                />
              </div>
              {resultadosAnvisa.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 shadow-sm">
                  {resultadosAnvisa.map((item) => {
                    const chave = [item.n, item.c, item.a]
                      .map((v) => normalizeSearch(v).replace(/\s+/g, " "))
                      .join("|");
                    const stHosp = statusNoHospitalMap.get(chave);
                    return (
                      <button
                        key={chave}
                        type="button"
                        onClick={() => adicionarDoAnvisa(item)}
                        className="w-full px-2.5 py-2 text-left hover:bg-blue-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {item.n}{" "}
                            <span className="font-mono text-[11px] text-blue-700">
                              {item.c}
                            </span>
                          </p>
                          <p className="truncate text-[10.5px] text-slate-500">
                            {item.a} · {item.v}
                            {item.mc ? ` · Marcas: ${item.mc}` : ""}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={
                            stHosp === "Padronizado"
                              ? "shrink-0 bg-emerald-50 text-emerald-700 border-emerald-200 text-[9.5px]"
                              : stHosp === "Não Padronizado"
                              ? "shrink-0 bg-amber-50 text-amber-800 border-amber-200 text-[9.5px]"
                              : "shrink-0 bg-slate-100 text-slate-700 border-slate-200 text-[9.5px]"
                          }
                        >
                          {stHosp || "Fora do hospital"}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              {form.itens.map((it, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl border border-slate-200 bg-white p-2.5"
                >
                  <Input
                    value={it.medicamento}
                    onChange={(e) => updateItem(idx, "medicamento", e.target.value)}
                    placeholder="Nome do medicamento *"
                    className="sm:col-span-4 h-8 text-xs font-semibold rounded-lg"
                  />
                  <Input
                    value={it.concentracao}
                    onChange={(e) => updateItem(idx, "concentracao", e.target.value)}
                    placeholder="Conc. / Apres. (ex: 50mg comp)"
                    className="sm:col-span-3 h-8 text-xs rounded-lg"
                  />
                  <Input
                    value={it.posologia}
                    onChange={(e) => updateItem(idx, "posologia", e.target.value)}
                    placeholder="Posologia (ex: 1-0-1-0)"
                    className="sm:col-span-2 h-8 text-xs rounded-lg"
                  />
                  <div className="sm:col-span-3 flex items-center gap-1">
                    <Input
                      value={it.quantidade}
                      onChange={(e) => updateItem(idx, "quantidade", e.target.value)}
                      placeholder="Qtd / Dias"
                      className="h-8 text-xs rounded-lg"
                    />
                    {form.itens.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50 shrink-0"
                        onClick={() => removeItem(idx)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-700">
              Justificativa Clínica Explicativa (por que comprar para este paciente) *
            </Label>
            <Textarea
              value={form.justificativa}
              onChange={(e) => setForm((p) => ({ ...p, justificativa: e.target.value }))}
              placeholder="Explique o quadro clínico do paciente, a necessidade terapêutica específica e o risco da não administração..."
              rows={4}
              className="rounded-xl text-xs"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-700">
              Alternativas Padronizadas Avaliadas / Terapias Prévias (opcional)
            </Label>
            <Textarea
              value={form.alternativasTentadas}
              onChange={(e) =>
                setForm((p) => ({ ...p, alternativasTentadas: e.target.value }))
              }
              placeholder="Ex.: Paciente apresentou refratariedade ou efeito adverso grave aos fármacos padronizados na instituição..."
              rows={2}
              className="rounded-xl text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={handleSalvarMemorando}
              disabled={saving}
              className="rounded-xl h-9 text-xs font-bold gap-1.5 border-blue-200 text-blue-700 hover:bg-blue-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Salvando..." : "Salvar no Prontuário"}
            </Button>
            <Button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
            >
              <Printer className="w-4 h-4" />
              Imprimir Memorando (A4)
            </Button>
          </div>
        </Card>

        {/* COLUNA DIREITA: PRÉ-VISUALIZAÇÃO A4 OFICIAL (COM LOGO DO ESTADO / GOVERNADOR) */}
        <div className="xl:col-span-6 space-y-4">
          <div
            id="memorando-compra-print-area"
            className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 sm:p-8 text-slate-900 space-y-5"
          >
            {/* CABEÇALHO OFICIAL DO ESTADO DE SÃO PAULO (MESMO DO RECEITUÁRIO) */}
            <div className="flex items-center justify-between gap-4 pb-3.5 border-b-2 border-slate-900">
              <div className="flex items-center gap-3.5">
                <img
                  src={logoSrc}
                  alt="Brasão Oficial"
                  className="h-16 w-auto max-w-[135px] object-contain shrink-0"
                />
                <div className="space-y-0.5">
                  <p className="text-[11px] font-black tracking-wide uppercase text-slate-900">
                    {headerConfig.governo}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-slate-700">
                    {headerConfig.secretaria}
                  </p>
                  <p className="text-sm font-black uppercase text-slate-950 tracking-tight">
                    {headerConfig.unidade}
                  </p>
                  {headerConfig.governador && (
                    <p className="text-[10px] font-semibold text-slate-600">
                      {headerConfig.governador}
                    </p>
                  )}
                  {(headerConfig.cnes || headerConfig.endereco) && (
                    <p className="text-[9.5px] text-slate-600 leading-snug">
                      {[
                        headerConfig.cnes ? `CNES: ${headerConfig.cnes}` : "",
                        headerConfig.endereco,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0 border-l border-slate-300 pl-3">
                <span className="inline-block px-2 py-1 rounded border-2 border-slate-900 text-[9.5px] font-black uppercase tracking-wider text-slate-950">
                  Memorando Explicativo
                </span>
                <p className="text-xs font-mono font-bold text-slate-900 mt-1.5">
                  {form.numero}
                </p>
                <p className="text-[10px] font-mono text-slate-600">
                  {fmtDate(form.data)}
                </p>
              </div>
            </div>

            {/* METADADOS DO MEMORANDO */}
            <div className="rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <p>
                  <strong>DE:</strong> Corpo Clínico — {doctor?.nome || "Médico Solicitante"}{" "}
                  {doctor?.crm ? `(CRM ${doctor.crm})` : ""}
                </p>
                <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[9.5px] font-black uppercase">
                  {urgenciaLabel}
                </span>
              </div>
              <p>
                <strong>PARA:</strong> {form.destinatario || "—"}
              </p>
              <p>
                <strong>ASSUNTO:</strong> {form.assunto || "—"}
              </p>
            </div>

            {/* IDENTIFICAÇÃO DO PACIENTE */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg border border-slate-900/25 p-3 text-xs">
              <div className="col-span-2">
                <span className="block text-[9px] font-bold uppercase text-slate-500">
                  Paciente
                </span>
                <strong className="text-xs font-black uppercase text-slate-950">
                  {pacienteSelecionado?.nome || "Selecione o paciente"}
                </strong>
              </div>
              <div>
                <span className="block text-[9px] font-bold uppercase text-slate-500">
                  Prontuário
                </span>
                <strong className="font-mono text-xs font-bold text-slate-950">
                  {pacienteSelecionado?.prontuario || "—"}
                </strong>
              </div>
              <div>
                <span className="block text-[9px] font-bold uppercase text-slate-500">
                  Ala / Leito
                </span>
                <strong className="text-xs font-bold text-slate-950">
                  {pacienteSelecionado?.alaNome || "—"} / {pacienteSelecionado?.leito || "—"}
                </strong>
              </div>
              {(form.cid || form.diagnostico) && (
                <div className="col-span-2 sm:col-span-4 pt-1.5 border-t border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-500 mr-1.5">
                    Diagnóstico{form.cid ? ` (CID-10: ${form.cid})` : ""}:
                  </span>
                  <span className="text-xs font-semibold text-slate-900">
                    {form.diagnostico || "—"}
                  </span>
                </div>
              )}
            </div>

            {/* TABELA DE MEDICAMENTOS SOLICITADOS */}
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-900 border-b border-slate-900 pb-1">
                Medicamento(s) Solicitado(s) para Aquisição
              </h3>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-[10px] uppercase font-black text-slate-800">
                    <th className="p-2 text-left border border-slate-300">Medicamento</th>
                    <th className="p-2 text-left border border-slate-300">Conc. / Apres.</th>
                    <th className="p-2 text-center border border-slate-300">Posologia</th>
                    <th className="p-2 text-center border border-slate-300">Qtd. / Período</th>
                  </tr>
                </thead>
                <tbody>
                  {itensValidos.length > 0 ? (
                    itensValidos.map((it, idx) => (
                      <tr key={idx}>
                        <td className="p-2 border border-slate-300 font-bold uppercase">
                          {idx + 1}. {it.medicamento}
                        </td>
                        <td className="p-2 border border-slate-300">{it.concentracao || "—"}</td>
                        <td className="p-2 border border-slate-300 text-center font-mono font-bold">
                          {it.posologia || "—"}
                        </td>
                        <td className="p-2 border border-slate-300 text-center font-semibold">
                          {it.quantidade || "—"}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="p-3 text-center text-slate-400 italic">
                        Preencha o(s) medicamento(s) no formulário ao lado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* JUSTIFICATIVA CLÍNICA */}
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-900 border-b border-slate-900 pb-1">
                Justificativa Clínica Explicativa
              </h3>
              <div className="min-h-[110px] rounded-lg border border-slate-300 p-3 text-xs leading-relaxed text-slate-900 whitespace-pre-wrap">
                {form.justificativa.trim() ||
                  "A justificativa clínica explicando o motivo da aquisição aparecerá aqui."}
              </div>
              {form.alternativasTentadas.trim() && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                  <strong className="block text-[10px] uppercase text-slate-600 mb-0.5">
                    Alternativas Padronizadas Avaliadas / Terapias Prévias:
                  </strong>
                  <p className="text-slate-800 whitespace-pre-wrap">{form.alternativasTentadas}</p>
                </div>
              )}
            </div>

            {/* ASSINATURA MÉDICA + CIÊNCIA DIRETORIA / FARMÁCIA */}
            <div className="pt-8 space-y-6">
              <p className="text-center text-xs text-slate-700">
                Lins/SP,{" "}
                {new Date(`${form.data}T12:00:00`).toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })}
                .
              </p>

              <div className="flex justify-center">
                <div className="w-72 border-t-2 border-slate-900 pt-2 text-center">
                  <p className="text-xs font-black uppercase text-slate-950">
                    {doctor?.nome || "Médico Solicitante"}
                  </p>
                  <p className="text-[11px] font-mono font-bold text-slate-700">
                    CRM {doctor?.crm || "________________"}
                    {doctor?.rqe ? ` · RQE ${doctor.rqe}` : ""}
                  </p>
                  {doctor?.especialidade && (
                    <p className="text-[10px] font-semibold text-slate-600">
                      {doctor.especialidade}
                    </p>
                  )}
                  <p className="text-[9px] uppercase tracking-wider text-slate-500 mt-1">
                    Assinatura e Carimbo do Médico
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 pt-4 text-center text-[10px]">
                <div className="border-t border-slate-400 pt-1.5">
                  <p className="font-bold uppercase text-slate-700">
                    Parecer / Ciência — Farmácia
                  </p>
                  <p className="text-slate-500">Data: ____/____/______ · Assinatura / CRF</p>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <p className="font-bold uppercase text-slate-700">
                    Autorização — Diretoria Técnica
                  </p>
                  <p className="text-slate-500">[ ] Deferido &nbsp; [ ] Indeferido · Data: ____/____/______</p>
                </div>
              </div>
            </div>

            {headerConfig.rodape && (
              <p className="text-center text-[9px] text-slate-500 pt-2 border-t border-slate-200">
                {headerConfig.rodape}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* HISTÓRICO DE MEMORANDOS EMITIDOS */}
      <Card className="no-print rounded-2xl border-slate-200/80 bg-white p-5 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-blue-600" />
            Memorandos Emitidos ({historico.length})
          </h3>
          <span className="text-xs text-slate-500">
            Clique para reabrir ou reimprimir qualquer memorando
          </span>
        </div>

        {historico.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2 border border-dashed border-slate-200 rounded-xl">
            <AlertCircle className="w-4 h-4 text-slate-400" />
            Nenhum memorando salvo ainda. Preencha o formulário acima e clique em Salvar no Prontuário.
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {historico.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => carregarDoHistorico(m)}
                className="text-left rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 p-3 transition-colors cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-black text-blue-700">
                    {m.numero}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {fmtDate(m.data)}
                  </Badge>
                </div>
                <p className="text-xs font-bold text-slate-900 truncate uppercase">
                  {m.pacienteNome}
                </p>
                <p className="text-[11px] text-slate-600 truncate">
                  {(m.itens || []).map((i) => i.medicamento).join(", ")}
                </p>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

