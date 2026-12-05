import React, { useState } from "react";
import { db } from "@/api/db";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LifeBuoy, Paperclip, X, CheckCircle2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export const CATEGORIAS_CHAMADO = [
  "Erro/Bug",
  "Dúvida de uso",
  "Acesso/Permissão",
  "Impressora/Etiquetadora",
  "Rede/Lentidão",
  "Banco de dados",
  "Correção de cadastro",
  "Melhoria",
];

export const PRIORIDADES_CHAMADO = [
  { value: "Baixa", label: "Baixa (SLA 72h)", horas: 72 },
  { value: "Normal", label: "Normal (SLA 24h)", horas: 24 },
  { value: "Alta", label: "Alta (SLA 4h)", horas: 4 },
  { value: "Crítica", label: "Crítica (SLA 2h)", horas: 2 },
];

const CONTEXTO_TIPOS = [
  { value: "nenhum", label: "Nenhum" },
  { value: "paciente", label: "Paciente / Leito" },
  { value: "prescricao", label: "Prescrição" },
  { value: "medicamento", label: "Medicamento" },
  { value: "lote", label: "Lote / Etiqueta" },
];

export function calcularSlaPrazo(prioridade) {
  const item = PRIORIDADES_CHAMADO.find((p) => p.value === prioridade) || PRIORIDADES_CHAMADO[1];
  const dt = new Date(Date.now() + item.horas * 3600 * 1000);
  return dt.toISOString();
}

export function gerarNumeroChamado() {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TI-${year}-${rand}`;
}

export function AbrirChamadoModal({ open, onOpenChange, user, moduloOrigem, onCreated }) {
  const [categoria, setCategoria] = useState("Erro/Bug");
  const [prioridade, setPrioridade] = useState("Normal");
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [contextoTipo, setContextoTipo] = useState("nenhum");
  const [contextoLabel, setContextoLabel] = useState("");
  const [anexoNome, setAnexoNome] = useState("");
  const [anexoData, setAnexoData] = useState("");
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setCategoria("Erro/Bug");
    setPrioridade("Normal");
    setTitulo("");
    setDescricao("");
    setContextoTipo("nenhum");
    setContextoLabel("");
    setAnexoNome("");
    setAnexoData("");
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("O anexo deve ter no máximo 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAnexoNome(file.name);
      setAnexoData(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!titulo.trim() || !descricao.trim()) {
      toast.error("Preencha o assunto e a descrição do chamado.");
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const numero = gerarNumeroChamado();
      const solicitanteNome = user?.full_name || user?.nome || "Usuário";
      const solicitanteId = user?.id || "";
      const modulo = moduloOrigem || "Geral";

      const novoChamado = await db.entities.ChamadoTI.create({
        numero,
        titulo: titulo.trim(),
        descricao: descricao.trim(),
        categoria,
        prioridade,
        status: "Aberto",
        modulo_origem: modulo,
        solicitante_id: solicitanteId,
        solicitante_nome: solicitanteNome,
        responsavel_id: "",
        responsavel_nome: "",
        contexto_tipo: contextoTipo === "nenhum" ? "" : contextoTipo,
        contexto_id: "",
        contexto_label: contextoTipo === "nenhum" ? "" : contextoLabel.trim(),
        anexo_nome: anexoNome,
        anexo_data: anexoData,
        sla_prazo: calcularSlaPrazo(prioridade),
        artigo_kb_id: "",
        resolvido_em: "",
        fechado_em: "",
        created_at: now,
        updated_at: now,
      });

      await db.entities.ChamadoTIInteracao.create({
        chamado_id: novoChamado.id,
        autor_id: solicitanteId,
        autor_nome: solicitanteNome,
        tipo: "status",
        mensagem: `Chamado aberto pelo módulo ${modulo}.`,
        status_anterior: "",
        status_novo: "Aberto",
        created_at: now,
      });

      try {
        await db.entities.NotificacaoFarmacia.create({
          titulo: `Novo Chamado ${numero} (${prioridade})`,
          mensagem: `${solicitanteNome} (${modulo}): ${titulo.trim()}`,
          tipo: "chamado_ti",
          lida: false,
          modulo: "ti",
          created_at: now,
        });
      } catch {
        // Notificação é best-effort
      }

      toast.success(`Chamado ${numero} aberto com sucesso!`);
      resetForm();
      onOpenChange(false);
      if (onCreated) onCreated(novoChamado);
    } catch (err) {
      console.error("Erro ao abrir chamado TI:", err);
      toast.error("Não foi possível abrir o chamado. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <LifeBuoy className="w-5 h-5 text-blue-600" />
            Abrir Chamado — Suporte TI
          </DialogTitle>
          <DialogDescription>
            Solicitante: <strong>{user?.full_name || user?.nome || "Usuário"}</strong> · Módulo:{" "}
            <strong>{moduloOrigem || "Geral"}</strong>
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Categoria</Label>
              <Select value={categoria} onValueChange={setCategoria}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIAS_CHAMADO.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Prioridade</Label>
              <Select value={prioridade} onValueChange={setPrioridade}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORIDADES_CHAMADO.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Assunto *</Label>
            <Input
              placeholder="Ex: Erro ao gerar etiqueta do lote 123"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={140}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label>Descrição detalhada *</Label>
            <Textarea
              placeholder="Descreva o que aconteceu, passos para reproduzir ou o que precisa..."
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={4}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Contexto (opcional)</Label>
              <Select value={contextoTipo} onValueChange={setContextoTipo}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONTEXTO_TIPOS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {contextoTipo !== "nenhum" && (
              <div className="space-y-1.5">
                <Label>Referência do contexto</Label>
                <Input
                  placeholder="Ex: Leito 12, Prescrição #402..."
                  value={contextoLabel}
                  onChange={(e) => setContextoLabel(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Anexo / Print da tela (opcional, máx. 2 MB)</Label>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Paperclip className="w-3.5 h-3.5" />
                {anexoNome ? "Trocar arquivo" : "Anexar imagem"}
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </label>
              {anexoNome && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded">
                  {anexoNome}
                  <button
                    type="button"
                    onClick={() => {
                      setAnexoNome("");
                      setAnexoData("");
                    }}
                    className="text-slate-400 hover:text-red-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
            </div>
          </div>

          {prioridade === "Crítica" && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Prioridade <strong>Crítica</strong> aciona SLA de 2 horas. Use para paradas de sistema ou bloqueio assistencial.
              </span>
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving} className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white">
              <CheckCircle2 className="w-4 h-4" />
              {saving ? "Enviando..." : "Abrir Chamado"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

