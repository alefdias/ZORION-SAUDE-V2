import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Hash,
  Printer,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import {
  definirCodigoBase,
  carregarLayoutsEtiqueta,
  enviarEtiquetaParaPastaTxt,
  enviarEtiquetasParaTracker,
  gerarEtiquetas,
  imprimirEtiquetasUniversal,
  montarPreviaTxtEtiqueta,
  proximaSequenciaMedicamento,
  registrarProgressoEtiquetagem,
} from "@/api/etiquetadoraService";
import {
  extrairCodigoBaseDoMedicamento,
  formatarCodigoUnitario,
  gerarCodigos,
  medicamentoControlado,
  medicamentoMav,
} from "@/utils/etiquetadoraUtils";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const MAXIMO_PREVIA = 12;

function formatarValidade(validade) {
  if (!validade) return "sem validade";
  const texto = String(validade);
  const iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const mes = texto.match(/^(\d{4})-(\d{2})$/);
  if (mes) return `${mes[2]}/${mes[1]}`;
  return texto;
}

export function EtiquetarMedicamentoDialog({
  open,
  onOpenChange,
  medicamento,
  config,
  quantidadeInicial,
  loteInicialId,
  transferenciaFila,
}) {
  const queryClient = useQueryClient();
  const medicamentoId = medicamento?.id;

  const { data: layoutsTxt = [] } = useQuery({
    queryKey: ["etiquetadora", "layouts"],
    queryFn: carregarLayoutsEtiqueta,
    enabled: Boolean(open),
    staleTime: 60_000,
  });

  const [quantidade, setQuantidade] = useState("1");
  const [loteId, setLoteId] = useState("");
  const [inicio, setInicio] = useState(1);
  const [carregandoSequencia, setCarregandoSequencia] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [baseLocal, setBaseLocal] = useState("");
  const [etiquetasGeradas, setEtiquetasGeradas] = useState([]);
  const [respostaTracker, setRespostaTracker] = useState("");

  useEffect(() => {
    if (!open || !medicamentoId) return;

    setQuantidade(quantidadeInicial ? String(quantidadeInicial) : "1");
    setLoteId(loteInicialId || medicamento?.lotes?.[0]?.id || "");
    setBaseLocal(extrairCodigoBaseDoMedicamento(medicamento));
    setEtiquetasGeradas([]);
    setRespostaTracker("");
    setInicio(1);
    setCarregandoSequencia(true);

    let ativo = true;
    proximaSequenciaMedicamento(medicamentoId)
      .then((sequencia) => {
        if (ativo) setInicio(sequencia);
      })
      .catch(() => {
        if (ativo) setInicio(1);
      })
      .finally(() => {
        if (ativo) setCarregandoSequencia(false);
      });

    return () => {
      ativo = false;
    };
    // A identidade do objeto muda quando a lista é invalidada; o id é estável.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, medicamentoId]);

  const lote = useMemo(
    () => (medicamento?.lotes || []).find((item) => item.id === loteId) || null,
    [medicamento, loteId]
  );

  const quantidadeNumero = Number(quantidade);
  const quantidadeValida =
    Number.isInteger(quantidadeNumero) &&
    quantidadeNumero >= 1 &&
    quantidadeNumero <= 10000;

  const codigosPreview = useMemo(() => {
    if (!baseLocal || !quantidadeValida) return [];
    return gerarCodigos(baseLocal, inicio, quantidadeNumero);
  }, [baseLocal, inicio, quantidadeNumero, quantidadeValida]);

  const itensPreview = useMemo(
    () =>
      codigosPreview.slice(0, MAXIMO_PREVIA).map((codigo, indice) => ({
        sequencial: inicio + indice,
        codigo,
      })),
    [codigosPreview, inicio]
  );

  const mensagemPreview = useMemo(() => {
    if (!medicamento || !baseLocal) return "";
    return montarPreviaTxtEtiqueta({
      medicamento,
      lote,
      sequencial: inicio,
      codigoBase: baseLocal,
      layouts: layoutsTxt,
    });
  }, [medicamento, lote, inicio, baseLocal, layoutsTxt]);

  const controlado = medicamentoControlado(medicamento);
  const mav = medicamentoMav(medicamento);
  const estoqueCentral = Number(medicamento?.estoque_atual) || 0;

  const handleDefinirBase = async () => {
    try {
      const base = await definirCodigoBase(medicamento.id);
      setBaseLocal(base);
      queryClient.invalidateQueries({ queryKey: ["etiquetadora"] });
      toast.success(`Código-base ${base} definido.`);
    } catch (erro) {
      toast.error(erro?.message || String(erro));
    }
  };

  const handleGerar = async (enviar) => {
    if (!quantidadeValida) {
      toast.error("Informe uma quantidade entre 1 e 10000.");
      return;
    }
    if (!baseLocal) {
      toast.error("Defina o código-base antes de gerar as etiquetas.");
      return;
    }

    setGerando(true);
    setRespostaTracker("");
    try {
      const geradas = await gerarEtiquetas({
        medicamento,
        lote,
        quantidade: quantidadeNumero,
      });
      setEtiquetasGeradas(geradas);
      setInicio(geradas[geradas.length - 1].sequencial + 1);
      if (transferenciaFila?.id) {
        await registrarProgressoEtiquetagem(transferenciaFila.id, geradas.length).catch(() => {});
      }
      queryClient.invalidateQueries({ queryKey: ["etiquetadora"] });
      toast.success(
        `${geradas.length} etiqueta(s) geradas: ${geradas[0].codigo} até ${
          geradas[geradas.length - 1].codigo
        }.`
      );

      if (enviar === "txt") {
        const resTxt = await enviarEtiquetaParaPastaTxt({
          medicamento,
          lote,
          etiquetas: geradas,
        });
        setRespostaTracker(`Arquivo gravado: ${resTxt.caminhoGravado}`);
        toast.success(`Arquivo .TXT gravado na pasta (${resTxt.linha})`);
        if (resTxt.aviso) toast.warning(resTxt.aviso);
        queryClient.invalidateQueries({ queryKey: ["etiquetadora"] });
      } else if (enviar === "termica") {
        await imprimirEtiquetasUniversal(geradas);
        toast.success("Enviado para a impressora térmica.");
      } else if (enviar) {
        const resultado = await enviarEtiquetasParaTracker({
          etiquetas: geradas,
          config,
        });
        setRespostaTracker(resultado.resposta || "(sem resposta do tracker)");
        if (resultado.erro) {
          toast.error(`Tracker recusou: ${resultado.resposta}`);
        } else {
          toast.success("Mensagem HL7 enviada ao tracker.");
        }
        queryClient.invalidateQueries({ queryKey: ["etiquetadora"] });
      }
    } catch (erro) {
      toast.error(erro?.message || String(erro));
    } finally {
      setGerando(false);
    }
  };

  const handleCopiar = async () => {
    if (!mensagemPreview) return;
    try {
      await navigator.clipboard.writeText(mensagemPreview.replace(/\r/g, "\r\n"));
      toast.success("Mensagem HL7 copiada.");
    } catch {
      toast.error("Não foi possível copiar a mensagem.");
    }
  };

  const handleReenviar = async () => {
    if (!etiquetasGeradas.length) return;
    setGerando(true);
    try {
      const resultado = await enviarEtiquetasParaTracker({
        etiquetas: etiquetasGeradas,
        config,
      });
      setRespostaTracker(resultado.resposta || "(sem resposta do tracker)");
      if (resultado.erro) {
        toast.error(`Tracker recusou: ${resultado.resposta}`);
      } else {
        toast.success("Etiquetas reenviadas ao tracker.");
      }
      queryClient.invalidateQueries({ queryKey: ["etiquetadora"] });
    } catch (erro) {
      toast.error(erro?.message || String(erro));
    } finally {
      setGerando(false);
    }
  };

  if (!medicamento) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-blue-600" />
            Etiquetar {medicamento.nome}
          </DialogTitle>
          <DialogDescription>
            Código-base {baseLocal || "não definido"} · estoque central{" "}
            {estoqueCentral} unidade(s). As etiquetas são identificação; a
            geração não movimenta estoque.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-sm gap-1">
            <Hash className="w-3.5 h-3.5" />
            {baseLocal || "sem código-base"}
          </Badge>
          {controlado && (
            <Badge className="bg-amber-100 text-amber-800 border-amber-200 gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              Controlado (Portaria 344)
            </Badge>
          )}
          {mav && (
            <Badge className="bg-rose-100 text-rose-800 border-rose-200 gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              MAV
            </Badge>
          )}
          <Badge variant="outline">
            {medicamento.concentracao || medicamento.apresentacao || "sem concentração"}
          </Badge>
        </div>

        {!baseLocal && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <p className="text-sm text-amber-900 flex-1">
              Este medicamento ainda não tem código-base. Defina um código
              numérico para liberar a geração das etiquetas.
            </p>
            <Button size="sm" variant="outline" onClick={handleDefinirBase}>
              Definir código-base
            </Button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Lote</Label>
            {(medicamento.lotes || []).length === 0 ? (
              <div className="h-9 rounded-md border border-dashed px-3 flex items-center text-xs text-slate-500">
                Nenhum lote vinculado — a etiqueta sairá sem lote/validade.
              </div>
            ) : (
              <Select value={loteId} onValueChange={setLoteId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o lote" />
                </SelectTrigger>
                <SelectContent>
                  {medicamento.lotes.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.numero_lote || "sem número"} ·{" "}
                      {formatarValidade(item.data_validade)} ·{" "}
                      {Number(item.quantidade_atual) || 0} un.
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="quantidade-etiquetas">Quantidade de etiquetas</Label>
            <Input
              id="quantidade-etiquetas"
              type="number"
              min={1}
              max={10000}
              value={quantidade}
              onChange={(evento) => setQuantidade(evento.target.value)}
            />
            <p className="text-[11px] text-slate-500">
              {carregandoSequencia
                ? "Calculando o próximo sequencial..."
                : `Próximo código: ${
                    baseLocal
                      ? formatarCodigoUnitario(baseLocal, inicio)
                      : "defina o código-base"
                  }`}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Prévia dos códigos unitizados</Label>
            <span className="text-xs text-slate-500">
              {codigosPreview.length} código(s)
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-xl border bg-slate-50 p-3 min-h-[52px]">
            {codigosPreview.length === 0 ? (
              <span className="text-xs text-slate-500">
                Informe o código-base e uma quantidade válida.
              </span>
            ) : (
              <>
                {codigosPreview.slice(0, MAXIMO_PREVIA).map((codigo) => (
                  <Badge key={codigo} variant="secondary" className="font-mono">
                    {codigo}
                  </Badge>
                ))}
                {codigosPreview.length > MAXIMO_PREVIA && (
                  <Badge variant="outline">
                    +{codigosPreview.length - MAXIMO_PREVIA} código(s)
                  </Badge>
                )}
              </>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>
              Mensagem HL7 para o tracker
              {codigosPreview.length > MAXIMO_PREVIA && (
                <span className="ml-2 text-xs font-normal text-slate-500">
                  prévia das {MAXIMO_PREVIA} primeiras de {codigosPreview.length}
                </span>
              )}
            </Label>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 gap-1 text-xs"
              onClick={handleCopiar}
              disabled={!mensagemPreview}
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              Copiar
            </Button>
          </div>
          <pre className="max-h-52 overflow-auto rounded-xl bg-slate-950 text-emerald-200 text-[11px] leading-relaxed p-3 whitespace-pre-wrap break-all">
            {mensagemPreview
              ? mensagemPreview.replace(/\r/g, "\n").trim()
              : "Sem mensagem para pré-visualizar."}
          </pre>
        </div>

        {etiquetasGeradas.length > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
              <CheckCircle2 className="w-4 h-4" />
              {etiquetasGeradas.length} etiqueta(s) geradas e persistidas.
            </div>
            <p className="text-xs text-emerald-800">
              {etiquetasGeradas[0].codigo} até{" "}
              {etiquetasGeradas[etiquetasGeradas.length - 1].codigo}
              {respostaTracker ? ` · tracker: ${respostaTracker}` : ""}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="gap-1"
              onClick={handleReenviar}
              disabled={gerando}
            >
              <Send className="w-3.5 h-3.5" />
              Reenviar estas etiquetas
            </Button>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button
            variant="outline"
            className="gap-1"
            onClick={() => handleGerar(false)}
            disabled={gerando || !baseLocal || !quantidadeValida}
          >
            <Hash className="w-4 h-4" />
            {gerando ? "Gerando..." : "Somente gerar"}
          </Button>
          <Button
            variant="outline"
            className="gap-1 border-blue-300 text-blue-700 hover:bg-blue-50"
            onClick={() => handleGerar("termica")}
            disabled={gerando || !baseLocal || !quantidadeValida}
          >
            <Printer className="w-4 h-4" />
            {gerando ? "Imprimindo..." : "Gerar e Imprimir Térmica"}
          </Button>
          <Button
            className="gap-1 bg-blue-600 hover:bg-blue-700 text-white"
            onClick={() => handleGerar("txt")}
            disabled={gerando || !baseLocal || !quantidadeValida}
          >
            <Send className="w-4 h-4" />
            {gerando ? "Gravando .TXT..." : "Gerar e Gravar .TXT na Pasta"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
