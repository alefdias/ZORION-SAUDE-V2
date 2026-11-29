import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Package,
  Pill,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  addDaysISO as addDays,
  doseDiaria,
  hojeISO,
  quantidadeParaDias as quantidade,
} from "@/utils/medicoUtils";

function fmt(value) {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [ano, mes, dia] = iso.split("-");
  if (!ano || !mes || !dia) return String(value);
  return `${dia}/${mes}/${ano}`;
}

export function CicloEntregaModal({
  open,
  onOpenChange,
  patient,
  prescricoes = [],
  onConfirm,
}) {
  const cobertura = String(patient?.ciclo_coberto_ate || "").slice(0, 10);
  const [complemento, setComplemento] = useState(false);
  const [tipo, setTipo] = useState("8");
  const [dias, setDias] = useState(8);
  const [dataInicio, setDataInicio] = useState(hojeISO());
  const [justificativa, setJustificativa] = useState("");

  const inicioComplemento =
    cobertura && cobertura >= hojeISO() ? addDays(cobertura, 1) : hojeISO();

  useEffect(() => {
    if (!open) return;
    const temCobertura = Boolean(cobertura);
    setComplemento(temCobertura);
    setTipo("8");
    setDias(8);
    setDataInicio(
      temCobertura && cobertura >= hojeISO() ? addDays(cobertura, 1) : hojeISO()
    );
    setJustificativa("");
  }, [open, cobertura]);

  const prescricoesAtivas = useMemo(
    () =>
      (Array.isArray(prescricoes) ? prescricoes : []).filter(
        (p) =>
          !p.deleted_at &&
          String(p.status || "Ativa") === "Ativa" &&
          (String(p.pacienteId || p.paciente_id) === String(patient?.id))
      ),
    [prescricoes, patient?.id]
  );

  const escolherTipo = (value) => {
    setTipo(value);
    if (value === "8") setDias(8);
    if (value === "15") setDias(15);
    if (value === "custom") setDias((atual) => (atual === 8 || atual === 15 ? 30 : atual));
  };

  const dataFim = addDays(dataInicio, Math.max(1, Number(dias)) - 1);
  const totalUnidades = prescricoesAtivas.reduce(
    (total, p) => total + quantidade(p, dias),
    0
  );
  const precisaJustificar = Number(dias) > 30;

  const confirmar = () => {
    if (!patient?.id) return;
    if (!dias || Number(dias) < 1 || Number(dias) > 90) return;
    if (precisaJustificar && !justificativa.trim()) return;
    onConfirm?.({
      paciente: patient,
      dias: Number(dias),
      dataInicio,
      dataFim,
      complemento,
      justificativa: justificativa.trim(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-teal-600" />
            Programar ciclo de entrega
          </DialogTitle>
          <DialogDescription>
            {patient?.nome || "Paciente"} · Prontuário {patient?.prontuario || "—"} ·{" "}
            {patient?.alaNome || "—"} / {patient?.leito || "—"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Cobertura atual
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span
                className={cn(
                  "text-lg font-bold",
                  !cobertura
                    ? "text-rose-600"
                    : cobertura < hojeISO()
                    ? "text-rose-600"
                    : "text-emerald-600"
                )}
              >
                {fmt(cobertura)}
              </span>
              <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-600">
                {patient?.ultimo_ciclo_dias
                  ? `Último ciclo: ${patient.ultimo_ciclo_dias} dias`
                  : "Sem ciclo anterior"}
              </Badge>
            </div>
          </div>

          <div>
            <Label className="mb-2 block">Tipo de ciclo</Label>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { value: "8", label: "8 dias", sub: "Ciclo padrão" },
                { value: "15", label: "15 dias", sub: "Quinzenal" },
                { value: "custom", label: "Personalizado", sub: "1 a 90 dias" },
              ].map((opcao) => (
                <button
                  key={opcao.value}
                  type="button"
                  onClick={() => escolherTipo(opcao.value)}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors",
                    tipo === opcao.value
                      ? "border-teal-600 bg-teal-50 text-teal-900"
                      : "border-slate-200 bg-white text-slate-700 hover:border-teal-300"
                  )}
                >
                  <p className="text-sm font-bold">{opcao.label}</p>
                  <p className="text-xs text-slate-500">{opcao.sub}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Dias do ciclo *</Label>
              <Input
                type="number"
                min="1"
                max="90"
                value={dias}
                onChange={(e) => {
                  setDias(Number(e.target.value));
                  setTipo("custom");
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Data de início *</Label>
              <Input
                type="date"
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Data de fim</Label>
              <Input type="date" value={dataFim} readOnly className="bg-slate-50" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {complemento ? "Complemento de ciclo" : "Novo ciclo"}
              </p>
              <p className="text-xs text-slate-500">
                {complemento
                  ? `A cobertura começa em ${fmt(inicioComplemento)}, sem sobreposição.`
                  : "O ciclo começa na data informada."}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const proximo = !complemento;
                setComplemento(proximo);
                setDataInicio(proximo ? inicioComplemento : hojeISO());
              }}
            >
              {complemento ? "Usar novo ciclo" : "Complementar cobertura"}
            </Button>
          </div>

          {precisaJustificar && (
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <AlertTriangle className="h-4 w-4" />
                Ciclo acima de 30 dias exige justificativa.
              </p>
              <Textarea
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
                placeholder="Justifique o ciclo personalizado"
                rows={2}
              />
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
              <p className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                <Package className="h-4 w-4 text-teal-600" />
                Prévia da separação
              </p>
              <Badge variant="outline" className="border-teal-200 bg-teal-50 text-teal-700">
                {totalUnidades} unidade(s)
              </Badge>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {prescricoesAtivas.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                      <Pill className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />
                      {p.medicamentoNome || "Medicamento"}
                    </p>
                    <p className="text-xs text-slate-500">
                      Dose diária {doseDiaria(p)} · {p.viaAdministracao || "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {quantidade(p, dias)} un
                    </p>
                    <p className="text-[10px] text-slate-400">para {dias} dias</p>
                  </div>
                </div>
              ))}
              {prescricoesAtivas.length === 0 && (
                <p className="px-4 py-6 text-center text-sm text-slate-500">
                  Nenhuma prescrição ativa para este paciente.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-xs text-teal-800">
            A quantidade é calculada por dose diária × dias. A separação e a baixa em estoque
            usam FEFO na etapa seguinte.
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange?.(false)}>
            Cancelar
          </Button>
          <Button
            className="bg-teal-600 text-white hover:bg-teal-700"
            onClick={confirmar}
            disabled={
              prescricoesAtivas.length === 0 ||
              !dias ||
              Number(dias) > 90 ||
              (precisaJustificar && !justificativa.trim())
            }
          >
            <Check className="mr-2 h-4 w-4" />
            Confirmar e separar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default CicloEntregaModal;
