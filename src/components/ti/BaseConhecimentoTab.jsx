import React, { useState, useEffect, useMemo } from "react";
import { db } from "@/api/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { BookOpen, Plus, Search, ThumbsUp, Pencil, Trash2, Eye } from "lucide-react";
import { toast } from "sonner";
import { CATEGORIAS_CHAMADO } from "@/components/ti/AbrirChamadoModal";

const MODULOS_KB = [
  "Geral",
  "Central",
  "Satélite",
  "Etiquetadora",
  "Médico",
  "Enfermagem",
  "Recepção",
  "NIR",
  "RH",
  "RT",
  "Diretoria",
  "Terapia Ocupacional",
  "Serviço Social",
  "Sentinela",
];

export function BaseConhecimentoTab({ user }) {
  const [artigos, setArtigos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtroModulo, setFiltroModulo] = useState("todos");
  const [selecionado, setSelecionado] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState({
    titulo: "",
    modulo: "Geral",
    categoria: "Dúvida de uso",
    tags: "",
    conteudo: "",
  });
  const [saving, setSaving] = useState(false);

  const carregar = async () => {
    setLoading(true);
    try {
      const lista = await db.entities.BaseConhecimentoTI.list();
      const ativos = (lista || [])
        .filter((a) => !a.deleted_at)
        .sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));
      setArtigos(ativos);
      if (selecionado) {
        const atual = ativos.find((a) => a.id === selecionado.id);
        if (atual) setSelecionado(atual);
      }
    } catch {
      setArtigos([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregar();
  }, []);

  const abrirNovo = () => {
    setEditandoId(null);
    setForm({
      titulo: "",
      modulo: "Geral",
      categoria: "Dúvida de uso",
      tags: "",
      conteudo: "",
    });
    setModalOpen(true);
  };

  const abrirEdicao = (artigo) => {
    setEditandoId(artigo.id);
    setForm({
      titulo: artigo.titulo || "",
      modulo: artigo.modulo || "Geral",
      categoria: artigo.categoria || "Dúvida de uso",
      tags: artigo.tags || "",
      conteudo: artigo.conteudo || "",
    });
    setModalOpen(true);
  };

  const salvar = async (e) => {
    e.preventDefault();
    if (!form.titulo.trim() || !form.conteudo.trim()) {
      toast.error("Informe o título e o conteúdo do artigo.");
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const payload = {
        titulo: form.titulo.trim(),
        modulo: form.modulo,
        categoria: form.categoria,
        tags: form.tags.trim(),
        conteudo: form.conteudo.trim(),
        autor_nome: user?.nome || user?.full_name || "TI",
        ativo: true,
        updated_at: now,
      };
      if (editandoId) {
        await db.entities.BaseConhecimentoTI.update(editandoId, payload);
        toast.success("Artigo atualizado.");
      } else {
        await db.entities.BaseConhecimentoTI.create({
          ...payload,
          visualizacoes: 0,
          util_count: 0,
          created_at: now,
        });
        toast.success("Artigo publicado na Base de Conhecimento.");
      }
      setModalOpen(false);
      await carregar();
    } catch (err) {
      toast.error("Erro ao salvar artigo: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const excluir = async (artigo) => {
    if (!window.confirm(`Excluir o artigo "${artigo.titulo}"?`)) return;
    try {
      await db.entities.BaseConhecimentoTI.delete(artigo.id);
      toast.success("Artigo excluído.");
      if (selecionado?.id === artigo.id) setSelecionado(null);
      await carregar();
    } catch {
      toast.error("Erro ao excluir artigo.");
    }
  };

  const selecionarArtigo = async (artigo) => {
    setSelecionado(artigo);
    try {
      await db.entities.BaseConhecimentoTI.update(artigo.id, {
        visualizacoes: Number(artigo.visualizacoes || 0) + 1,
      });
    } catch {
      // ignore
    }
  };

  const marcarUtil = async (artigo) => {
    try {
      const novo = Number(artigo.util_count || 0) + 1;
      await db.entities.BaseConhecimentoTI.update(artigo.id, { util_count: novo });
      toast.success("Marcado como útil!");
      await carregar();
    } catch {
      toast.error("Erro ao registrar voto.");
    }
  };

  const filtrados = useMemo(() => {
    return artigos.filter((a) => {
      if (filtroModulo !== "todos" && a.modulo !== filtroModulo) return false;
      if (busca.trim()) {
        const q = busca.toLowerCase();
        const match =
          (a.titulo || "").toLowerCase().includes(q) ||
          (a.conteudo || "").toLowerCase().includes(q) ||
          (a.tags || "").toLowerCase().includes(q) ||
          (a.categoria || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [artigos, filtroModulo, busca]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
            <Input
              placeholder="Buscar tutoriais, erros comuns ou tags..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={filtroModulo} onValueChange={setFiltroModulo}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os módulos</SelectItem>
              {MODULOS_KB.map((m) => (
                <SelectItem key={m} value={m}>{m}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button size="sm" onClick={abrirNovo} className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white">
          <Plus className="w-4 h-4" /> Novo Artigo
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-2 max-h-[65vh] overflow-y-auto pr-1">
          {loading ? (
            <Card><CardContent className="p-6 text-sm text-slate-500">Carregando artigos...</CardContent></Card>
          ) : filtrados.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-slate-500">
                Nenhum artigo encontrado. Clique em <strong>Novo Artigo</strong> para criar o primeiro guia.
              </CardContent>
            </Card>
          ) : (
            filtrados.map((a) => (
              <Card
                key={a.id}
                onClick={() => selecionarArtigo(a)}
                className={`cursor-pointer transition-colors hover:border-blue-400 ${
                  selecionado?.id === a.id ? "border-blue-600 ring-1 ring-blue-600/30" : ""
                }`}
              >
                <CardContent className="p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary" className="text-[10px]">{a.modulo || "Geral"}</Badge>
                    <span className="text-[11px] text-slate-400 flex items-center gap-2">
                      <span className="inline-flex items-center gap-0.5"><Eye className="w-3 h-3" /> {a.visualizacoes || 0}</span>
                      <span className="inline-flex items-center gap-0.5"><ThumbsUp className="w-3 h-3" /> {a.util_count || 0}</span>
                    </span>
                  </div>
                  <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 line-clamp-1">{a.titulo}</p>
                  <p className="text-xs text-slate-500 line-clamp-2">{a.conteudo}</p>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {!selecionado ? (
            <Card>
              <CardContent className="p-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
                <BookOpen className="w-8 h-8 text-slate-300" />
                Selecione um artigo à esquerda para visualizar ou editar.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="border-b pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="secondary">{selecionado.modulo}</Badge>
                      <Badge variant="outline">{selecionado.categoria}</Badge>
                    </div>
                    <CardTitle className="text-lg">{selecionado.titulo}</CardTitle>
                    <CardDescription className="mt-1">
                      Autor: <strong>{selecionado.autor_nome || "TI"}</strong>
                      {selecionado.tags && <> · Tags: {selecionado.tags}</>}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => marcarUtil(selecionado)} className="gap-1 h-8 text-xs">
                      <ThumbsUp className="w-3.5 h-3.5" /> Útil ({selecionado.util_count || 0})
                    </Button>
                    <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => abrirEdicao(selecionado)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="outline" className="h-8 w-8 text-red-600" onClick={() => excluir(selecionado)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-4">
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {selecionado.conteudo}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[580px]">
          <DialogHeader>
            <DialogTitle>{editandoId ? "Editar Artigo" : "Novo Artigo — Base de Conhecimento"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={salvar} className="space-y-3">
            <div className="space-y-1">
              <Label>Título *</Label>
              <Input
                placeholder="Ex: Como reimprimir etiqueta na Etiquetadora"
                value={form.titulo}
                onChange={(e) => setForm((p) => ({ ...p, titulo: e.target.value }))}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Módulo</Label>
                <Select value={form.modulo} onValueChange={(v) => setForm((p) => ({ ...p, modulo: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MODULOS_KB.map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Categoria</Label>
                <Select value={form.categoria} onValueChange={(v) => setForm((p) => ({ ...p, categoria: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIAS_CHAMADO.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Tags (separadas por vírgula)</Label>
              <Input
                placeholder="etiqueta, hl7, impressora"
                value={form.tags}
                onChange={(e) => setForm((p) => ({ ...p, tags: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Passo a passo / Solução *</Label>
              <Textarea
                rows={7}
                placeholder="Descreva o passo a passo completo para resolver o problema..."
                value={form.conteudo}
                onChange={(e) => setForm((p) => ({ ...p, conteudo: e.target.value }))}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={saving} className="bg-blue-600 hover:bg-blue-700 text-white">
                {saving ? "Salvando..." : "Salvar Artigo"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

