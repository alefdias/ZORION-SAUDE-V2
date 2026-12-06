import React, { useState, useEffect } from "react";
import {
  lerConfigTI,
  salvarConfigTI,
  CONFIG_KEYS,
  SLA_PADRAO,
} from "@/api/tiService";
import { CATEGORIAS_CHAMADO } from "@/components/ti/AbrirChamadoModal";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Clock, Tags, PhoneCall, Plus, X, Save } from "lucide-react";
import { toast } from "sonner";

export function ConfiguracoesTITab() {
  const [sla, setSla] = useState(SLA_PADRAO);
  const [categorias, setCategorias] = useState(CATEGORIAS_CHAMADO);
  const [novaCat, setNovaCat] = useState("");
  const [plantao, setPlantao] = useState({
    responsavel: "",
    telefone: "",
    escalonamento: "",
    horarioAtendimento: "07:00 às 19:00 (Plantão 24h para Críticos)",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    lerConfigTI(CONFIG_KEYS.SLA_PRIORIDADES, SLA_PADRAO).then((v) => v && setSla({ ...SLA_PADRAO, ...v }));
    lerConfigTI(CONFIG_KEYS.CATEGORIAS, CATEGORIAS_CHAMADO).then((v) => Array.isArray(v) && v.length && setCategorias(v));
    lerConfigTI(CONFIG_KEYS.PLANTAO_TI, null).then((v) => v && setPlantao((p) => ({ ...p, ...v })));
  }, []);

  const adicionarCategoria = () => {
    const clean = novaCat.trim();
    if (!clean) return;
    if (categorias.includes(clean)) {
      toast.error("Categoria já existe.");
      return;
    }
    setCategorias((prev) => [...prev, clean]);
    setNovaCat("");
  };

  const removerCategoria = (cat) => {
    setCategorias((prev) => prev.filter((c) => c !== cat));
  };

  const salvarTudo = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await salvarConfigTI(CONFIG_KEYS.SLA_PRIORIDADES, {
        Crítica: Math.max(1, Number(sla.Crítica) || 2),
        Alta: Math.max(1, Number(sla.Alta) || 4),
        Normal: Math.max(1, Number(sla.Normal) || 24),
        Baixa: Math.max(1, Number(sla.Baixa) || 72),
      });
      await salvarConfigTI(CONFIG_KEYS.CATEGORIAS, categorias);
      await salvarConfigTI(CONFIG_KEYS.PLANTAO_TI, plantao);
      toast.success("Configurações de TI salvas com sucesso!");
    } catch (err) {
      toast.error("Erro ao salvar configurações: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={salvarTudo} className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" /> Prazos de SLA por Prioridade (em horas)
            </CardTitle>
            <CardDescription>Define o tempo máximo de atendimento antes de sinalizar SLA estourado</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            {["Crítica", "Alta", "Normal", "Baixa"].map((prio) => (
              <div key={prio} className="space-y-1">
                <Label className="text-xs font-semibold">{prio} (horas)</Label>
                <Input
                  type="number"
                  min={1}
                  max={720}
                  value={sla[prio] ?? ""}
                  onChange={(e) => setSla((p) => ({ ...p, [prio]: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-blue-600" /> Plantão & Escalonamento TI
            </CardTitle>
            <CardDescription>Contatos de plantão e regras para incidentes críticos</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="space-y-1">
              <Label className="text-xs">Plantonista / Responsável atual</Label>
              <Input
                value={plantao.responsavel}
                onChange={(e) => setPlantao((p) => ({ ...p, responsavel: e.target.value }))}
                placeholder="Ex: Alef Dias"
                className="h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Ramal / WhatsApp</Label>
                <Input
                  value={plantao.telefone}
                  onChange={(e) => setPlantao((p) => ({ ...p, telefone: e.target.value }))}
                  placeholder="Ex: Ramal 2010"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Escalonamento (nível 2)</Label>
                <Input
                  value={plantao.escalonamento}
                  onChange={(e) => setPlantao((p) => ({ ...p, escalonamento: e.target.value }))}
                  placeholder="Coordenação TI"
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Horário de atendimento</Label>
              <Input
                value={plantao.horarioAtendimento}
                onChange={(e) => setPlantao((p) => ({ ...p, horarioAtendimento: e.target.value }))}
                className="h-9 text-xs"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Tags className="w-4 h-4 text-blue-600" /> Categorias de Chamados
          </CardTitle>
          <CardDescription>Personalize as categorias exibidas na abertura de chamados</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {categorias.map((cat) => (
              <Badge key={cat} variant="secondary" className="gap-1 py-1 px-2.5 text-xs">
                {cat}
                <button
                  type="button"
                  onClick={() => removerCategoria(cat)}
                  className="hover:text-red-600"
                  title="Remover"
                >
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            ))}
          </div>
          <div className="flex gap-2 max-w-md">
            <Input
              placeholder="Nova categoria..."
              value={novaCat}
              onChange={(e) => setNovaCat(e.target.value)}
              className="h-9 text-xs"
            />
            <Button type="button" variant="outline" size="sm" onClick={adicionarCategoria} className="h-9 gap-1">
              <Plus className="w-3.5 h-3.5" /> Adicionar
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving} className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white">
          <Save className="w-4 h-4" />
          {saving ? "Salvando..." : "Salvar Configurações TI"}
        </Button>
      </div>
    </form>
  );
}

