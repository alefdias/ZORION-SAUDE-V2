import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { getActiveUser } from "@/utils/authUtils";
import { normalizeSearch } from "@/utils/searchUtils";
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
  Ban,
  Plus,
  PowerOff,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function fmtData(iso) {
  if (!iso) return "Indeterminado";
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR");
  } catch {
    return iso;
  }
}

export default function RestricaoVisitaTab({ origem = "Médico" }) {
  const queryClient = useQueryClient();
  const usuarioAtual = useMemo(() => {
    const u = getActiveUser();
    const reg = u?.crm || u?.cress || u?.coren || "";
    const nome = u?.full_name || u?.nome || u?.name || origem;
    return reg ? `${nome} (${reg})` : nome;
  }, [origem]);

  const [busca, setBusca] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [buscaPac, setBuscaPac] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    paciente_id: "",
    paciente_nome: "",
    prontuario: "",
    ala_nome: "",
    tipo: "Suspensão Total",
    visitante_restrito: "",
    motivo: "",
    data_validade: "",
  });

  const { data: restricoesRaw = [] } = useQuery({
    queryKey: ["restricoes_visita"],
    queryFn: async () => {
      try {
        const list = await db.entities.RestricaoVisita.list("-created_at");
        return Array.isArray(list) ? list : [];
      } catch {
        try {
          const list = await db.entities.RestricaoVisita.list();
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

  const pacientesAtivos = useMemo(
    () =>
      (pacientes || []).filter(
        (p) => !p.deleted_at && p.status !== "Alta" && p.status !== "Óbito"
      ),
    [pacientes]
  );

  const sugestoes = useMemo(() => {
    const q = normalizeSearch(buscaPac);
    return pacientesAtivos
      .filter((p) => {
        if (!q) return true;
        return [p.nome, p.prontuario, p.alaNome].some((c) =>
          normalizeSearch(c).includes(q)
        );
      })
      .slice(0, 8);
  }, [pacientesAtivos, buscaPac]);

  const lista = useMemo(() => {
    const q = normalizeSearch(busca);
    return (restricoesRaw || [])
      .filter((r) => !r.deleted_at)
      .map((r) => ({
        ...r,
        ativoEfetivo: r.ativo !== false && r.ativo !== 0 && r.ativo !== "false",
      }))
      .filter((r) => {
        if (!q) return true;
        return [
          r.paciente_nome,
          r.prontuario,
          r.ala_nome,
          r.visitante_restrito,
          r.motivo,
        ].some((c) => normalizeSearch(c).includes(q));
      });
  }, [restricoesRaw, busca]);

  const ativasCount = lista.filter((r) => r.ativoEfetivo).length;

  const salvarRestricao = async (e) => {
    e.preventDefault();
    if (!form.paciente_nome.trim()) {
      toast.error("Selecione o paciente.");
      return;
    }
    if (form.tipo === "Visitante Restrito" && !form.visitante_restrito.trim()) {
      toast.error("Informe o nome do visitante restrito.");
      return;
    }
    if (!form.motivo.trim()) {
      toast.error("Informe o motivo clínico/jurídico da restrição.");
      return;
    }

    const agora = new Date().toISOString();
    setSaving(true);
    try {
      await db.entities.RestricaoVisita.create({
        id: crypto.randomUUID(),
        paciente_id: form.paciente_id || `manual-${Date.now()}`,
        paciente_nome: form.paciente_nome.trim(),
        prontuario: form.prontuario.trim() || null,
        ala_nome: form.ala_nome.trim() || null,
        tipo: form.tipo,
        visitante_restrito:
          form.tipo === "Visitante Restrito"
            ? form.visitante_restrito.trim()
            : null,
        motivo: form.motivo.trim(),
        data_validade: form.data_validade || null,
        registrado_por: usuarioAtual,
        setor_origem: origem,
        ativo: true,
        created_at: agora,
        updated_at: agora,
      });
      await queryClient.invalidateQueries({ queryKey: ["restricoes_visita"] });
      setModalOpen(false);
      toast.success("Restrição de visita ativada! A Recepção será alertada automaticamente.");
    } catch (err) {
      toast.error("Erro ao salvar restrição: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const alternarAtivo = async (item) => {
    try {
      await db.entities.RestricaoVisita.update(item.id, {
        ativo: !item.ativoEfetivo,
        updated_at: new Date().toISOString(),
      });
      await queryClient.invalidateQueries({ queryKey: ["restricoes_visita"] });
      toast.success(item.ativoEfetivo ? "Restrição encerrada." : "Restrição reativada.");
    } catch (err) {
      toast.error("Erro ao alterar status: " + (err?.message || err));
    }
  };

  const excluir = async (item) => {
    if (!window.confirm(`Remover restrição de visita de ${item.paciente_nome}?`)) return;
    try {
      await db.entities.RestricaoVisita.delete(item.id);
      await queryClient.invalidateQueries({ queryKey: ["restricoes_visita"] });
      toast.success("Restrição removida.");
    } catch (err) {
      toast.error("Erro ao excluir: " + (err?.message || err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
            <Ban className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">
                Restrição e Bloqueio de Visitas
              </h2>
              <Badge className="bg-rose-600 text-white text-[10px] font-bold">
                {ativasCount} Ativa(s)
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Restrições registradas por <strong>{origem}</strong> bloqueiam ou alertam automaticamente a <strong>Recepção</strong> antes da emissão da etiqueta de visita.
            </p>
          </div>
        </div>

        <Button
          onClick={() => {
            setBuscaPac("");
            setForm({
              paciente_id: "",
              paciente_nome: "",
              prontuario: "",
              ala_nome: "",
              tipo: "Suspensão Total",
              visitante_restrito: "",
              motivo: "",
              data_validade: "",
            });
            setModalOpen(true);
          }}
          className="h-9 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Nova Restrição de Visita
        </Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por paciente, prontuário, visitante restrito ou motivo..."
            className="pl-9 h-9 text-xs"
          />
        </div>
      </div>

      <div className="space-y-2.5">
        {lista.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-xs text-slate-500">
            Nenhuma restrição de visita cadastrada.
          </div>
        ) : (
          lista.map((item) => (
            <div
              key={item.id}
              className={cn(
                "bg-white rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3",
                item.ativoEfetivo
                  ? "border-rose-200 bg-rose-50/20"
                  : "border-slate-200 opacity-65"
              )}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-black text-slate-900">
                    {item.paciente_nome}
                  </span>
                  {item.prontuario && (
                    <Badge variant="outline" className="font-mono text-[10px]">
                      Pront. {item.prontuario}
                    </Badge>
                  )}
                  <Badge
                    className={cn(
                      "text-[10px] font-bold text-white",
                      item.tipo === "Suspensão Total"
                        ? "bg-rose-600"
                        : "bg-amber-600"
                    )}
                  >
                    {item.tipo}
                  </Badge>
                  {!item.ativoEfetivo && (
                    <Badge variant="outline" className="text-[10px]">
                      Encerrada
                    </Badge>
                  )}
                </div>

                {item.visitante_restrito && (
                  <p className="text-xs font-bold text-rose-800">
                    Visitante não autorizado: {item.visitante_restrito}
                  </p>
                )}
                <p className="text-xs text-slate-700">
                  <strong>Motivo:</strong> {item.motivo}
                </p>
                <p className="text-[11px] text-slate-500">
                  Validade: <strong>{fmtData(item.data_validade)}</strong> · Registrado por{" "}
                  <strong>{item.registrado_por || item.setor_origem}</strong>
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => alternarAtivo(item)}
                  className="h-8 text-xs font-semibold bg-white gap-1"
                >
                  <PowerOff className="w-3.5 h-3.5" />
                  {item.ativoEfetivo ? "Encerrar" : "Reativar"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => excluir(item)}
                  className="h-8 w-8 p-0 text-rose-500 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              Registrar Restrição / Bloqueio de Visita
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              A Recepção será bloqueada/alertada automaticamente ao tentar emitir etiqueta de visita.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvarRestricao} className="space-y-3.5 py-1">
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2">
              <Label className="text-xs font-bold text-blue-900">
                Selecionar Paciente Internado
              </Label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={buscaPac}
                  onChange={(e) => setBuscaPac(e.target.value)}
                  placeholder="Digite nome, prontuário ou ala..."
                  className="h-8.5 pl-8 bg-white text-xs"
                />
              </div>
              {sugestoes.length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                  {sugestoes.map((pac) => (
                    <button
                      key={pac.id}
                      type="button"
                      onClick={() => {
                        setForm((p) => ({
                          ...p,
                          paciente_id: String(pac.id),
                          paciente_nome: pac.nome || "",
                          prontuario: pac.prontuario || "",
                          ala_nome: pac.alaNome || "",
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
              {form.paciente_nome && (
                <p className="text-[11px] font-bold text-emerald-700">
                  ✔ Selecionado: {form.paciente_nome} ({form.ala_nome || "—"})
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Tipo de Restrição *</Label>
                <Select
                  value={form.tipo}
                  onValueChange={(val) => setForm((p) => ({ ...p, tipo: val }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Suspensão Total">
                      Suspensão Total de Visitas
                    </SelectItem>
                    <SelectItem value="Visitante Restrito">
                      Visitante Específico Restrito
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Válido até (opcional)</Label>
                <Input
                  type="date"
                  value={form.data_validade}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, data_validade: e.target.value }))
                  }
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {form.tipo === "Visitante Restrito" && (
              <div className="space-y-1">
                <Label className="text-xs font-bold">
                  Nome do Visitante Não Autorizado *
                </Label>
                <Input
                  value={form.visitante_restrito}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, visitante_restrito: e.target.value }))
                  }
                  placeholder="Ex: João da Silva (ex-cônjuge / medida protetiva)"
                  className="h-9 text-xs"
                  required
                />
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Motivo Clínico / Judicial *
              </Label>
              <Textarea
                rows={3}
                value={form.motivo}
                onChange={(e) => setForm((p) => ({ ...p, motivo: e.target.value }))}
                placeholder="Ex: Indicação médica durante fase aguda de desintoxicação / Medida protetiva..."
                className="text-xs resize-none"
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
              >
                Ativar Restrição
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

