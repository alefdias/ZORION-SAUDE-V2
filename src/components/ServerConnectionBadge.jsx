import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Server, ServerOff, Loader2, Settings2, Lock } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { autenticarUsuario, ensureBootstrapAdmin } from "@/api/db";
import {
  carregarConfiguracaoBanco,
  configuracaoAtual,
  isConfigured,
  salvarConfiguracaoBanco,
} from "@/api/dbConfig";

export function ServerConnectionBadge() {
  const [status, setStatus] = useState("checking");
  const [isTesting, setIsTesting] = useState(false);

  // Controle dos dois modais
  const [techModalOpen, setTechModalOpen] = useState(false);
  const [configModalOpen, setConfigModalOpen] = useState(false);

  // Campos do login técnico
  const [techUser, setTechUser] = useState("");
  const [techPass, setTechPass] = useState("");
  const [techError, setTechError] = useState("");

  // Campos de conexão (a senha nunca é lida de volta do cofre)
  const [ip, setIp] = useState(() => configuracaoAtual().ip || "127.0.0.1");
  const [dbName, setDbName] = useState(
    () => configuracaoAtual().dbName || "zorionv2"
  );
  const [dbUser, setDbUser] = useState(
    () => configuracaoAtual().user || "postgres"
  );
  const [password, setPassword] = useState("");

  useEffect(() => {
    let ativo = true;
    carregarConfiguracaoBanco().then(() => {
      if (!ativo) return;
      const atual = configuracaoAtual();
      if (atual.ip) setIp(atual.ip);
      if (atual.dbName) setDbName(atual.dbName);
      if (atual.user) setDbUser(atual.user);
      checkConnection();
    });
    return () => {
      ativo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkConnection = async () => {
    if (!isConfigured()) {
      setStatus("off");
      return;
    }

    const atual = configuracaoAtual();
    try {
      await invoke("test_postgres_connection", {
        ip: atual.ip,
        dbName: atual.dbName,
        user: atual.user,
        // Vazio: o Rust usa a senha guardada no cofre.
        password: "",
      });
      setStatus("on");
    } catch {
      setStatus("off");
    }
  };

  // Clique no badge → login técnico (ou setup inicial se ainda não há banco)
  const handleBadgeClick = () => {
    const atual = configuracaoAtual();
    if (!isConfigured() || !atual.temSenha) {
      setConfigModalOpen(true);
      return;
    }

    setTechUser("");
    setTechPass("");
    setTechError("");
    setTechModalOpen(true);
  };

  // Valida login técnico contra uma conta administrativa real do banco
  const handleTechLogin = async () => {
    const termo = techUser.trim();
    if (!termo || !techPass) {
      setTechError("Informe usuário e senha.");
      return;
    }

    try {
      const user = await autenticarUsuario(termo, techPass);
      const perfil = String(user?.perfil || user?.cargo || "").toLowerCase();
      const autorizado = ["administrador", "admin", "diretoria", "ti"].includes(perfil);

      if (!user || !autorizado) {
        setTechError("Acesso negado. Use uma conta administrativa.");
        return;
      }

      setTechPass("");
      setTechModalOpen(false);
      setConfigModalOpen(true);
    } catch {
      setTechError("Não foi possível validar. Verifique a conexão com o servidor.");
    }
  };

  // Testa e salva conexão
  const handleTestAndSave = async () => {
    const atual = configuracaoAtual();
    if (!ip || !dbName || (!password && !atual.temSenha)) {
      toast.error("Preencha todos os campos do servidor.");
      return;
    }
    setIsTesting(true);
    try {
      const usuarioBanco = dbUser || "postgres";
      const msg = await invoke("test_postgres_connection", {
        ip,
        dbName,
        user: usuarioBanco,
        password,
      });

      await salvarConfiguracaoBanco({
        ip,
        dbName,
        user: usuarioBanco,
        password,
      });
      setPassword("");

      // Primeira instalação: cria o admin com senha aleatória por instalação.
      const senhaProvisoria = await ensureBootstrapAdmin().catch(() => null);
      if (senhaProvisoria) {
        window.dispatchEvent(
          new CustomEvent("zorion-bootstrap-password", { detail: senhaProvisoria })
        );
      }

      toast.success(
        senhaProvisoria
          ? "Conexão salva. Administrador inicial criado — a senha provisória aparece na tela de login."
          : msg
      );
      setStatus("on");
      setConfigModalOpen(false);
    } catch (e) {
      toast.error(String(e));
      setStatus("off");
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <>
      {/* Badge clicável */}
      <button
        onClick={handleBadgeClick}
        className={`flex items-center gap-1.5 text-xs font-medium rounded-full px-3 py-1 transition-colors ${
          status === "checking"
            ? "text-slate-600 bg-slate-50 border border-slate-200"
            : status === "on"
            ? "text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100"
            : "text-red-700 bg-red-50 border border-red-200 hover:bg-red-100"
        }`}
      >
        {status === "checking" && <Loader2 className="w-3 h-3 animate-spin" />}
        {status === "on"       && <Server    className="w-3 h-3" />}
        {status === "off"      && <ServerOff className="w-3 h-3" />}
        <span>
          {status === "checking" ? "Verificando..." : status === "on" ? "Servidor ON" : "Servidor OFF"}
        </span>
      </button>

      {/* Modal 1: Login Técnico */}
      <Dialog open={techModalOpen} onOpenChange={(open) => {
        setTechModalOpen(open);
        if (!open) { setTechUser(""); setTechPass(""); setTechError(""); }
      }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-blue-600" />
              Acesso Técnico
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-500">Informe as credenciais de uma conta administrativa para acessar as configurações de servidor.</p>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Usuário</Label>
              <Input
                value={techUser}
                onChange={(e) => setTechUser(e.target.value)}
                placeholder="admin"
                onKeyDown={(e) => e.key === "Enter" && handleTechLogin()}
              />
            </div>
            <div className="space-y-2">
              <Label>Senha</Label>
              <Input
                type="password"
                value={techPass}
                onChange={(e) => setTechPass(e.target.value)}
                placeholder="Senha técnica"
                onKeyDown={(e) => e.key === "Enter" && handleTechLogin()}
              />
            </div>
            {techError && <p className="text-sm text-red-600 font-medium">{techError}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTechModalOpen(false)}>Cancelar</Button>
            {status === "off" && (
              <Button
                variant="outline"
                onClick={() => {
                  setTechModalOpen(false);
                  setTechUser("");
                  setTechPass("");
                  setTechError("");
                  setConfigModalOpen(true);
                }}
              >
                Reconfigurar conexão
              </Button>
            )}
            <Button onClick={handleTechLogin}>Entrar</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal 2: Configuração de Conexão (só abre após login técnico) */}
      <Dialog open={configModalOpen} onOpenChange={setConfigModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-blue-600" />
              Conexão com Servidor Central (PostgreSQL)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Endereço IP do Servidor</Label>
              <Input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="Ex: 127.0.0.1 ou 192.168.0.10" />
            </div>
            <div className="space-y-2">
              <Label>Nome do Banco de Dados</Label>
              <Input value={dbName} onChange={(e) => setDbName(e.target.value)} placeholder="Ex: zorionv2" />
            </div>
            <div className="space-y-2">
              <Label>Usuário do Postgres</Label>
              <Input value={dbUser} onChange={(e) => setDbUser(e.target.value)} placeholder="Ex: postgres, zorion_diretoria" />
            </div>
            <div className="space-y-2">
              <Label>Senha do Postgres</Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  configuracaoAtual().temSenha
                    ? "Deixe em branco para manter a senha guardada"
                    : "Senha do banco"
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfigModalOpen(false)}>Cancelar</Button>
            <Button onClick={handleTestAndSave} disabled={isTesting}>
              {isTesting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Testar e Salvar Conexão
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
