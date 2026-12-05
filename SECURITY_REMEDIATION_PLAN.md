# Plano de Correção de Segurança — ZORION Saúde

Derivado de [`SECURITY_REVIEW.md`](./SECURITY_REVIEW.md). Ordenado por **redução de risco por hora de trabalho**, não por severidade pura: os itens do Sprint 0 fecham as portas que tornam os demais exploráveis.

> **Status (2026-12-04):** a Onda 1 já foi aplicada (credenciais fixas, `DELETE` de inicialização, `--` no TTS, dependências, projeção sem senha e auditoria sanitizada). A Onda 2 também: CSP estrita, `document.write` eliminado com escape dos relatórios e capacidades Tauri reduzidas. A Onda 3A fechou C3 e mitigou C1/C4/H1/H2/H9: Argon2id, lockout, sessão em memória, senha do banco no cofre do SO, `postgres::Config` e gate de SQL no Rust. Ver [Onda 1](./SECURITY_REVIEW.md#status-de-remediação--onda-1-2026-12-02), [Onda 2](./SECURITY_REVIEW.md#status-de-remediação--onda-2-2026-12-02) e [Onda 3A](./SECURITY_REVIEW.md#status-de-remediação--onda-3a-2026-12-04). Permanecem abertos a camada tipada (C1 definitivo), TLS/papéis (C4), H3, H5 e H8.

Regra de ouro: **o renderer nunca deve poder executar SQL arbitrário nem guardar a senha do banco.** Enquanto C1 e C4 existirem, qualquer outra correção é contornável.

---

## Sprint 0 — Quick wins (4–8 h) · bloqueiam o pior cenário

Nenhuma mudança de arquitetura. Aplicar e testar em uma estação antes de distribuir.

### 0.1 Ativar CSP estrita
**Arquivo:** `src-tauri/tauri.conf.json:23-25`

```json
"security": {
  "csp": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "freezePrototype": false
}
```

> **Atualização (2026-12-05):** `freezePrototype` foi desativado (`false`). Com
> `true`, o `Object.prototype` congelado quebra o `d3-color`/`recharts` no boot
> (`prototype.constructor = constructor` lança `TypeError`), deixando a janela do
> Tauri em branco. A CSP estrita continua ativa. Ver
> [`docs/DESKTOP_LINUX_WEBKIT.md`](./docs/DESKTOP_LINUX_WEBKIT.md).

Notas de verificação:
- `index.html` só carrega `<script type="module" src="/src/main.jsx">` — não há script inline, então `script-src 'self'` não quebra o build.
- `style-src` precisa de `'unsafe-inline'`: o app usa muitos `style={{...}}` e o Tailwind injeta estilos. Isso é aceitável; o vetor crítico é script.
- `connect-src` precisa de `ipc:` e `http://ipc.localhost` no Tauri v2, senão `invoke` para de funcionar.
- `frame-ancestors 'none'` + `object-src 'none'` bloqueiam iframes externos e plugins.

**Efeito imediato:** handlers `onerror=`/`onload=` injetados em HTML deixam de executar. Reduz C2 de "comprometimento total" para "conteúdo quebrado".

### 0.2 Reduzir capacidades Tauri
**Arquivo:** `src-tauri/capabilities/default.json:8-16`

```json
"permissions": [
  "core:default",
  "dialog:allow-open",
  "dialog:allow-save"
]
```

Justificativa medida: `grep` em `src/` não encontra nenhum uso de `@tauri-apps/plugin-shell` nem de `@tauri-apps/plugin-fs`. `fs:write-all` e `shell:default` são superfície sem consumidor. Se algum fluxo de exportação usar `fs` depois, adicione apenas `fs:allow-write-text-file` com `scope` restrito a `$APPDATA/**`.

Depois: remover `.plugin(tauri_plugin_shell::init())` e `.plugin(tauri_plugin_fs::init())` de `src-tauri/src/lib.rs:61-62` e as dependências correspondentes do `Cargo.toml`.

### 0.3 Corrigir injeção de argumento no TTS
**Arquivo:** `src-tauri/src/lib.rs:17-19`

```rust
let clean = text.trim().to_string();
if clean.is_empty() { return Ok(()); }
if clean.starts_with('-') {
  return Err("texto_invalido".to_string());
}
// ...
Command::new("espeak-ng")
  .args(["-v", "pt-br", "-s", "145", "--", &clean])
```

O `--` encerra o parsing de opções; a rejeição de `-` inicial é defesa em profundidade. Aplicar o mesmo em `spd-say` (`:29-30`).

### 0.4 Remover o `DELETE` destrutivo da inicialização
**Arquivo:** `src/App.jsx:215`

Remover a linha `DELETE FROM "GavetaPaciente";` do bloco `cleanMetades`. Se a intenção era limpar estado efêmero, isso deve ser um `DELETE ... WHERE criado_em < now() - interval '1 day'` executado por migração, não a cada boot. Hoje o app apaga dados de fluxo de trabalho de todos os usuários sempre que abre.

### 0.5 Remover credenciais fixas
**Arquivo:** `src/components/ServerConnectionBadge.jsx:11-12`

Apagar `TECH_USER`/`TECH_PASS`. Substituir o portão por reautenticação real:

```js
import { validarSenhaUsuario } from "@/utils/authUtils";
// ...
const ok = await validarSenhaUsuario(senhaDigitada);
if (!ok) { toast.error("Senha inválida"); return; }
```

Isso ainda depende de C3 estar corrigido para ser confiável — mas remove a backdoor pública hoje. Enquanto C3 não estiver resolvido, documente no `README` que a configuração de servidor é restrita à instalação inicial.

Também remover `admin`/`admin123` de `database/001_initial_schema.sql:599-601` e `src/api/db.js:273-274`, e **rotacionar qualquer instalação que já usou essa senha**.

### 0.6 Atualizar dependências vulneráveis
```bash
npm audit fix
npm ls react-router react-router-dom   # confirmar >= versão corrigida
npm audit --audit-level=high
```
Estado medido: `react-router@7.18.2` (faixa afetada 6.0.0–7.18.4). `cross-spawn` crítico é dev-only/Windows — corrigir mesmo assim para não contaminar builds de release.

### 0.7 Rebuild e purgar o bundle antigo
`dist/assets/index-CaoL_kKC.js` contém `admin123` em claro. Após 0.5, rodar `npm run build` e **apagar `dist/` antigo** antes de empacotar, senão o instalador continua carregando o segredo.

---

## Sprint 1 — Fechar C2/C3/H3 (3–5 dias)

### 1.1 Helper de escape + fim do `document.write`
**Novo arquivo:** `src/utils/html.js`

```js
const MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escapa texto para interpolação em HTML (conteúdo e atributos entre aspas). */
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (c) => MAP[c]);
}

/** Escreve HTML em iframe same-origin sem passar por document.write. */
export function writeToIframe(iframe, html) {
  iframe.srcdoc = html;
}
```

Aplicar em:
- `src/components/AjusteDiasEntregaModal.jsx:1050, 1198-1204, 1279`
- `src/components/PedidosSateliteManager.jsx:2634, 2642, 2688, 2810`
- `src/components/rh/EscalasTab.jsx:404`

Padrão de substituição:
```js
// antes
const printHtml = `<h1>${titulo}</h1><p>${paciente.nome}</p>`;
iframe.contentWindow.document.write(printHtml);

// depois
const printHtml = `<h1>${escapeHtml(titulo)}</h1><p>${escapeHtml(paciente.nome)}</p>`;
writeToIframe(iframe, printHtml);
```

Regra: **toda** interpolação `${...}` dentro de template HTML passa por `escapeHtml`, exceto números gerados internamente. Se algum campo precisar de HTML rico, sanitizar com `dompurify` (adicionar dependência) em vez de escapar.

**Teste de regressão** (adicionar em `tests/`):
```js
import { escapeHtml } from "../src/utils/html.js";
it("neutraliza payload de XSS", () => {
  expect(escapeHtml('<img src=x onerror="alert(1)">'))
    .not.toContain("<img");
});
```
E um teste de integração que grava um paciente com `<img src=x onerror=...>` e verifica que o HTML de impressão não contém `<img`.

### 1.2 Parar de devolver e comparar senhas
**Arquivo:** `src/api/db.js` (método `list` de `Usuario`, ~`:1128`)

Trocar `SELECT *` por projeção explícita, sem `senha`:
```js
const cols = `"id","nome","login","perfil","cargo","matricula","matricula_empresa","coren","crf","crefito","cress","crm","primeiro_acesso","created_at"`;
```

**Arquivo:** `src/lib/WelcomeScreen.jsx:279` — remover `password: u.senha`.
**Arquivo:** `src/lib/WelcomeScreen.jsx:383-407` — a comparação `u.password === password` deixa de funcionar. Passar a autenticar via comando Rust:

```rust
// src-tauri/src/auth.rs (novo)
#[tauri::command]
pub async fn authenticate(login: String, password: String) -> Result<SessionUser, String> {
    // SELECT ... WHERE login = $1
    // verificar com argon2::verify_encoded(&row.senha_hash, password.as_bytes())
    // retornar { id, nome, perfil } + token de sessão; NUNCA a senha
}
```

**Enquanto o Argon2 não estiver pronto** (Sprint 2), um passo intermediário seguro: comparar no Rust com `SELECT senha FROM "Usuario" WHERE login = $1` e nunca enviar `senha` ao frontend. Isso já elimina a exfiltração em massa de senhas, mesmo mantendo o armazenamento em claro.

### 1.3 Remover segredos da auditoria
**Arquivo:** `src/api/db.js:1294` e `:1308`

```js
const { senha, password, ...auditSafe } = data;
await logAuditoria(entityName, 'Atualizar', id, auditSafe, ip, dbName, password);
```

Verificar também `registrarAuditoria` (`:1386`) e qualquer chamada que passe o objeto inteiro. Adicionar um teste que cria/atualiza usuário e confirma que `Auditoria.detalhes` não contém a senha.

### 1.4 Parametrizar o comando de escrita
**Arquivo:** `src-tauri/src/sync.rs`

Adicionar um comando com parâmetros vinculados, sem montar SQL no cliente:

```rust
#[tauri::command]
pub async fn execute_params(
    ip: String,
    db_name: String,
    password: String,
    user: Option<String>,
    sql: String,
    params: Vec<Value>,
) -> Result<u64, String> {
    let conn = build_conn(&ip, &db_name, &password, user.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut client = Client::connect(&conn, NoTls).map_err(|e| e.to_string())?;
        let p: Vec<&(dyn postgres::types::ToSql + Sync)> = params
            .iter()
            .map(|v| json_to_tosql(v))
            .collect();
        let n = client.execute(&sql, &p).map_err(|e| e.to_string())?;
        Ok(n)
    }).await.map_err(|e| e.to_string())?
}
```

O SQL passa a ter `$1, $2, …`; valores nunca são interpolados. **Ainda é SQL arbitrário** — este passo só elimina injeção, não C1. O allowlist vem em 2.1.

### 1.5 TLS na conexão
**Arquivo:** `src-tauri/src/sync.rs:14, 77, 136, 157`

Substituir `format!` + `NoTls` por config estruturada + `TlsConnector`:

```rust
let mut config = postgres::Config::new();
config.host(&ip).dbname(&db_name).user(&pg_user).password(&password)
      .connect_timeout(Duration::from_secs(3))
      .ssl_mode(postgres::config::SslMode::Require);
let connector = native_tls::TlsConnector::builder()
    .add_root_certificate(cert)
    .build()?;
let client = config.connect(postgres::tls::TlsConnector::new(connector))?;
```

Isso resolve H2 de duas formas: elimina a injeção de parâmetros (sem `format!`) e criptografa o tráfego.

---

## Sprint 2 — Fechar C1/C4/H1 (2–3 semanas)

### 2.1 Eliminar o proxy SQL genérico (C1)
**Arquivo:** `src-tauri/src/sync.rs:69-146`, `src-tauri/src/lib.rs:70-77`

Estratégia incremental, para não parar a operação:

1. **Allowlist de statement** no `execute_postgres`: aceitar apenas `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, e rejeitar `DROP`, `TRUNCATE`, `GRANT`, `CREATE ROLE`, `COPY`, múltiplos statements. Implementar com um parser simples sobre o primeiro token após normalização, e rejeitar `;` no meio.
2. **Allowlist de tabela**: validar `entityName` contra a lista fixa de entidades conhecidas antes de montar o SQL.
3. **Migrar por domínio**: criar comandos tipados para os fluxos mais sensíveis primeiro — `usuarios`, `prescricoes`, `medicamentos`, `auditoria` — e trocar o frontend para chamá-los.
4. **Remover** `query_postgres`/`execute_postgres` quando a migração terminar.

Alvo final: o renderer não contém nenhuma string SQL. `grep -r "SELECT \|INSERT \|UPDATE " src/` deve retornar vazio.

### 2.2 Papéis de banco por edição (C4)
**Arquivo:** `src/config/editions.js` já define `dbUser` — aplicar no Rust e ignorar `localStorage.pg_user`.

```rust
fn db_user_for_edition(edition: &str) -> &'static str {
    match edition {
        "diretoria" => "zorion_diretoria",   // read-only
        "farmacia"  => "zorion_farmacia",
        // ...
        _ => "zorion_app",
    }
}
```

`postgres` deixa de ser usado pelo app. Criar os papéis com `GRANT` mínimo por tabela, e RLS em `Paciente`, `PrescricaoPaciente`, `Usuario`.

### 2.3 Hash de senhas + sessão
- Migração: adicionar `senha_hash TEXT`, migrar em lote com Argon2id, remover `senha` após validação.
- `authenticate` retorna token opaco (32 bytes aleatórios) guardado em memória no Rust, com expiração absoluta (12 h) e por inatividade (30 min).
- Bloqueio após 5 tentativas por 15 min, por login + IP.
- `primeiro_acesso` força troca de senha antes de qualquer módulo.

### 2.4 Remover credenciais do `localStorage`
Substituir `pg_pass` por cofre do SO (`keyring` no Rust ou `tauri-plugin-stronghold`). O frontend passa a pedir ao Rust "conecte com o perfil X", sem conhecer a senha. Isso quebra C4 no nível da webview: XSS não tem o que roubar.

### 2.5 Backups (H8)
- `age` ou GPG com chave pública institucional; `chmod 600`; diretório dedicado.
- Retenção: 7 diários + 4 semanais + 12 mensais.
- Purgar cópias fora do projeto (`/home/alef/ZORIONbanco.dump`, `backup_zorion_*.sql`, `Duplicidade.sql`).
- Testar restauração trimestralmente (backup não testado não é backup).

---

## Sprint 3 — Sustentação (contínuo)

### 3.1 Gates de CI
```yaml
- run: npm audit --audit-level=high
- run: cargo audit
- run: cargo clippy -- -D warnings
- run: npx gitleaks detect --no-git -v
- run: npx semgrep --config=p/owasp-top-ten --error
```

### 3.2 Testes de segurança
Adicionar em `tests/security/`:
- XSS: payload em `nome`, `observacao`, `lotesText` → HTML de impressão não contém tag executável.
- Injeção: `id` com `' OR 1=1 --` → nenhum registro afetado.
- Auth: senha errada 6× → bloqueio; sessão expira.
- Auditoria: `detalhes` nunca contém `senha`.

### 3.3 Governança LGPD
- DPIA documentado (dados sensíveis, Art. 11).
- Registro de operações de tratamento.
- Plano de resposta a incidente com prazo de notificação à ANPD.
- Criar `database/security/` (o `README.md:395` já aponta para lá e o diretório não existe).

---

## Ordem de execução resumida

| # | Item | Fecha | Esforço |
|---|---|---|---|
| 1 | CSP estrita | C2 (mitiga) | 15 min |
| 2 | Capacidades Tauri | H4 | 30 min |
| 3 | `--` no espeak | H6 | 10 min |
| 4 | Remover `DELETE` do boot | H5 | 15 min |
| 5 | Remover `root/admin123` | C5 | 1 h |
| 6 | `npm audit fix` + rebuild | H7 | 30 min |
| 7 | `escapeHtml` + `srcdoc` | C2 | 1–2 dias |
| 8 | Parar de devolver `senha` | C3 (parcial) | 1 dia |
| 9 | Sanitizar auditoria | H3 | 2 h |
| 10 | `execute_params` + TLS | H1, H2 | 2 dias |
| 11 | Allowlist + remover proxy | C1 | 1–2 semanas |
| 12 | Argon2 + sessão + RLS | C3, C4, H9 | 2 semanas |
| 13 | Keychain + backups | C4, H8 | 1 semana |

**Critério de saída para produção com PHI real:** itens 1–12 concluídos e verificados; 13 pode entrar como plano datado com mitigação compensatória documentada.
