import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Info, Plus, RotateCcw, Save, Tags, Trash2 } from "lucide-react";

import {
  carregarLayoutsEtiqueta,
  salvarLayoutsEtiqueta,
} from "@/api/etiquetadoraService";
import { LAYOUTS_PADRAO } from "@/utils/etiquetaLayoutUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const AMOSTRA = "DIPIRONA 500MG COMPRIMIDO;LOTE-123;0000033610001";

function chaveTipo(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

const ESSENCIAIS = new Map(
  LAYOUTS_PADRAO.map((layout) => [chaveTipo(layout.tipo), layout])
);

function ehEssencial(layout) {
  return ESSENCIAIS.has(chaveTipo(layout?.tipo));
}

function novoLayoutVazio() {
  return {
    id: `layout-${Date.now()}`,
    tipo: "NOVO",
    nome: "NOVO",
  };
}

export function EtiquetadoraConfigTab() {
  const queryClient = useQueryClient();
  const [layouts, setLayouts] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let ativo = true;
    carregarLayoutsEtiqueta()
      .then((lista) => {
        if (ativo) setLayouts(lista);
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  const atualizarLayout = (id, patch) => {
    setLayouts((prev) =>
      prev.map((layout) => (layout.id === id ? { ...layout, ...patch } : layout))
    );
  };

  const adicionarLayout = () => {
    setLayouts((prev) => [...prev, novoLayoutVazio()]);
  };

  const removerLayout = (id) => {
    const layout = layouts.find((item) => item.id === id);
    if (layout && ehEssencial(layout)) {
      toast.error("Os rótulos COMUM, alta_vigilancia e CONTROLADO não podem ser excluídos, apenas renomeados.");
      return;
    }
    if (!window.confirm("Remover este rótulo? Ele deixará de ser usado no TXT.")) {
      return;
    }
    setLayouts((prev) => prev.filter((item) => item.id !== id));
  };

  const restaurarPadrao = (layout) => {
    const padrao = ESSENCIAIS.get(chaveTipo(layout.tipo));
    if (!padrao) return;
    atualizarLayout(layout.id, { nome: padrao.nome });
  };

  const salvar = async () => {
    setSalvando(true);
    try {
      const salvos = await salvarLayoutsEtiqueta(layouts);
      setLayouts(salvos);
      queryClient.invalidateQueries({ queryKey: ["etiquetadora", "layouts"] });
      toast.success("Rótulos do TXT salvos no banco de dados.");
    } catch (erro) {
      toast.error("Erro ao salvar rótulos: " + (erro?.message || erro));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="border-blue-200 bg-blue-50/60 dark:border-blue-900 dark:bg-blue-950/30">
        <CardContent className="flex gap-3 p-4 text-sm text-blue-900 dark:text-blue-200">
          <Info className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">Rótulos do arquivo .TXT da Etiquetadora</p>
            <p className="text-xs leading-relaxed">
              O sistema já classifica cada medicamento sozinho em{" "}
              <strong>COMUM</strong>, <strong>alta_vigilancia</strong> ou{" "}
              <strong>CONTROLADO</strong>. Aqui você só altera o texto que é gravado
              na última coluna do TXT — por exemplo, trocar{" "}
              <code>CONTROLADO</code> por <code>controlado</code>. Nada de campos,
              ordem ou separador: a linha continua{" "}
              <code>descrição;lote;código;rótulo</code>. Tudo fica salvo no banco e
              vale para todas as estações.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Tags className="h-4 w-4" />
          <span>{layouts.length} rótulo(s)</span>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="gap-2" onClick={adicionarLayout}>
            <Plus className="h-4 w-4" /> Adicionar rótulo
          </Button>
          <Button type="button" className="gap-2" onClick={salvar} disabled={salvando || carregando}>
            <Save className="h-4 w-4" />
            {salvando ? "Salvando..." : "Salvar rótulos"}
          </Button>
        </div>
      </div>

      {carregando ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            Carregando rótulos...
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {layouts.map((layout) => {
            const essencial = ehEssencial(layout);
            const padrao = ESSENCIAIS.get(chaveTipo(layout.tipo));
            return (
              <Card key={layout.id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <CardTitle className="flex items-center gap-2 text-base">
                        {layout.nome || "Rótulo"}
                        <Badge variant={essencial ? "default" : "secondary"}>
                          {essencial ? "Automático" : "Personalizado"}
                        </Badge>
                      </CardTitle>
                      <CardDescription>
                        Classificação do sistema: <strong>{layout.tipo || "—"}</strong>
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="gap-1 text-red-600 hover:text-red-700"
                      onClick={() => removerLayout(layout.id)}
                      disabled={essencial}
                      title={
                        essencial
                          ? "Rótulo automático: renomeie em vez de excluir"
                          : "Remover rótulo"
                      }
                    >
                      <Trash2 className="h-4 w-4" /> Remover
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label className="text-xs font-bold uppercase text-slate-500">
                        Classificação (chave do sistema)
                      </Label>
                      <Input
                        value={layout.tipo}
                        readOnly={essencial}
                        onChange={(e) =>
                          atualizarLayout(layout.id, { tipo: e.target.value })
                        }
                        className="mt-1 h-9 font-mono"
                      />
                    </div>
                    <div>
                      <Label className="text-xs font-bold uppercase text-slate-500">
                        Texto gravado no TXT
                      </Label>
                      <div className="mt-1 flex gap-2">
                        <Input
                          value={layout.nome}
                          onChange={(e) =>
                            atualizarLayout(layout.id, { nome: e.target.value })
                          }
                          className="h-9 font-mono"
                          placeholder={padrao?.nome || "RÓTULO"}
                        />
                        {essencial && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-9 w-9 shrink-0"
                            onClick={() => restaurarPadrao(layout)}
                            title={`Restaurar padrão (${padrao?.nome})`}
                          >
                            <RotateCcw className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md border border-dashed bg-white p-3 dark:bg-slate-950">
                    <p className="mb-1 text-[11px] font-bold uppercase text-slate-500">
                      Como sai no TXT
                    </p>
                    <code className="block break-all font-mono text-xs text-emerald-700 dark:text-emerald-400">
                      {`${AMOSTRA};${layout.nome || "—"}`}
                    </code>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
