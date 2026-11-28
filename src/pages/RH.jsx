import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/db";
import { useEdition } from "@/lib/EditionContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  UserPlus,
  Users,
  Check,
  RefreshCw,
  Pencil,
  UserX,
  ShieldCheck,
  Building2,
} from "lucide-react";
import { normalizeSearch } from "@/utils/searchUtils";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const PERFIS = [
  { value: "administrador", label: "Administrador" },
  { value: "farmaceutico", label: "Farmacêutico" },
  { value: "auxiliar_farmacia", label: "Auxiliar de Farmácia" },
  { value: "enfermeiro", label: "Enfermeiro" },
  { value: "tecnico_enfermagem", label: "Técnico de Enfermagem" },
  { value: "medico", label: "Médico" },
  { value: "recepcionista", label: "Recepcionista" },
  { value: "rh", label: "RH" },
  { value: "diretoria", label: "Diretoria" },
];

const MODULOS = [
  { id: "estoque_farmacia", label: "Farmácia Central" },
  { id: "farmacia_satelite", label: "Farmácia Satélite" },
  { id: "responsavel_tecnico", label: "RT" },
  { id: "pacientes_medicao", label: "Pacientes / Medicação" },
  { id: "enfermagem", label: "Enfermagem" },
  { id: "recepcao", label: "Recepção" },
  { id: "medico", label: "Médico" },
  { id: "rh", label: "RH" },
  { id: "diretoria", label: "Diretoria" },
  { id: "carrinho_parada", label: "Carrinho de Parada" },
];

const TURNOS = ["Diurno", "Manhã", "Tarde", "Noite", "Integral"];

const NIVEIS = [
  { value: "ver", label: "Somente ver" },
  { value: "operar", label: "Operar" },
  { value: "gerenciar", label: "Gerenciar" },
];

const FORM_INICIAL = {
  nome: "",
  login: "",
  senha: "",
  perfil: "farmaceutico",
  crf: "",
  coren: "",
  crm: "",
  conselhoUf: "",
  setor: "",
  turno: "Diurno",
  modulos: ["estoque_farmacia", "farmacia_satelite"],
  permissoes: {
    estoque_farmacia: "operar",
    farmacia_satelite: "operar",
  },
};

function parsePermissoes(valor) {
  if (!valor) return {};
  if (typeof valor === "object") return valor;
  try {
    const parsed = JSON.parse(valor);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function parseModulos(valor) {
  if (!valor) return [];
  if (Array.isArray(valor)) return valor;
  try {
    const parsed = JSON.parse(valor);
    if (Array.isArray(parsed)) return parsed;
  } catch (_) {
    // formato antigo separado por vírgula
  }
  return String(valor)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function rotuloPerfil(perfil) {
  return PERFIS.find((p) => p.value === perfil)?.label || perfil || "Não informado";
}

function conselhoDoUsuario(usuario) {
  if (usuario.crf) return `CRF ${usuario.crf}`;
  if (usuario.coren) return `COREN ${usuario.coren}`;
  if (usuario.crm) return `CRM ${usuario.crm}`;
  return "—";
}

function precisaConselho(perfil) {
  return ["farmaceutico", "enfermeiro", "tecnico_enfermagem", "medico"].includes(perfil);
}

export default function RH() {
  const queryClient = useQueryClient();
  const { edition } = useEdition();

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [usuarioParaDesativar, setUsuarioParaDesativar] = useState(null);
  const [form, setForm] = useState(FORM_INICIAL);

  const { data: usuarios = [], isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["usuarios"],
    queryFn: () => db.entities.Usuario.list(),
  });

  const { data: alas = [] } = useQuery({
    queryKey: ["alas"],
    queryFn: () => db.entities.Ala.list(),
  });

  const setores = useMemo(() => {
    const nomes = alas
      .filter((ala) => !ala.deleted_at && ala.nome)
      .map((ala) => String(ala.nome).trim())
      .filter(Boolean);
    return Array.from(new Set(nomes)).sort((a, b) => a.localeCompare(b));
  }, [alas]);

  const stats = useMemo(() => {
    const total = usuarios.length;
    const farmaceuticos = usuarios.filter((u) =>
      String(u.perfil || "").toLowerCase().includes("farmac")
    ).length;
    const enfermagem = usuarios.filter((u) => {
      const perfil = String(u.perfil || "").toLowerCase();
      return perfil.includes("enfermeir") || perfil.includes("tecnico");
    }).length;
    const comConselho = usuarios.filter((u) => u.crf || u.coren || u.crm).length;

    return { total, farmaceuticos, enfermagem, comConselho };
  }, [usuarios]);

  const filtrados = useMemo(() => {
    const termo = normalizeSearch(search);
    if (!termo) return usuarios;
    const termos = termo.split(/\s+/).filter(Boolean);

    return usuarios.filter((usuario) => {
      const texto = normalizeSearch(
        `${usuario.nome || ""} ${usuario.login || ""} ${usuario.perfil || ""} ${usuario.setor || ""} ${usuario.turno || ""} ${usuario.crf || ""} ${usuario.coren || ""} ${usuario.crm || ""}`
      );
      return termos.every((t) => texto.includes(t));
    });
  }, [usuarios, search]);

  const abrirNovo = () => {
    setEditingId(null);
    setForm(FORM_INICIAL);
    setDialogOpen(true);
  };

  const abrirEdicao = (usuario) => {
    setEditingId(usuario.id);
    setForm({
      nome: usuario.nome || "",
      login: usuario.login || "",
      senha: "",
      perfil: usuario.perfil || "farmaceutico",
      crf: usuario.crf || "",
      coren: usuario.coren || "",
      crm: usuario.crm || "",
      conselhoUf: usuario.conselho_uf || "",
      setor: usuario.setor || "",
      turno: usuario.turno || "Diurno",
      modulos: parseModulos(usuario.modulos),
      permissoes: parsePermissoes(usuario.permissoes),
    });
    setDialogOpen(true);
  };

  const toggleModulo = (id) => {
    setForm((prev) => {
      const atual = prev.modulos || [];
      const ativo = atual.includes(id);
      const permissoes = { ...(prev.permissoes || {}) };

      if (ativo) {
        delete permissoes[id];
      } else if (!permissoes[id]) {
        permissoes[id] = "operar";
      }

      return {
        ...prev,
        modulos: ativo ? atual.filter((item) => item !== id) : [...atual, id],
        permissoes,
      };
    });
  };

  const salvar = async (event) => {
    event.preventDefault();

    const nome = form.nome.trim();
    const login = form.login.trim();

    if (!nome) {
      toast.error("Informe o nome do funcionário.");
      return;
    }
    if (!login) {
      toast.error("Informe o login de acesso.");
      return;
    }
    if (!editingId && !form.senha.trim()) {
      toast.error("Informe a senha provisória.");
      return;
    }
    if (!form.modulos.length) {
      toast.error("Selecione pelo menos um módulo de acesso.");
      return;
    }

    if (form.perfil === "farmaceutico" && !form.crf.trim()) {
      toast.error("CRF é obrigatório para Farmacêutico.");
      return;
    }
    if (["enfermeiro", "tecnico_enfermagem"].includes(form.perfil) && !form.coren.trim()) {
      toast.error("COREN é obrigatório para Enfermeiro/Técnico.");
      return;
    }
    if (form.perfil === "medico" && !form.crm.trim()) {
      toast.error("CRM é obrigatório para Médico.");
      return;
    }

    const duplicado = usuarios.some(
      (u) =>
        String(u.login || "").trim().toLowerCase() === login.toLowerCase() &&
        String(u.id) !== String(editingId)
    );
    if (duplicado) {
      toast.error("Já existe um funcionário com esse login.");
      return;
    }

    const payload = {
      nome,
      login,
      perfil: form.perfil,
      cargo: form.perfil,
      crf: form.perfil === "farmaceutico" || form.perfil === "administrador" ? form.crf.trim() : "",
      coren:
        form.perfil === "enfermeiro" || form.perfil === "tecnico_enfermagem"
          ? form.coren.trim()
          : "",
      crm: form.perfil === "medico" ? form.crm.trim() : "",
      conselho_uf: form.conselhoUf.trim(),
      conselho_valido: precisaConselho(form.perfil)
        ? Boolean(
            (form.perfil === "farmaceutico" && form.crf.trim()) ||
            (["enfermeiro", "tecnico_enfermagem"].includes(form.perfil) && form.coren.trim()) ||
            (form.perfil === "medico" && form.crm.trim())
          )
        : false,
      setor: form.setor.trim(),
      turno: form.turno,
      modulos: JSON.stringify(form.modulos),
      permissoes: JSON.stringify(form.permissoes || {}),
    };

    setSaving(true);
    try {
      if (editingId) {
        if (form.senha.trim()) {
          payload.senha = form.senha.trim();
          payload.primeiro_acesso = true;
        }
        await db.entities.Usuario.update(editingId, payload);
        toast.success("Funcionário atualizado com sucesso.");
      } else {
        await db.entities.Usuario.create({
          ...payload,
          senha: form.senha.trim(),
          primeiro_acesso: true,
        });
        toast.success("Funcionário cadastrado. No primeiro acesso ele criará a senha pessoal.");
      }

      await queryClient.invalidateQueries({ queryKey: ["usuarios"] });
      setDialogOpen(false);
    } catch (error) {
      toast.error("Erro ao salvar funcionário: " + (error.message || error));
    } finally {
      setSaving(false);
    }
  };

  const desativar = async () => {
    if (!usuarioParaDesativar) return;
    try {
      await db.entities.Usuario.delete(usuarioParaDesativar.id);
      await queryClient.invalidateQueries({ queryKey: ["usuarios"] });
      toast.success("Funcionário desativado.");
      setUsuarioParaDesativar(null);
    } catch (error) {
      toast.error("Erro ao desativar funcionário: " + (error.message || error));
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60">
              <Users className="w-3 h-3" />
              {edition.name}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <span className="p-2 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-700 to-purple-600 text-white shadow-md shadow-indigo-600/25">
              <Users className="w-6 h-6" />
            </span>
            Gestão de Funcionários
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1 max-w-2xl">
            Cadastro central de funcionários, perfis, conselhos, setores e módulos de acesso.
            Todas as edições consultam este mesmo cadastro.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="h-10 text-xs font-bold gap-2"
          >
            <RefreshCw className={cn("w-4 h-4", isRefetching && "animate-spin")} />
            Atualizar
          </Button>
          <Button
            onClick={abrirNovo}
            className="h-10 text-xs font-bold gap-2 bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <UserPlus className="w-4 h-4" />
            Novo Funcionário
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total de Funcionários</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.total}</p>
          <p className="text-[10px] text-slate-500 mt-1">Cadastros ativos no sistema</p>
        </Card>
        <Card className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Farmacêuticos</p>
          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{stats.farmaceuticos}</p>
          <p className="text-[10px] text-slate-500 mt-1">Perfil farmacêutico</p>
        </Card>
        <Card className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Enfermagem</p>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{stats.enfermagem}</p>
          <p className="text-[10px] text-slate-500 mt-1">Enfermeiros e técnicos</p>
        </Card>
        <Card className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Com Conselho</p>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{stats.comConselho}</p>
          <p className="text-[10px] text-slate-500 mt-1">CRF, COREN ou CRM informado</p>
        </Card>
      </div>

      <Card className="p-4 rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, login, perfil, setor, turno ou conselho..."
            className="h-10 pl-9 text-xs"
          />
        </div>
      </Card>

      <Card className="rounded-2xl border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
              <TableRow>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Funcionário</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Login</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Perfil</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Conselho</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Setor / Turno</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider">Módulos</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider text-center">Status</TableHead>
                <TableHead className="text-[11px] font-bold uppercase tracking-wider text-center">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-xs text-slate-500">
                    Carregando funcionários...
                  </TableCell>
                </TableRow>
              ) : filtrados.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-12 text-center">
                    <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Nenhum funcionário encontrado</p>
                    <p className="text-xs text-slate-500 mt-1">Cadastre o primeiro funcionário no botão acima.</p>
                  </TableCell>
                </TableRow>
              ) : (
                filtrados.map((usuario) => {
                  const modulos = parseModulos(usuario.modulos);
                  return (
                    <TableRow key={usuario.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 flex items-center justify-center text-xs font-black shrink-0">
                            {String(usuario.nome || "?").slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                              {usuario.nome || "Sem nome"}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {usuario.especialidade || "—"}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-600 dark:text-slate-300">
                        {usuario.login || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700">
                          {rotuloPerfil(usuario.perfil)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {conselhoDoUsuario(usuario)}
                        </div>
                        {precisaConselho(usuario.perfil) && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 text-[9px] font-bold mt-0.5",
                              usuario.conselho_valido ? "text-emerald-600" : "text-amber-600"
                            )}
                          >
                            <ShieldCheck className="w-3 h-3" />
                            {usuario.conselho_valido ? "Validado" : "Pendente"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          <span className="truncate max-w-[150px]">{usuario.setor || "Geral"}</span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">{usuario.turno || "Turno não informado"}</p>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1 max-w-[260px]">
                          {modulos.length === 0 ? (
                            <span className="text-[10px] text-slate-400">Nenhum</span>
                          ) : (
                            modulos.slice(0, 3).map((modulo) => (
                              <span
                                key={modulo}
                                className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900"
                              >
                                {MODULOS.find((m) => m.id === modulo)?.label || modulo}
                              </span>
                            ))
                          )}
                          {modulos.length > 3 && (
                            <span className="text-[9px] font-bold text-slate-500">+{modulos.length - 3}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                          Ativo
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => abrirEdicao(usuario)}
                            className="h-7 w-7 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                            title="Editar funcionário"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setUsuarioParaDesativar(usuario)}
                            className="h-7 w-7 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            title="Desativar funcionário"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editingId ? <Pencil className="w-5 h-5 text-indigo-600" /> : <UserPlus className="w-5 h-5 text-indigo-600" />}
              {editingId ? "Editar Funcionário" : "Novo Funcionário"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {editingId
                ? "Atualize os dados, o setor, o conselho ou os módulos de acesso."
                : "O funcionário entrará com a senha provisória e será obrigado a criar a senha pessoal no primeiro acesso."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={salvar} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-semibold">Nome completo</Label>
                <Input
                  value={form.nome}
                  onChange={(e) => setForm((prev) => ({ ...prev, nome: e.target.value }))}
                  placeholder="Ex: Maria Silva"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Login de acesso</Label>
                <Input
                  value={form.login}
                  onChange={(e) => setForm((prev) => ({ ...prev, login: e.target.value }))}
                  placeholder="Ex: maria.silva"
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  {editingId ? "Nova senha provisória (opcional)" : "Senha provisória"}
                </Label>
                <Input
                  type="password"
                  value={form.senha}
                  onChange={(e) => setForm((prev) => ({ ...prev, senha: e.target.value }))}
                  placeholder={editingId ? "Deixe em branco para manter" : "Senha inicial"}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Perfil</Label>
                <Select
                  value={form.perfil}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, perfil: value }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PERFIS.map((perfil) => (
                      <SelectItem key={perfil.value} value={perfil.value}>
                        {perfil.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  {form.perfil === "medico" ? "CRM" : form.perfil === "farmaceutico" || form.perfil === "administrador" ? "CRF" : "COREN"}
                </Label>
                <Input
                  value={
                    form.perfil === "medico"
                      ? form.crm
                      : form.perfil === "farmaceutico" || form.perfil === "administrador"
                        ? form.crf
                        : form.coren
                  }
                  onChange={(e) => {
                    const value = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      ...(prev.perfil === "medico"
                        ? { crm: value }
                        : prev.perfil === "farmaceutico" || prev.perfil === "administrador"
                          ? { crf: value }
                          : { coren: value }),
                    }));
                  }}
                  placeholder="Número do conselho"
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">UF do conselho</Label>
                <Input
                  value={form.conselhoUf}
                  onChange={(e) => setForm((prev) => ({ ...prev, conselhoUf: e.target.value.toUpperCase() }))}
                  placeholder="Ex: SP"
                  maxLength={2}
                  className="h-9 text-xs font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Setor / Ala</Label>
                <Select
                  value={form.setor || "geral"}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, setor: value === "geral" ? "" : value }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Selecione o setor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="geral">Geral</SelectItem>
                    {setores.map((setor) => (
                      <SelectItem key={setor} value={setor}>
                        {setor}
                      </SelectItem>
                    ))}
                    {form.setor && !setores.includes(form.setor) && (
                      <SelectItem value={form.setor}>{form.setor}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Turno</Label>
                <Select
                  value={form.turno}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, turno: value }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TURNOS.map((turno) => (
                      <SelectItem key={turno} value={turno}>
                        {turno}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Módulos de acesso</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MODULOS.map((modulo) => {
                  const ativo = form.modulos.includes(modulo.id);
                  return (
                    <button
                      type="button"
                      key={modulo.id}
                      onClick={() => toggleModulo(modulo.id)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-2 rounded-lg border text-left text-xs font-semibold transition-colors",
                        ativo
                          ? "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200"
                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      )}
                    >
                      <span
                        className={cn(
                          "w-4 h-4 rounded border flex items-center justify-center shrink-0",
                          ativo
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "border-slate-300 dark:border-slate-600"
                        )}
                      >
                        {ativo && <Check className="w-3 h-3" />}
                      </span>
                      {modulo.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {form.modulos.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs font-semibold">Permissões por módulo</Label>
                <p className="text-[10px] text-slate-500 -mt-1">
                  Ver = somente leitura • Operar = rotina do setor • Gerenciar = inclui exclusões e configurações.
                </p>
                <div className="space-y-1.5">
                  {form.modulos.map((moduloId) => {
                    const modulo = MODULOS.find((item) => item.id === moduloId);
                    return (
                      <div
                        key={moduloId}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 px-3 py-2"
                      >
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {modulo?.label || moduloId}
                        </span>
                        <Select
                          value={form.permissoes?.[moduloId] || "operar"}
                          onValueChange={(value) =>
                            setForm((prev) => ({
                              ...prev,
                              permissoes: { ...(prev.permissoes || {}), [moduloId]: value },
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 w-[160px] text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {NIVEIS.map((nivel) => (
                              <SelectItem key={nivel.value} value={nivel.value}>
                                {nivel.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
                {saving ? "Salvando..." : editingId ? "Salvar Alterações" : "Cadastrar Funcionário"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!usuarioParaDesativar} onOpenChange={() => setUsuarioParaDesativar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-rose-700">
              <UserX className="w-5 h-5" />
              Desativar Funcionário
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-slate-600">
              Tem certeza que deseja desativar <strong>{usuarioParaDesativar?.nome}</strong>?
              Ele deixará de aparecer na lista e não conseguirá acessar o sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={desativar}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              Sim, desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
