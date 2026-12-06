import React, { useState, useEffect, useMemo } from "react";
import { db, registrarAuditoria } from "@/api/db";
import { registrarLogTI } from "@/api/tiService";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import {
  Users,
  Search,
  KeyRound,
  UserPlus,
  ShieldCheck,
  Lock,
  Unlock,
  Copy,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

const PERFIS_TI = [
  { value: "administrador", label: "Administrador (TI)", modulos: ["ti", "estoque_farmacia", "farmacia_satelite", "pacientes_medicao", "responsavel_tecnico", "medico", "rh", "diretoria", "recepcao", "enfermagem", "terapia_ocupacional", "servico_social", "nir", "sentinela", "etiquetadora"] },
  { value: "ti", label: "Suporte TI", modulos: ["ti"] },
  { value: "rh", label: "RH", modulos: ["rh"] },
  { value: "farmaceutico", label: "Farmacêutico", modulos: ["estoque_farmacia", "farmacia_satelite", "pacientes_medicao"] },
  { value: "auxiliar_farmacia", label: "Auxiliar de Farmácia", modulos: ["estoque_farmacia", "farmacia_satelite", "pacientes_medicao"] },
  { value: "responsavel_tecnico", label: "Responsável Técnico (RT)", modulos: ["responsavel_tecnico"] },
  { value: "medico", label: "Médico", modulos: ["medico"] },
  { value: "enfermeiro", label: "Enfermeiro", modulos: ["enfermagem"] },
  { value: "tecnico_enfermagem", label: "Técnico de Enfermagem", modulos: ["enfermagem"] },
  { value: "recepcionista", label: "Recepcionista", modulos: ["recepcao"] },
  { value: "regulador", label: "Regulador (NIR)", modulos: ["nir"] },
  { value: "terapeuta_ocupacional", label: "Terapeuta Ocupacional", modulos: ["terapia_ocupacional"] },
  { value: "assistente_social", label: "Assistente Social", modulos: ["servico_social"] },
  { value: "operador_etiquetadora", label: "Operador de Etiquetadora", modulos: ["etiquetadora"] },
  { value: "diretoria", label: "Diretoria (Leitura)", modulos: ["diretoria"] },
];

function gerarSenhaForte() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint32Array(10);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function UsuariosAcessosTab() {
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("todos");

  // Modal de reset de senha
  const [resetAlvo, setResetAlvo] = useState(null);
  const [novaSenha, setNovaSenha] = useState("");
  const [savingReset, setSavingReset] = useState(false);

  // Modal de cadastro pela TI
  const [novoOpen, setNovoOpen] = useState(false);
  const [formNovo, setFormNovo] = useState({
    nome: "",
    login: "",
    matricula: "",
    perfil: "farmaceutico",
    senha: "",
  });
  const [savingNovo, setSavingNovo] = useState(false);

  const carregar = async () => {
    setLoading(true);
    try {
      const lista = await db.entities.Usuario.list();
      const ordenados = [...(lista || [])].sort((a, b) =>
        String(a.nome || "").localeCompare(String(b.nome || ""))
      );
      setUsuarios(ordenados);
    } catch {
      setUsuarios([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregar();
  }, []);

  const filtrados = useMemo(() => {
    return usuarios.filter((u) => {
      const st = String(u.status_funcionario || "Ativo");
      if (filtroStatus === "ativos" && st !== "Ativo") return false;
      if (filtroStatus === "bloqueados" && st === "Ativo") return false;
      if (busca.trim()) {
        const q = busca.toLowerCase();
        const match =
          (u.nome || "").toLowerCase().includes(q) ||
          (u.login || "").toLowerCase().includes(q) ||
          (u.perfil || "").toLowerCase().includes(q) ||
          (u.matricula || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [usuarios, busca, filtroStatus]);

  const abrirReset = (usuario) => {
    setResetAlvo(usuario);
    setNovaSenha(gerarSenhaForte());
  };

  const confirmarResetSenha = async (e) => {
    e.preventDefault();
    if (!resetAlvo || !novaSenha.trim()) return;
    setSavingReset(true);
    try {
      await db.entities.Usuario.update(resetAlvo.id, {
        senha: novaSenha.trim(),
        primeiro_acesso: true,
      });
      await registrarAuditoria("ResetSenhaTI", "Usuario", resetAlvo.id, {
        login: resetAlvo.login,
        nome: resetAlvo.nome,
        forcarPrimeiroAcesso: true,
      });
      await registrarLogTI("usuarios", `Reset de senha (${resetAlvo.login})`, "ok", {
        usuarioId: resetAlvo.id,
      });
      try {
        await navigator.clipboard.writeText(novaSenha.trim());
        toast.success(`Senha de ${resetAlvo.login} resetada e copiada para a área de transferência!`);
      } catch {
        toast.success(`Senha de ${resetAlvo.login} resetada! Troca obrigatória no próximo login.`);
      }
      setResetAlvo(null);
      await carregar();
    } catch (err) {
      toast.error("Erro ao resetar senha: " + (err?.message || err));
    } finally {
      setSavingReset(false);
    }
  };

  const alternarBloqueio = async (usuario) => {
    const ativo = String(usuario.status_funcionario || "Ativo") === "Ativo";
    const novoStatus = ativo ? "Bloqueado" : "Ativo";
    const acao = ativo ? "bloquear" : "desbloquear";
    if (!window.confirm(`Deseja ${acao} o usuário ${usuario.nome} (${usuario.login})?`)) return;
    try {
      await db.entities.Usuario.update(usuario.id, {
        status_funcionario: novoStatus,
      });
      await registrarAuditoria("StatusAcessoTI", "Usuario", usuario.id, {
        login: usuario.login,
        status_funcionario: novoStatus,
      });
      await registrarLogTI("usuarios", `${ativo ? "Bloquear" : "Desbloquear"} ${usuario.login}`, "ok", {
        novoStatus,
      });
      toast.success(`Usuário ${usuario.login} marcado como ${novoStatus}.`);
      await carregar();
    } catch (err) {
      toast.error("Erro ao alterar status: " + (err?.message || err));
    }
  };

  const forcarPrimeiroAcesso = async (usuario) => {
    try {
      await db.entities.Usuario.update(usuario.id, { primeiro_acesso: true });
      await registrarLogTI("usuarios", `Forçar troca de senha (${usuario.login})`, "ok", {});
      toast.success(`${usuario.login} precisará trocar a senha no próximo acesso.`);
      await carregar();
    } catch {
      toast.error("Erro ao atualizar usuário.");
    }
  };

  const abrirNovoUsuario = () => {
    setFormNovo({
      nome: "",
      login: "",
      matricula: "",
      perfil: "farmaceutico",
      senha: gerarSenhaForte(),
    });
    setNovoOpen(true);
  };

  const salvarNovoUsuario = async (e) => {
    e.preventDefault();
    if (!formNovo.nome.trim() || !formNovo.login.trim() || !formNovo.senha.trim()) {
      toast.error("Preencha nome, login e senha provisória.");
      return;
    }
    setSavingNovo(true);
    try {
      const perfilObj = PERFIS_TI.find((p) => p.value === formNovo.perfil) || PERFIS_TI[3];
      const permissoes = {};
      perfilObj.modulos.forEach((m) => {
        permissoes[m] = formNovo.perfil === "administrador" ? "gerenciar" : "operar";
      });

      await db.entities.Usuario.create({
        nome: formNovo.nome.trim(),
        login: formNovo.login.trim().toLowerCase(),
        matricula: formNovo.matricula.trim(),
        perfil: formNovo.perfil,
        cargo: formNovo.perfil,
        senha: formNovo.senha.trim(),
        primeiro_acesso: true,
        status_funcionario: "Ativo",
        modulos: JSON.stringify(perfilObj.modulos),
        permissoes: JSON.stringify(permissoes),
      });
      await registrarLogTI("usuarios", `Criar usuário (${formNovo.login.trim()})`, "ok", {
        perfil: formNovo.perfil,
      });
      try {
        await navigator.clipboard.writeText(formNovo.senha.trim());
        toast.success("Usuário criado e senha provisória copiada!");
      } catch {
        toast.success("Usuário criado com sucesso!");
      }
      setNovoOpen(false);
      await carregar();
    } catch (err) {
      toast.error("Erro ao cadastrar usuário: " + (err?.message || err));
    } finally {
      setSavingNovo(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
            <Input
              placeholder="Buscar por nome, login, matrícula ou perfil..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={filtroStatus} onValueChange={setFiltroStatus}>
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos ({usuarios.length})</SelectItem>
              <SelectItem value="ativos">Ativos</SelectItem>
              <SelectItem value="bloqueados">Bloqueados / Desligados</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button size="sm" onClick={abrirNovoUsuario} className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white">
          <UserPlus className="w-4 h-4" /> Cadastrar Usuário (TI)
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" /> Usuários & Controle de Acessos ({filtrados.length})
          </CardTitle>
          <CardDescription>
            Troca/reset de senha, criação de administradores e bloqueio de acesso são exclusivos da TI.
          </CardDescription>
        </CardHeader>
        <CardContent className="max-h-[60vh] overflow-y-auto">
          {loading ? (
            <p className="text-sm text-slate-500 py-4">Carregando usuários...</p>
          ) : filtrados.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">Nenhum usuário encontrado.</p>
          ) : (
            <div className="divide-y">
              {filtrados.map((u) => {
                const ativo = String(u.status_funcionario || "Ativo") === "Ativo";
                const isAdmin = ["admin", "administrador", "ti"].includes(String(u.perfil || "").toLowerCase());
                return (
                  <div key={u.id} className="py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm">{u.nome || u.login}</span>
                        <span className="text-xs font-mono text-slate-500">@{u.login}</span>
                        <Badge variant={isAdmin ? "default" : "secondary"} className="text-[10px]">
                          {isAdmin && <ShieldCheck className="w-3 h-3 mr-0.5" />}
                          {u.perfil || "sem perfil"}
                        </Badge>
                        <Badge variant={ativo ? "outline" : "destructive"} className="text-[10px]">
                          {u.status_funcionario || "Ativo"}
                        </Badge>
                        {u.primeiro_acesso && (
                          <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-700 bg-amber-50">
                            Troca pendente
                          </Badge>
                        )}
                      </div>
                      {u.matricula && (
                        <div className="text-xs text-slate-400">Matrícula: {u.matricula}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Button size="sm" variant="outline" onClick={() => abrirReset(u)} className="h-7 text-xs gap-1">
                        <KeyRound className="w-3.5 h-3.5" /> Resetar Senha
                      </Button>
                      {!u.primeiro_acesso && (
                        <Button size="sm" variant="ghost" onClick={() => forcarPrimeiroAcesso(u)} className="h-7 text-xs">
                          Forçar troca
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant={ativo ? "outline" : "default"}
                        onClick={() => alternarBloqueio(u)}
                        className={`h-7 text-xs gap-1 ${ativo ? "text-red-600 hover:text-red-700" : ""}`}
                      >
                        {ativo ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        {ativo ? "Bloquear" : "Desbloquear"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Reset de Senha */}
      <Dialog open={Boolean(resetAlvo)} onOpenChange={(o) => !o && setResetAlvo(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" /> Resetar Senha — {resetAlvo?.nome}
            </DialogTitle>
            <DialogDescription>
              Login: <strong>{resetAlvo?.login}</strong>. O usuário será obrigado a criar uma senha pessoal no próximo acesso.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={confirmarResetSenha} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Nova senha provisória</Label>
              <div className="flex gap-1.5">
                <Input
                  value={novaSenha}
                  onChange={(e) => setNovaSenha(e.target.value)}
                  className="font-mono"
                  required
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setNovaSenha(gerarSenhaForte())}
                  title="Gerar outra senha"
                >
                  <RefreshCw className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    navigator.clipboard?.writeText(novaSenha);
                    toast.success("Senha copiada!");
                  }}
                  title="Copiar"
                >
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResetAlvo(null)}>Cancelar</Button>
              <Button type="submit" disabled={savingReset} className="bg-blue-600 hover:bg-blue-700 text-white">
                {savingReset ? "Salvando..." : "Confirmar Reset"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Cadastro pela TI */}
      <Dialog open={novoOpen} onOpenChange={setNovoOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Cadastrar Usuário (TI)</DialogTitle>
            <DialogDescription>
              A TI pode cadastrar qualquer perfil, incluindo Administrador e Suporte TI.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={salvarNovoUsuario} className="space-y-3">
            <div className="space-y-1">
              <Label>Nome completo *</Label>
              <Input
                value={formNovo.nome}
                onChange={(e) => setFormNovo((p) => ({ ...p, nome: e.target.value }))}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Login *</Label>
                <Input
                  value={formNovo.login}
                  onChange={(e) => setFormNovo((p) => ({ ...p, login: e.target.value }))}
                  placeholder="ex: joao.silva"
                  className="font-mono"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Matrícula (opcional)</Label>
                <Input
                  value={formNovo.matricula}
                  onChange={(e) => setFormNovo((p) => ({ ...p, matricula: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Perfil de acesso</Label>
              <Select value={formNovo.perfil} onValueChange={(v) => setFormNovo((p) => ({ ...p, perfil: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PERFIS_TI.map((p) => (
                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Senha provisória *</Label>
              <div className="flex gap-1.5">
                <Input
                  value={formNovo.senha}
                  onChange={(e) => setFormNovo((p) => ({ ...p, senha: e.target.value }))}
                  className="font-mono"
                  required
                />
                <Button type="button" variant="outline" size="icon" onClick={() => setFormNovo((p) => ({ ...p, senha: gerarSenhaForte() }))}>
                  <RefreshCw className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNovoOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={savingNovo} className="bg-blue-600 hover:bg-blue-700 text-white">
                {savingNovo ? "Cadastrando..." : "Criar Usuário"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

