import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Settings2 } from "lucide-react";

import {
  carregarConfiguracaoTracker,
  salvarConfiguracaoTracker,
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
  const [host, setHost] = useState("");
  const [porta, setPorta] = useState("21000");

  useEffect(() => {
    if (!open) return;
    const config = carregarConfiguracaoTracker();
    setHost(config.host);
    setPorta(String(config.porta));
  }, [open]);

  const handleSalvar = () => {
    try {
      const salva = salvarConfiguracaoTracker({ host, porta });
      onSalvo?.(salva);
      toast.success("Configuração do tracker salva.");
      onOpenChange(false);
    } catch (erro) {
      toast.error(erro?.message || String(erro));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-blue-600" />
            Tracker de etiquetas
          </DialogTitle>
          <DialogDescription>
            O tracker do fornecedor escuta nesta porta TCP e repassa a etiqueta
            para a impressora. O ZORION não fala com a impressora diretamente.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="tracker-host">Host / IP do tracker</Label>
            <Input
              id="tracker-host"
              value={host}
              onChange={(evento) => setHost(evento.target.value)}
              placeholder="127.0.0.1"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tracker-porta">Porta TCP</Label>
            <Input
              id="tracker-porta"
              type="number"
              min={1}
              max={65535}
              value={porta}
              onChange={(evento) => setPorta(evento.target.value)}
              placeholder="21000"
            />
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            A mensagem sai em HL7 v2.5, com um segmento <code>ZLB</code> por
            etiqueta. Resposta vazia do tracker é tratada como sucesso; respostas
            iniciadas por <code>ERRO</code>/<code>ERROR</code> são tratadas como
            falha.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSalvar}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
