import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FolderOpen } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";

import {
  carregarConfigPastaTxt,
  salvarConfigPastaTxt,
} from "@/api/etiquetadoraService";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ConfiguracaoTrackerDialog({ open, onOpenChange, onSalvo }) {
  const [pasta, setPasta] = useState("");
  const [nomeArquivo, setNomeArquivo] = useState("etiqueta.txt");

  useEffect(() => {
    if (!open) return;
    const cfg = carregarConfigPastaTxt();
    setPasta(cfg.pasta || "");
    setNomeArquivo(cfg.nomeArquivo || "etiqueta.txt");
  }, [open]);

  const handleEscolherPasta = async () => {
    try {
      const selecionada = await openDialog({
        directory: true,
        multiple: false,
        title: "Selecionar pasta compartilhada para os arquivos .TXT",
        defaultPath: pasta || undefined,
      });
      if (typeof selecionada === "string" && selecionada.trim()) {
        setPasta(selecionada);
      }
    } catch (erro) {
      toast.error("Não foi possível abrir o seletor de pastas: " + (erro?.message || erro));
    }
  };

  const handleSalvar = () => {
    try {
      const salva = salvarConfigPastaTxt({ pasta, nomeArquivo });
      onSalvo?.(salva);
      toast.success("Pasta compartilhada configurada com sucesso.");
      onOpenChange(false);
    } catch (erro) {
      toast.error(erro?.message || String(erro));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-blue-600" />
            Pasta Compartilhada (.TXT) da Etiquetadora
          </DialogTitle>
          <DialogDescription>
            O ZORION grava 1 arquivo <code>.txt</code> com o código inicial (13 dígitos) nesta pasta;
            a máquina/software da etiquetadora lê o arquivo e imprime a sequência contínua.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="pasta-txt">Caminho da pasta compartilhada</Label>
            <div className="flex gap-2">
              <Input
                id="pasta-txt"
                value={pasta}
                onChange={(evento) => setPasta(evento.target.value)}
                placeholder="Ex: \\SERVIDOR\Etiquetas  ou  C:\Etiquetas  ou  /mnt/etiquetas"
                autoComplete="off"
                className="font-mono text-xs flex-1"
              />
              <Button type="button" variant="outline" onClick={handleEscolherPasta} className="gap-1.5 shrink-0">
                <FolderOpen className="w-4 h-4" />
                Escolher...
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nome-txt">Nome do arquivo</Label>
            <Input
              id="nome-txt"
              value={nomeArquivo}
              onChange={(evento) => setNomeArquivo(evento.target.value)}
              placeholder="etiqueta.txt"
              className="font-mono text-xs"
            />
          </div>
          <div className="rounded-lg bg-slate-50 border p-2.5 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">Formato gravado no .TXT (1 linha por lote):</div>
            <code className="block font-mono text-[11px] break-all text-blue-700">
              DIPIRONA 500MG COMPRIMIDO;KDH87726;0000033610001;COMUM
            </code>
            <div className="text-[11px] text-slate-500">
              Último campo: <strong>COMUM</strong>, <strong>CONTROLADO</strong> ou <strong>alta_vigilancia</strong>.
              O texto pode ser renomeado em TI &amp; Suporte → Etiquetadora.
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSalvar}>Salvar Pasta</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
