import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import { normalizeSearch } from "@/utils/searchUtils";
import {
  getReceitaHeaderConfig,
  getReceitaLogoSrc,
} from "@/utils/receitaConfig";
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
  Briefcase,
  CheckCircle2,
  Clock,
  PackageCheck,
  Plus,
  Printer,
  Search,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ITENS_RAPIDOS = [
  "RG / Documento de Identidade",
  "CPF / Cartão SUS (CNS)",
  "Celular",
  "Carregador de Celular",
  "Carteira",
  "Óculos",
  "Relógio / Aliança / Bijuteria",
  "Chaves",
  "Mochila / Bolsa com roupas",
  "Calçado / Chinelo",
];

function parseItens(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function fmtDataHora(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return `${d.toLocaleDateString("pt-BR")} ${d.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  } catch {
    return "—";
  }
}

function gerarCodigoTermo(existentes = []) {
  const ano = new Date().getFullYear();
  let max = 0;
  existentes.forEach((t) => {
    const m = String(t?.codigo_termo || "").match(/PERT-(\d+)-(\d+)/);
    if (m && Number(m[2]) === ano) {
      const n = Number(m[1]);
      if (n > max) max = n;
    }
  });
  return `PERT-${String(max + 1).padStart(4, "0")}-${ano}`;
}

export default function TermoPertencesTab({ origem = "Recepção" }) {
  const queryClient = useQueryClient();
  const headerCfg = useMemo(() => getReceitaHeaderConfig(), []);
  const logoSrc = useMemo(() => getReceitaLogoSrc(headerCfg), [headerCfg]);

  const usuarioAtual = useMemo(() => {
    const u = getActiveUser();
    return u?.full_name || u?.nome || u?.name || origem;
  }, [origem]);

  const [filtroStatus, setFiltroStatus] = useState("guarda"); // guarda | devolvidos | todos
  const [busca, setBusca] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal: Novo Termo de Guarda
  const [novoOpen, setNovoOpen] = useState(false);
  const [buscaPac, setBuscaPac] = useState("");
  const [novoItemTexto, setNovoItemTexto] = useState("");
  const [novoItemQtd, setNovoItemQtd] = useState("1");
  const [formNovo, setFormNovo] = useState({
    paciente_id: "",
    paciente_nome: "",
    prontuario: "",
    cpf: "",
    ala_nome: "",
    leito: "",
    itens: [],
    valor_dinheiro: "",
    observacoes_entrada: "",
  });

  // Modal: Registrar Devolução
  const [devolucaoTarget, setDevolucaoTarget] = useState(null);
  const [formDev, setFormDev] = useState({
    devolvido_para: "",
    documento_recebedor: "",
    parentesco_recebedor: "Próprio paciente",
    observacoes_devolucao: "",
  });

  // Impressão A4
  const [printTermo, setPrintTermo] = useState(null);

  const { data: termosRaw = [] } = useQuery({
    queryKey: ["termos_pertences"],
    queryFn: async () => {
      try {
        const list = await db.entities.TermoPertences.list("-data_hora_entrada");
        return Array.isArray(list) ? list : [];
      } catch {
        try {
          const list = await db.entities.TermoPertences.list();
          return Array.isArray(list) ? list : [];
        } catch {
          return [];
        }
      }
    },
    refetchInterval: 10000,
  });

  const { data: pacientes = [] } = useQuery({
    queryKey: ["pacientes"],
    queryFn: () => db.entities.Paciente.list(),
  });

  const termos = useMemo(
    () =>
      (termosRaw || [])
        .filter((t) => !t.deleted_at)
        .map((t) => ({
          ...t,
          itens: parseItens(t.itens_json),
        })),
    [termosRaw]
  );

  const listaFiltrada = useMemo(() => {
    const q = normalizeSearch(busca);
    return termos.filter((t) => {
      if (filtroStatus === "guarda" && t.status !== "Em Guarda") return false;
      if (filtroStatus === "devolvidos" && t.status !== "Devolvido") return false;
      if (!q) return true;
      return [
        t.codigo_termo,
        t.paciente_nome,
        t.prontuario,
        t.cpf,
        t.ala_nome,
        ...t.itens.map((i) => i.descricao),
      ].some((c) => normalizeSearch(c).includes(q));
    });
  }, [termos, filtroStatus, busca]);

  const sugestoesPacientes = useMemo(() => {
    const q = normalizeSearch(buscaPac);
    return (pacientes || [])
      .filter((p) => !p.deleted_at)
      .filter((p) => {
        if (!q) return true;
        return [p.nome, p.prontuario, p.cpf, p.alaNome].some((c) =>
          normalizeSearch(c).includes(q)
        );
      })
      .slice(0, 8);
  }, [pacientes, buscaPac]);

  const emGuardaCount = termos.filter((t) => t.status === "Em Guarda").length;

  const toggleItemRapido = (descricao) => {
    setFormNovo((prev) => {
      const exists = prev.itens.some((i) => i.descricao === descricao);
      if (exists) {
        return {
          ...prev,
          itens: prev.itens.filter((i) => i.descricao !== descricao),
        };
      }
      return {
        ...prev,
        itens: [...prev.itens, { descricao, qtd: 1, estado: "Íntegro" }],
      };
    });
  };

  const adicionarItemPersonalizado = () => {
    const desc = novoItemTexto.trim();
    if (!desc) return;
    setFormNovo((prev) => ({
      ...prev,
      itens: [
        ...prev.itens,
        { descricao: desc, qtd: Math.max(1, Number(novoItemQtd) || 1), estado: "Íntegro" },
      ],
    }));
    setNovoItemTexto("");
    setNovoItemQtd("1");
  };

  const salvarNovoTermo = async (e) => {
    e.preventDefault();
    if (!formNovo.paciente_nome.trim()) {
      toast.error("Informe o nome do paciente.");
      return;
    }
    if (formNovo.itens.length === 0 && !formNovo.valor_dinheiro.trim()) {
      toast.error("Marque ou adicione pelo menos um pertence ou valor em dinheiro.");
      return;
    }

    const agora = new Date().toISOString();
    const codigo = gerarCodigoTermo(termos);
    setSaving(true);
    try {
      await db.entities.TermoPertences.create({
        id: crypto.randomUUID(),
        codigo_termo: codigo,
        paciente_id: formNovo.paciente_id || null,
        paciente_nome: formNovo.paciente_nome.trim(),
        prontuario: formNovo.prontuario.trim() || null,
        cpf: formNovo.cpf.trim() || null,
        ala_nome: formNovo.ala_nome.trim() || null,
        leito: formNovo.leito.trim() || null,
        itens_json: JSON.stringify(formNovo.itens),
        valor_dinheiro: formNovo.valor_dinheiro.trim() || null,
        observacoes_entrada: formNovo.observacoes_entrada.trim() || null,
        recebido_por: usuarioAtual,
        data_hora_entrada: agora,
        status: "Em Guarda",
        created_at: agora,
        updated_at: agora,
      });
      await queryClient.invalidateQueries({ queryKey: ["termos_pertences"] });
      setNovoOpen(false);
      toast.success(`Termo de Guarda ${codigo} registrado com sucesso!`);
    } catch (err) {
      toast.error("Erro ao salvar termo: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const confirmarDevolucao = async (e) => {
    e.preventDefault();
    if (!devolucaoTarget) return;
    if (!formDev.devolvido_para.trim()) {
      toast.error("Informe o nome de quem está recebendo os pertences.");
      return;
    }

    const agora = new Date().toISOString();
    setSaving(true);
    try {
      await db.entities.TermoPertences.update(devolucaoTarget.id, {
        status: "Devolvido",
        devolvido_para: formDev.devolvido_para.trim(),
        documento_recebedor: formDev.documento_recebedor.trim() || null,
        parentesco_recebedor: formDev.parentesco_recebedor.trim() || "Próprio paciente",
        observacoes_devolucao: formDev.observacoes_devolucao.trim() || null,
        devolvido_por: usuarioAtual,
        data_hora_devolucao: agora,
        updated_at: agora,
      });
      await queryClient.invalidateQueries({ queryKey: ["termos_pertences"] });
      setDevolucaoTarget(null);
      toast.success("Devolução de pertences registrada! Você já pode imprimir o recibo A4.");
    } catch (err) {
      toast.error("Erro ao registrar devolução: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const imprimirTermoA4 = (termo) => {
    setPrintTermo(termo);
    setTimeout(() => window.print(), 180);
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">
                Guarda e Devolução de Pertences &amp; Valores
              </h2>
              <Badge className="bg-blue-600 text-white text-[10px] font-bold">
                {emGuardaCount} Em Guarda
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Controle de documentos, celular, dinheiro e objetos pessoais na internação, com Termo Oficial A4 de Guarda e Devolução.
            </p>
          </div>
        </div>

        <Button
          onClick={() => {
            setBuscaPac("");
            setNovoItemTexto("");
            setNovoItemQtd("1");
            setFormNovo({
              paciente_id: "",
              paciente_nome: "",
              prontuario: "",
              cpf: "",
              ala_nome: "",
              leito: "",
              itens: [],
              valor_dinheiro: "",
              observacoes_entrada: "",
            });
            setNovoOpen(true);
          }}
          className="h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Registrar Pertences (Entrada)
        </Button>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por paciente, prontuário, código ou item..."
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { id: "guarda", label: `Em Guarda (${emGuardaCount})` },
            { id: "devolvidos", label: "Devolvidos" },
            { id: "todos", label: "Todos" },
          ].map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => setFiltroStatus(op.id)}
              className={cn(
                "h-9 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer",
                filtroStatus === op.id
                  ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
              )}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Termos */}
      <div className="space-y-2.5">
        {listaFiltrada.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-xs text-slate-500">
            Nenhum termo de pertences encontrado neste filtro.
          </div>
        ) : (
          listaFiltrada.map((termo) => (
            <div
              key={termo.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="font-mono text-[10px] font-bold">
                    {termo.codigo_termo || "TERMO"}
                  </Badge>
                  <span className="text-sm font-black text-slate-900">
                    {termo.paciente_nome}
                  </span>
                  {termo.prontuario && (
                    <Badge variant="outline" className="font-mono text-[10px]">
                      Pront. {termo.prontuario}
                    </Badge>
                  )}
                  <Badge
                    className={cn(
                      "text-[10px] font-bold text-white",
                      termo.status === "Em Guarda"
                        ? "bg-amber-500"
                        : "bg-emerald-600"
                    )}
                  >
                    {termo.status}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {termo.itens.map((item, idx) => (
                    <Badge
                      key={idx}
                      variant="outline"
                      className="bg-slate-50 text-slate-700 border-slate-200 text-[10.5px] font-semibold"
                    >
                      {item.qtd > 1 ? `${item.qtd}x ` : ""}
                      {item.descricao}
                    </Badge>
                  ))}
                  {termo.valor_dinheiro && (
                    <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-bold">
                      Dinheiro: {termo.valor_dinheiro}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    Entrada: <strong>{fmtDataHora(termo.data_hora_entrada)}</strong> por{" "}
                    <strong>{termo.recebido_por || "—"}</strong>
                  </span>
                  {termo.status === "Devolvido" && (
                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Devolvido em {fmtDataHora(termo.data_hora_devolucao)} para{" "}
                      {termo.devolvido_para} ({termo.parentesco_recebedor})
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {termo.status === "Em Guarda" && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setFormDev({
                        devolvido_para: termo.paciente_nome || "",
                        documento_recebedor: termo.cpf || "",
                        parentesco_recebedor: "Próprio paciente",
                        observacoes_devolucao: "",
                      });
                      setDevolucaoTarget(termo);
                    }}
                    className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    Registrar Devolução
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => imprimirTermoA4(termo)}
                  className="h-8 text-xs font-semibold bg-white gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {termo.status === "Devolvido" ? "Recibo Devolução A4" : "Termo Guarda A4"}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal: Novo Termo de Guarda */}
      <Dialog open={novoOpen} onOpenChange={setNovoOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-blue-600" />
              Registrar Termo de Guarda de Pertences
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Liste todos os objetos e valores deixados sob guarda do hospital na admissão.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarNovoTermo} className="space-y-4 py-1">
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2">
              <Label className="text-xs font-bold text-blue-900">
                Vincular Paciente Cadastrado (opcional)
              </Label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={buscaPac}
                  onChange={(e) => setBuscaPac(e.target.value)}
                  placeholder="Digite nome, prontuário ou CPF..."
                  className="h-8.5 pl-8 bg-white text-xs"
                />
              </div>
              {sugestoesPacientes.length > 0 && buscaPac.trim().length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                  {sugestoesPacientes.map((pac) => (
                    <button
                      key={pac.id}
                      type="button"
                      onClick={() => {
                        setFormNovo((prev) => ({
                          ...prev,
                          paciente_id: String(pac.id),
                          paciente_nome: pac.nome || "",
                          prontuario: pac.prontuario || "",
                          cpf: pac.cpf || "",
                          ala_nome: pac.alaNome || "",
                          leito: pac.leito || "",
                        }));
                        setBuscaPac("");
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs hover:bg-blue-50 flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-bold text-slate-900">{pac.nome}</span>
                      <span className="font-mono text-[11px] text-blue-700">
                        {pac.prontuario ? `#${pac.prontuario}` : "S/P"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-xs font-bold">Nome do Paciente *</Label>
                <Input
                  value={formNovo.paciente_nome}
                  onChange={(e) =>
                    setFormNovo((p) => ({ ...p, paciente_nome: e.target.value }))
                  }
                  placeholder="Nome completo"
                  className="h-9 text-xs"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Prontuário</Label>
                <Input
                  value={formNovo.prontuario}
                  onChange={(e) =>
                    setFormNovo((p) => ({ ...p, prontuario: e.target.value }))
                  }
                  placeholder="Nº prontuário"
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Dinheiro em Espécie</Label>
                <Input
                  value={formNovo.valor_dinheiro}
                  onChange={(e) =>
                    setFormNovo((p) => ({ ...p, valor_dinheiro: e.target.value }))
                  }
                  placeholder="Ex: R$ 45,00 (ou deixe vazio)"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Checklist rápido */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Checklist Rápido de Pertences</Label>
              <div className="flex flex-wrap gap-1.5">
                {ITENS_RAPIDOS.map((item) => {
                  const active = formNovo.itens.some((i) => i.descricao === item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleItemRapido(item)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer",
                        active
                          ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                          : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                      )}
                    >
                      {active ? "✓ " : "+ "}
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Adicionar item personalizado */}
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1">
                <Label className="text-xs font-semibold">Outro item (personalizado)</Label>
                <Input
                  value={novoItemTexto}
                  onChange={(e) => setNovoItemTexto(e.target.value)}
                  placeholder="Ex: Celular Samsung preto com capinha azul..."
                  className="h-9 text-xs"
                />
              </div>
              <div className="w-16 space-y-1">
                <Label className="text-xs font-semibold">Qtd</Label>
                <Input
                  type="number"
                  min={1}
                  value={novoItemQtd}
                  onChange={(e) => setNovoItemQtd(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={adicionarItemPersonalizado}
                className="h-9 text-xs font-bold"
              >
                Adicionar
              </Button>
            </div>

            {formNovo.itens.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Itens incluídos no termo ({formNovo.itens.length})
                </p>
                {formNovo.itens.map((it, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  >
                    <span className="font-semibold text-slate-800">
                      {it.qtd}x {it.descricao}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFormNovo((prev) => ({
                          ...prev,
                          itens: prev.itens.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Observações / Estado dos Objetos</Label>
              <Textarea
                rows={2}
                value={formNovo.observacoes_entrada}
                onChange={(e) =>
                  setFormNovo((p) => ({ ...p, observacoes_entrada: e.target.value }))
                }
                placeholder="Ex: Tela do celular com trincado no canto superior..."
                className="text-xs resize-none"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNovoOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                Salvar Termo de Guarda
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Registrar Devolução */}
      <Dialog
        open={Boolean(devolucaoTarget)}
        onOpenChange={(open) => !open && setDevolucaoTarget(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <PackageCheck className="w-5 h-5 text-emerald-600" />
              Registrar Devolução de Pertences
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Termo <strong>{devolucaoTarget?.codigo_termo}</strong> —{" "}
              {devolucaoTarget?.paciente_nome}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={confirmarDevolucao} className="space-y-3 py-1">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Recebido por (Nome completo) *</Label>
              <Input
                value={formDev.devolvido_para}
                onChange={(e) =>
                  setFormDev((p) => ({ ...p, devolvido_para: e.target.value }))
                }
                className="h-9 text-xs"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">RG / CPF do Recebedor</Label>
                <Input
                  value={formDev.documento_recebedor}
                  onChange={(e) =>
                    setFormDev((p) => ({ ...p, documento_recebedor: e.target.value }))
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Vínculo / Parentesco</Label>
                <Input
                  value={formDev.parentesco_recebedor}
                  onChange={(e) =>
                    setFormDev((p) => ({ ...p, parentesco_recebedor: e.target.value }))
                  }
                  placeholder="Ex: Próprio paciente, Mãe..."
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Observação da Devolução</Label>
              <Input
                value={formDev.observacoes_devolucao}
                onChange={(e) =>
                  setFormDev((p) => ({ ...p, observacoes_devolucao: e.target.value }))
                }
                placeholder="Ex: Conferido e devolvido integralmente na alta."
                className="h-9 text-xs"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDevolucaoTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                Confirmar Devolução
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Folha A4 Oficial (Termo de Guarda / Recibo de Devolução) */}
      {printTermo && (
        <>
          <style>{`
            @media print {
              @page { size: A4 portrait; margin: 12mm; }
              body * { visibility: hidden !important; }
              #printable-pertences-sheet, #printable-pertences-sheet * { visibility: visible !important; }
              #printable-pertences-sheet {
                position: fixed !important; left: 0 !important; top: 0 !important;
                width: 186mm !important; background: white !important; color: #0f172a !important;
              }
            }
          `}</style>
          <div style={{ position: "fixed", left: "-9999px", top: 0 }}>
            <div
              id="printable-pertences-sheet"
              className="w-[186mm] bg-white text-slate-900 p-4 space-y-4 text-[11px]"
            >
              <div className="border-b-2 border-slate-800 pb-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {logoSrc && (
                    <img src={logoSrc} alt="" className="h-12 w-auto object-contain" />
                  )}
                  <div>
                    <p className="text-[9px] font-bold uppercase text-slate-600">
                      {headerCfg.estado || "GOVERNO DO ESTADO DE SÃO PAULO"}
                    </p>
                    <p className="text-xs font-black uppercase">
                      {headerCfg.hospital || "CAIS CLEMENTE FERREIRA DE LINS"}
                    </p>
                    <p className="text-[11px] font-extrabold text-blue-900 uppercase mt-0.5">
                      {printTermo.status === "Devolvido"
                        ? "TERMO DE DEVOLUÇÃO DE PERTENCES E VALORES"
                        : "TERMO DE GUARDA DE PERTENCES E VALORES"}
                    </p>
                  </div>
                </div>
                <div className="text-right font-mono text-[10px]">
                  <p className="font-bold">{printTermo.codigo_termo}</p>
                  <p>Emissão: {fmtDataHora(new Date().toISOString())}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 p-2.5 border border-slate-300 rounded">
                <p><strong>Paciente:</strong> {printTermo.paciente_nome}</p>
                <p><strong>Prontuário:</strong> {printTermo.prontuario || "—"}</p>
                <p><strong>Data/Hora Entrada:</strong> {fmtDataHora(printTermo.data_hora_entrada)}</p>
                <p><strong>Recebido no Hospital por:</strong> {printTermo.recebido_por || "—"}</p>
                {printTermo.valor_dinheiro && (
                  <p className="col-span-2"><strong>Valor em Espécie sob Guarda:</strong> {printTermo.valor_dinheiro}</p>
                )}
              </div>

              <div>
                <h4 className="font-bold uppercase text-[10px] border-b border-slate-300 pb-1 mb-1.5">
                  Relação de Pertences e Objetos Pessoais
                </h4>
                <table className="w-full border-collapse text-[10.5px]">
                  <thead>
                    <tr className="bg-slate-800 text-white">
                      <th className="p-1.5 text-left w-14">Qtd</th>
                      <th className="p-1.5 text-left">Descrição do Item</th>
                      <th className="p-1.5 text-left w-28">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printTermo.itens.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-2 text-center italic text-slate-500">
                          Apenas valor em espécie listado acima.
                        </td>
                      </tr>
                    ) : (
                      printTermo.itens.map((it, idx) => (
                        <tr key={idx} className="border-b border-slate-200">
                          <td className="p-1.5 font-mono font-bold">{it.qtd || 1}</td>
                          <td className="p-1.5">{it.descricao}</td>
                          <td className="p-1.5">{it.estado || "Íntegro"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                {printTermo.observacoes_entrada && (
                  <p className="mt-2 text-[10px] text-slate-700">
                    <strong>Observações na entrada:</strong> {printTermo.observacoes_entrada}
                  </p>
                )}
              </div>

              {printTermo.status === "Devolvido" ? (
                <div className="p-2.5 border border-emerald-300 bg-emerald-50/50 rounded space-y-1 text-[10.5px]">
                  <p className="font-bold text-emerald-900 uppercase">
                    Declaração de Devolução Integral
                  </p>
                  <p>
                    Declaro ter recebido integralmente todos os pertences e valores descritos neste termo em{" "}
                    <strong>{fmtDataHora(printTermo.data_hora_devolucao)}</strong>.
                  </p>
                  <p>
                    <strong>Recebido por:</strong> {printTermo.devolvido_para} ({printTermo.parentesco_recebedor})
                    {printTermo.documento_recebedor ? ` · Doc: ${printTermo.documento_recebedor}` : ""}
                  </p>
                  <p>
                    <strong>Entregue pelo servidor:</strong> {printTermo.devolvido_por || "—"}
                  </p>
                </div>
              ) : (
                <p className="text-[10px] text-slate-700 leading-relaxed">
                  Declaro que os objetos e valores acima relacionados foram conferidos e entregues para guarda na unidade durante o período de internação, comprometendo-se o hospital à devolução mediante conferência na alta ou entrega a familiar autorizado.
                </p>
              )}

              <div className="pt-10 grid grid-cols-2 gap-8 text-center text-[10px]">
                <div>
                  <div className="border-b border-slate-400 w-4/5 mx-auto mb-1" />
                  <p className="font-bold">
                    {printTermo.status === "Devolvido"
                      ? printTermo.devolvido_para || "Paciente / Responsável"
                      : printTermo.paciente_nome}
                  </p>
                  <p className="text-slate-500">Paciente / Responsável Legal</p>
                </div>
                <div>
                  <div className="border-b border-slate-400 w-4/5 mx-auto mb-1" />
                  <p className="font-bold">
                    {printTermo.status === "Devolvido"
                      ? printTermo.devolvido_por || "Servidor Responsável"
                      : printTermo.recebido_por || "Servidor Responsável"}
                  </p>
                  <p className="text-slate-500">Recepção / NIR — CAIS Lins</p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

