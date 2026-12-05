# Revisão de Segurança — ZORION Saúde v3.5.0

**Alvo:** `zorion v2` (Tauri 2.10 + React 18 + PostgreSQL direto)
**Data:** 2026-12-02
**Escopo:** revisão estática + remediação da Onda 1 (2026-12-02)
**Modelo de ameaça:** aplicativo desktop que trata PHI (hospital psiquiátrico: pacientes, prescrições, substâncias controladas) sob a LGPD. Assume webview maliciosa/comprometida, linha de banco maliciosa ou atacante local com acesso ao sistema de arquivos.

## Resumo

| Severidade | Qtd | Bloqueia release? |
|---|---|---|
| Crítica | 5 | Sim |
| Alta | 9 | Sim para produção/PHI |
| Recomendações | 14 | — |

**Nível de risco: CRÍTICO.** O aplicativo expõe um **proxy de execução de SQL via IPC do Tauri**, protegido apenas por uma **CSP desativada** e **autenticação no cliente com senhas em texto puro**. Qualquer XSS armazenado — ou qualquer código rodando na webview — obtém leitura e escrita totais no banco do hospital como superusuário `postgres`.

As falhas são parcialmente reconhecidas em `README.md:395-405` e `README-EDICOES.md:230`, mas reconhecimento não reduz exposição: continuam sendo bloqueadores para um sistema que trata PHI.

---

## Status de remediação — Onda 1 (2026-12-02)

Esta seção registra o que já foi corrigido no código após a revisão. O restante do documento permanece como referência dos riscos ainda abertos.

### Corrigido nesta onda

| Item | O que foi feito | Arquivos |
|---|---|---|
| **C5** — credenciais fixas | Removidos `root`/`admin123` do acesso técnico. O diálogo de servidor agora exige uma conta administrativa real (`administrador`, `admin`, `diretoria` ou `ti`) validada no banco. O seed de fábrica `admin/admin123` e `diretoria/diretoria123` foi removido do código e do schema SQL; a primeira instalação cria `admin` com **senha aleatória por instalação**, exibida uma única vez na tela de login até a troca no primeiro acesso. | `src/components/ServerConnectionBadge.jsx`, `src/api/db.js`, `src/lib/WelcomeScreen.jsx`, `database/001_initial_schema.sql` |
| **H5 (parte)** — `DELETE` na inicialização | Removido o `DELETE FROM "GavetaPaciente"` executado a cada abertura do app. | `src/App.jsx` |
| **H6** — injeção de argumento no TTS | `espeak-ng` e `spd-say` agora recebem `--` antes do texto, impedindo que texto iniciado por `-` seja interpretado como opção. | `src-tauri/src/lib.rs` |
| **H7** — dependências vulneráveis | `npm audit fix` aplicado: `react-router`/`react-router-dom` em **7.18.7**. `npm audit` → **0 vulnerabilidades**. | `package-lock.json` |
| **C3 (parte)** — senha saindo do banco | `Usuario.list()` e `Usuario.get()` usam projeção explícita sem a coluna `senha`. Login e reautenticação de ação sensível agora consultam o banco (`autenticarUsuario`) em vez de comparar texto puro no cliente. `zorion_users` não guarda mais senhas. | `src/api/db.js`, `src/lib/WelcomeScreen.jsx`, `src/utils/authUtils.js` |
| **H3 (parte)** — segredos na auditoria | `logAuditoria`/`registrarAuditoria` removem `senha`, `password`, `novaSenha` e `confirmarSenha` antes de gravar. | `src/api/db.js` |

### Ainda aberto (Ondas 2 e 3)

| Item | Status | Observação |
|---|---|---|
| C1 — proxy SQL aberto | **MITIGADO (Onda 3A)** | Gate de SQL no Rust bloqueia DDL destrutivo, escalada de papel, `COPY`, leitura de arquivos e de hashes de senha. O proxy genérico continua existindo para CRUD. Ver seção da Onda 3. |
| C2 — XSS + CSP | **CORRIGIDO (Onda 2)** | CSP estrita, `document.write` eliminado e relatórios escapados. Ver seção da Onda 2. |
| C3 — hash/sessão/lockout | **CORRIGIDO (Onda 3A)** | Argon2id no Rust, migração transparente de senhas legadas, bloqueio de 5 tentativas por 15 min e token de sessão de 8 h em memória. |
| C4 — superusuário/TLS/localStorage | **PARCIAL (Onda 3A)** | Senha do Postgres saiu do `localStorage` para o cofre do SO; conexão montada com `postgres::Config`. Ainda usa `postgres` + `NoTls`. |
| H1 — interpolação SQL | **PARCIAL (Onda 3A)** | Login, bootstrap e auditoria usam parâmetros (`$1..$n`). `id`/identificadores do proxy genérico continuam concatenados. |
| H2 — `NoTls` + connection string | **PARCIAL (Onda 3A)** | `format!` substituído por `postgres::Config` (injeção de connection string fechada). TLS ainda pendente. |
| H3 — ator da auditoria | **PARCIAL** | Senhas removidas, mas o ator ainda vem de `localStorage.pharma_user`. |
| H4 — capacidades Tauri | **CORRIGIDO (Onda 2)** | Restam `core:default` e `dialog:allow-open`; plugins `fs`/`shell` removidos. |
| H5 — schema automático/Sentinela | **PARCIAL** | `DELETE` removido; auto-schema e auto-login da Sentinela continuam. |
| H8 — backups em texto puro | **PENDENTE** | Ação operacional (criptografia, retenção, cópias avulsas). |
| H9 — rate limiting/sessão | **MITIGADO (Onda 3A)** | Lockout de login em memória (5 falhas/15 min) e sessão de 8 h. Sem rate limit por IP/rede. |

### Mudanças de comportamento intencionais

- **Login passa a exigir o banco.** O fallback de login offline com senhas em cache foi removido; sem conexão, a autenticação falha com mensagem clara em vez de aceitar credenciais locais.
- **Primeiro acesso.** Em instalação nova, o `admin` é criado com senha aleatória e um aviso persistente na tela de login. A senha provisória é apagada do `localStorage` após a troca.
- **Configuração de servidor.** Em instalação já configurada, o diálogo exige conta administrativa real. Em instalação nova (sem `pg_ip`/`pg_pass`), abre direto o setup para permitir a primeira conexão. Esse bootstrap continua sendo um risco residual até a Onda 3 (keychain + papéis de banco + TLS).
- **Chaves de armazenamento renomeadas.** Todas as chaves locais que usavam o prefixo legado `axion_` passaram a usar `zorion_` (`zorion_users`, `zorion_active_user`, `zorion_carrinho_*`, `zorion_logs`, etc.). Não há leitura das chaves antigas: na primeira execução após a atualização, o cache local de usuários e a configuração local dos carrinhos voltam ao padrão (os usuários são re-sincronizados do PostgreSQL no login; a lista de carrinhos volta a `DEFAULT_CARTS`). Nenhum dado do banco é afetado.

### Ação operacional obrigatória em instalações existentes

Instalações que já rodaram o seed antigo podem manter `admin/admin123` e `diretoria/diretoria123`. **Rotacione essas senhas manualmente** (RH ou `UPDATE "Usuario" SET "senha" = ... WHERE "login" IN ('admin','diretoria')`) e verifique se `primeiro_acesso` está `true`.

### Descoberta adicional (não coberta pela revisão original)

- `database/security/` e `database/migrations/` **não existem** no repositório atual, embora `README.md:210-228,391` e `README-EDICOES.md:128,226` apontem para arquivos dentro deles. Os papéis `zorion_ss` e `zorion_nir` existem apenas na documentação e em `src/config/editions.js`; **nunca foram aplicados**. Na prática, o app continua conectando como `postgres` — o que agrava C4. É preciso criar os scripts ou corrigir a documentação.

### Verificação executada

| Checagem | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npm run test:medico` | 13/13 PASS |
| `npm run test:rh` | 11/11 PASS |
| `npm run test:enfermagem` | 6/6 PASS |
| `npm run build:nir` | PASS |
| `npm run build:central` | PASS |
| `cargo check` (src-tauri) | PASS |
| `npm audit` | 0 vulnerabilidades |

Testes automatizados de autenticação/XSS **não** foram adicionados nesta onda; a recomendação 12 continua pendente.

---

## Status de remediação — Onda 2 (2026-12-02)

Foco: fechar a porta de entrada do XSS (C2) e reduzir a superfície do IPC (H4).

### Corrigido nesta onda

| Item | O que foi feito | Arquivos |
|---|---|---|
| **C2 (parte) — CSP** | `"csp": null` substituído por política estrita: `script-src 'self'` (sem `unsafe-inline`/`unsafe-eval`), `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `frame-ancestors 'none'`, `connect-src` restrito ao IPC do Tauri. `freezePrototype` foi habilitado e depois **desativado em 2026-12-05** porque congelava `Object.prototype` e quebrava o `d3-color`/`recharts` no boot, deixando a janela do Tauri em branco (ver `docs/DESKTOP_LINUX_WEBKIT.md`). Em desenvolvimento existe `devCsp` separado, que libera `'unsafe-inline'` apenas para o preamble do React Fast Refresh. | `src-tauri/tauri.conf.json` |
| **C2 (parte) — `document.write`** | Os três pontos de impressão (`AjusteDiasEntregaModal`, `PedidosSateliteManager`, `EscalasTab`) passaram a usar `printHtmlDocument()` (iframe com `srcdoc`) em vez de `document.write`. Não há mais `document.write` no `src/`. | `src/lib/printDocument.js` (novo), `src/components/AjusteDiasEntregaModal.jsx`, `src/components/PedidosSateliteManager.jsx`, `src/components/rh/EscalasTab.jsx` |
| **C2 (parte) — XSS armazenado nos relatórios** | Todos os valores dinâmicos dos relatórios impressos (paciente, prontuário, leito, ala, medicamento, dosagem, via, posologia, horários, lote, validade, observação, status, prioridade) passam por `escapeHtml()` antes da interpolação. | mesmos arquivos acima |
| **H4 — capacidades Tauri** | `fs:write-all`, `fs:default`, `shell:default`, `dialog:default` e `dialog:allow-save` removidos. Restaram apenas `core:default` (IPC/eventos) e `dialog:allow-open` (seleção de pasta/arquivo de backup). Os plugins `fs` e `shell` foram removidos do Rust e das dependências JS. | `src-tauri/capabilities/default.json`, `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml`, `package.json` |

### Verificação executada

| Checagem | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npm run test:medico` / `test:rh` / `test:enfermagem` | 13/13, 11/11, 6/6 |
| `npm run build:nir` / `build:central` | PASS |
| `cargo check` (src-tauri) | PASS |
| `npm audit` | 0 vulnerabilidades |
| Build servido com a CSP de produção | 0 violações de CSP e 0 erros de console no carregamento |
| iframe `srcdoc` sob a CSP (Chromium) | documento carrega; `<script>` inline é bloqueado (`XSS-BLOCKED`) |

### Ainda aberto

| Item | Status | Observação |
|---|---|---|
| C1 — proxy SQL aberto | **PENDENTE** | CSP e capacidades reduzidas limitam o alcance do XSS, mas o renderer ainda executa SQL arbitrário. Onda 3. |
| C2 — sinks restantes | **PARCIAL** | Não há `dangerouslySetInnerHTML` nem `document.write`. Restam usos de `innerHTML` de terceiros (bibliotecas) e o conteúdo de `public/*.html`. |
| H1/H2 — interpolação SQL e `NoTls` | **PENDENTE** | Onda 3. |
| H4 — `fs`/`shell` | **CORRIGIDO** | Plugins removidos; resta confirmar em runtime que nenhum fluxo dependia deles. |

### Notas de operação

- O iframe de impressão herda a CSP da aplicação; por isso os modelos de impressão não podem conter `<script>`. A impressão é disparada por `window.print()` a partir do próprio app.
- `public/layout_relatorio_estoque_central_satelite.html` contém um `<script>` inline e não é referenciado pelo código. Se for usado dentro do app, precisará ser migrado para módulo externo.
- A CSP de produção não libera `unsafe-eval`; se alguma biblioteca passar a usar `eval`/`new Function`, o build continua funcionando mas o recurso falha em runtime — o teste de carregamento acima cobre o bundle atual.

---

## Status de remediação — Onda 3A (2026-12-04)

Foco: tirar a senha do banco da webview, trocar o login em texto puro por Argon2id e reduzir o raio de dano do proxy SQL (C1) sem reescrever toda a camada de dados.

### Corrigido nesta onda

| Item | O que foi feito | Arquivos |
|---|---|---|
| **C3 — hash de senha** | Login, criação de usuário e troca de senha passam por **Argon2id** gerado no processo Rust. Senhas legadas em texto puro são aceitas uma única vez e regravadas como hash na mesma autenticação. | `src-tauri/src/auth.rs` (novo), `src/api/db.js`, `src/lib/WelcomeScreen.jsx` |
| **C3/H9 — lockout e sessão** | Após **5 falhas** o login do mesmo identificador fica bloqueado por **15 minutos**. O login bem-sucedido emite um token de sessão de **8 horas**, mantido apenas em memória no Rust e em `sessionStorage` no renderer; o logout invalida o token. | `src-tauri/src/auth.rs`, `src/api/dbConfig.js`, `src/Layout.jsx` |
| **C4 — senha fora do `localStorage`** | A senha do PostgreSQL é entregue ao Rust e guardada no **cofre do sistema** (Windows Credential Manager / macOS Keychain / keyutils no Linux). O arquivo `server.json` guarda só `ip`/banco/usuário, com permissão `0600`. Na primeira abertura após a atualização, o `pg_pass` legado é migrado e removido do `localStorage`. | `src-tauri/src/config.rs` (novo), `src/api/dbConfig.js` (novo), `src/components/ServerConnectionBadge.jsx` |
| **H2 — connection string** | A conexão passou a ser montada com `postgres::Config` em vez de `format!`, eliminando injeção de opções (`hostaddr`, `sslmode`) por senha/usuário. | `src-tauri/src/db.rs` (novo), `src-tauri/src/sync.rs` |
| **C1 — gate de SQL** | Toda instrução de `query_postgres`/`execute_postgres` passa por uma allowlist: `SELECT/INSERT/UPDATE/DELETE/WITH`, transações, `NOTIFY`, `SHOW`, `EXPLAIN` e o DDL usado pelo próprio app (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `ADD COLUMN`, `DROP NOT NULL`). Ficam bloqueados `DROP`, `TRUNCATE`, `GRANT/REVOKE`, `COPY`, `SET ROLE`, `pg_read_file`, `pg_shadow`, `pg_authid`, `CREATE FUNCTION/ROLE/EXTENSION`, `ALTER SYSTEM` etc. Consultas `SELECT` que citam a coluna `senha` também são recusadas. | `src-tauri/src/policy.rs` (novo) |
| **H1 — parâmetros** | Autenticação, bootstrap do admin e auditoria usam comandos parametrizados (`query_postgres_params`/`execute_postgres_params` com `$1..$n`). | `src-tauri/src/sync.rs`, `src/api/db.js` |
| **Credenciais fora do IPC** | `query_postgres`, `execute_postgres` e `start_db_listener` não recebem mais IP/senha do renderer: o Rust resolve a conexão a partir da configuração guardada. | `src-tauri/src/sync.rs`, `src/api/*.js` |

### Ainda aberto

| Item | Status | Observação |
|---|---|---|
| C1 — camada tipada | **PENDENTE** | O gate reduz o dano, mas o renderer ainda executa CRUD arbitrário via SQL. A solução definitiva é substituir o proxy por comandos tipados. |
| C4 — TLS e papéis | **PENDENTE** | Conexão continua em `NoTls` e, na prática, como `postgres`; `database/security/` e `database/migrations/` seguem inexistentes. |
| H1 — identificadores | **PARCIAL** | `id` e nomes de coluna do proxy genérico continuam concatenados (valores de texto já são escapados). |
| Token de sessão | **PARCIAL** | O token é emitido, validado e revogado, mas ainda não é exigido por todos os comandos de banco. |
| Keyring no Linux | **LIMITAÇÃO** | `linux-native` usa o keyring do kernel (keyutils), que não persiste após reboot. O cofre real é Windows/macOS; no Linux a senha pode precisar ser redigitada por sessão. |
| Assinatura dos instaladores | **PENDENTE** | Authenticode depende de certificado PFX/thumbprint. |

### Mudanças de comportamento intencionais

- **Senha do banco no cofre.** O campo de senha em Configurações de Servidor abre vazio; deixá-lo em branco mantém a senha já guardada (permite trocar IP/banco sem redigitar). Se o cofre não estiver disponível, a senha vale só até fechar o app.
- **Login mais lento por design.** Argon2id é propositalmente custoso; o primeiro login após a atualização também regrava o hash legado.
- **Bloqueio temporário.** Cinco erros seguidos para o mesmo login retornam uma mensagem de espera em vez de “usuário ou senha incorretos”.

### Verificação executada

| Checagem | Resultado |
|---|---|
| `cargo test` (política de SQL) | 5/5 PASS |
| `cargo check` (src-tauri) | PASS |
| `npm run lint` | PASS |
| `npm run test:medico` / `test:rh` / `test:enfermagem` | 13/13, 11/11, 6/6 |
| `npm run build:nir` / `build:central` | PASS |
| `npm audit` | 0 vulnerabilidades |

> O cofre do sistema e a conexão real com o PostgreSQL **não** foram exercitados neste ambiente Linux (sem sessão gráfica/keychain). A validação de ponta a ponta deve ser feita no Windows/macOS de produção.

---

## Críticas (corrigir imediatamente)

### C1. Execução arbitrária de SQL exposta via IPC do Tauri
**Categoria:** Injeção / Controle de Acesso Quebrado (OWASP A01, A03)
**Local:** `src-tauri/src/sync.rs:69-146`, registrado em `src-tauri/src/lib.rs:70-77`

`query_postgres` e `execute_postgres` recebem `query: String` cru e executam com `client.query(&query, &[])` / `client.batch_execute(&query)` — **sem allowlist, sem parametrização, sem autorização por comando**.

```rust
// sync.rs:80-81
let mut client = Client::connect(&conn_str, NoTls)...;
let rows = client.query(&query, &[])...;   // SQL arbitrário, sem parâmetros
```

**Impacto:** qualquer JavaScript na webview (incluindo script injetado, ver C2) pode `DROP TABLE`, exfiltrar todos os prontuários, reescrever prescrições ou criar usuários no banco. É o item de maior risco porque transforma qualquer outra fraqueza da webview em comprometimento total do banco.

**Correção:** eliminar o proxy genérico. Expor comandos estreitos e tipados (`list_patients`, `create_prescription`, …) com argumentos estruturados e parâmetros vinculados (`sqlx`/`tokio-postgres` `query(&stmt, &[&arg])`). Se uma saída genérica for realmente necessária, colocá-la atrás de papel administrativo no servidor e de allowlist rígida de tipos de statement — nunca entregue ao renderer.

---

### C2. XSS armazenado no DOM → IPC do Tauri → comprometimento total
**Categoria:** XSS (OWASP A03)
**Locais:**
- `src/components/AjusteDiasEntregaModal.jsx:1050` (título), `:1198-1204` (nome do paciente/prontuário/leito/ala), `:1279` (`document.write(printHtml)`)
- `src/components/PedidosSateliteManager.jsx:2634` (`it.nome`), `:2642` (`it.lotesText`), `:2688` (`observacao`), `:2810` (`document.write(fullHtml)`)
- `src/components/rh/EscalasTab.jsx:404` (`janela.document.write`)
- `src-tauri/tauri.conf.json:23-25` → `"csp": null`

Campos de paciente e medicamento vindos do banco são concatenados em strings HTML e escritos em um **iframe de mesma origem**. Com CSP desativada, um paciente chamado `<img src=x onerror="...">` (ou um nome de medicamento, ou uma observação de pedido) executa com acesso a `window.__TAURI__`, ao `localStorage` (senha do banco — ver C4) e a todos os comandos IPC (C1).

**Impacto:** XSS armazenado é ataque persistente e entre usuários: um único registro malicioso/errado compromete cada estação que abrir o diálogo de impressão, permitindo exfiltração de PHI e destruição do banco.

**Correção:**
1. Aplicar CSP estrita já (ver Recomendações) para bloquear handlers inline e script remoto.
2. Parar de montar HTML por concatenação. Escapar toda interpolação (`textContent` para nós de texto, helper `escapeHtml` para atributos) ou renderizar via React no iframe com `srcdoc` + sanitização (DOMPurify).
3. Trocar `document.write` por `iframe.srcdoc = htmlSanitizado`.

---

### C3. Senhas em texto puro + autenticação apenas no cliente
**Categoria:** Autenticação Quebrada (OWASP A02, A07)
**Locais:**
- `src/api/db.js:241` (`"senha" TEXT`), `:273-274` (fábrica `admin` / `admin123`)
- `src/api/db.js:1128` (`SELECT * FROM "Usuario"` devolve todas as senhas para todo cliente)
- `src/lib/WelcomeScreen.jsx:206` `mapDbUsers`, `:279` (`password: u.senha`), `:383-407` (login compara `u.password === password`)
- `src/utils/authUtils.js:6-16` (`getActiveUser` lê `localStorage`/`sessionStorage`), `:23-56` (`validarSenhaUsuario` compara texto puro e confia no usuário armazenado)
- `database/001_initial_schema.sql:599-601`

Senhas são armazenadas e comparadas em claro. O login roda inteiramente no navegador; `Usuario.list()` entrega o conjunto completo de senhas a qualquer cliente. A reautenticação de "ação sensível" (`validarSenhaUsuario`) confia em `localStorage.pharma_user` — basta definir essa chave (ou qualquer XSS, C2) para burlar. Não há sessão no servidor, bloqueio por tentativas nem expiração.

**Impacto:** tomada de conta completa, incluindo admin. Qualquer usuário lê a senha de todos os outros na resposta do banco. Violação do Art. 46 da LGPD.

**Correção:** Argon2id no servidor; nunca devolver `senha` em `list()` (projeção explícita de colunas); mover autenticação para camada confiável (papel Postgres + RLS, ou serviço de auth); emitir tokens de sessão de curta duração; impor bloqueio/backoff e troca forçada no primeiro acesso.

---

### C4. Conexão como superusuário + credenciais em texto puro no `localStorage`
**Categoria:** Exposição de Dados Sensíveis / Controle de Acesso Quebrado (OWASP A02, A05)
**Locais:**
- `src/api/db.js:10-22` (`pg_user` padrão `postgres`; `pg_pass` vem do `localStorage`)
- `src-tauri/src/sync.rs:14, 77, 136, 157` (connection string montada com `format!`), `:80, 139, 161` (`NoTls`)
- `src/components/ServerConnectionBadge.jsx:87` (`localStorage.setItem("pg_pass", password)`)
- `src/config/editions.js:21-226` (`dbUser` por edição é definido mas nunca aplicado)

Todo cliente conecta como **`postgres`** sobre TCP **sem criptografia**. Os usuários de menor privilégio por edição (`zorion_diretoria` somente leitura etc.) são cosméticos — `localStorage.pg_user` sobrescreve. Combinado com C1/C2, um atacante obtém a senha de superusuário do `localStorage` e conecta direto.

**Impacto:** controle total do banco; sem RLS/separacão de papéis; credenciais e PHI trafegam em claro (MITM); qualquer estação guarda as chaves do hospital inteiro.

**Correção:** usar papéis de banco por edição impostos no Rust (ignorar o usuário do `localStorage`); habilitar TLS com verificação de certificado (`TlsConnector`, `sslmode=verify-full`); mover segredos para o keychain do SO (`keyring`/Tauri Stronghold); nunca guardar a senha no `localStorage`; adicionar políticas RLS e revogar o uso de `postgres` pelo aplicativo.

---

### C5. Credenciais fixas embarcadas no código e no bundle
**Categoria:** Segredos / Configuração Insegura (OWASP A05, A07)
**Locais:**
- `src/components/ServerConnectionBadge.jsx:11-12` → `TECH_USER = "root"`, `TECH_PASS = "admin123"`
- `database/001_initial_schema.sql:599-601` e `src/api/db.js:273-274` → fábrica `admin` / `admin123`
- Confirmado presente no bundle compilado: `dist/assets/index-CaoL_kKC.js`

O portão "técnico" que protege a configuração de servidor é uma backdoor fixa em código de cliente. A senha de admin de fábrica é de conhecimento público e não é forçada a mudar (tratamento de `primeiro_acesso` é inconsistente).

**Impacto:** qualquer pessoa abre o diálogo de configuração do banco e aponta o app para um servidor controlado pelo atacante, ou entra como admin numa instalação nova.

**Correção:** remover as duas credenciais; exigir admin realmente autenticado para configurar servidor; forçar troca de senha no primeiro login; rotacionar qualquer instalação que usou `admin123`; adicionar varredura de segredos no pré-commit (gitleaks) e checagem no build.

---

## Alta prioridade

### H1. SQL montado por interpolação em toda a camada de dados
**Categoria:** Injeção de SQL (OWASP A03)
**Locais:** `src/api/db.js:1235-1271` (create), `:1272-1310` (update — `id` interpolado cru), `:1312-1360` (delete — `id` cru em `UPDATE/DELETE`), `:1386-1405` (`registrarAuditoria`), `src/api/chatService.js:13` (`esc` só duplica aspas), `:404-417`, além de `prontuarioService.js`/`syncManager.js`.

`sqlLit`/`esc` apenas duplicam aspas simples; identificadores vêm das chaves do objeto (`"${k}"`), e vários `id`/`entityName` são concatenados sem escape. Mesmo após corrigir C1, isso é explorável sempre que qualquer campo vier de entrada do usuário ou de sincronização.

**Correção:** parâmetros vinculados para todos os valores; allowlist de identificadores contra um mapa fixo de tabela/coluna; nunca interpolar `id`.

### H2. `NoTls` em todo lugar + injeção na connection string
**Categoria:** Falha Criptográfica / Injeção (OWASP A02)
`sync.rs:14, 77, 136, 157` montam `host=… user=… password=…` com `format!` a partir de valores fornecidos pelo chamador. Uma senha/host com espaços ou `=` injeta parâmetros de conexão; o tráfego não é criptografado. **Correção:** configuração estruturada + TLS + validação/escape de entradas.

### H3. Autorização e trilha de auditoria confiadas ao cliente
**Categoria:** Controle de Acesso Quebrado / Repúdio (OWASP A01, A09)
`authUtils.js:23-56` confia no `localStorage`; `db.js:26, 1388` gravam o ator da auditoria a partir de `localStorage.pharma_user`; `db.js:1294` passa o objeto `data` inteiro (incluindo `senha`) para `logAuditoria` → **senhas gravadas em `Auditoria.detalhes`**. **Correção:** derivar o ator de sessão autenticada no servidor; remover segredos antes de auditar; tornar `Auditoria` append-only no servidor.

### H4. Capacidades Tauri excessivas
**Categoria:** Configuração Insegura (OWASP A05)
`src-tauri/capabilities/default.json:8-16` concede `fs:write-all`, `shell:default`, `dialog:allow-save` à janela principal sem CSP. Uma webview comprometida (C2) pode escrever arquivos arbitrários e invocar shell. **Correção:** remover `fs:write-all`/`shell:default`; escopar `fs` ao diretório de dados do app; conceder apenas `dialog:allow-open`.

### H5. Comportamento destrutivo na inicialização + auto-login sem autenticação
**Categoria:** Disponibilidade / Controle de Acesso Quebrado
- `src/App.jsx:215` executa `DELETE FROM "GavetaPaciente"` a **cada** abertura do app (dentro de um catch silencioso).
- `src-tauri/src/sync.rs:26-47` executa o schema completo (`batch_execute`) automaticamente ao conectar.
- `src/lib/AppInitializer.jsx:345-368` faz login automático de uma sessão `sentinela-tv` sem autenticação.
**Impacto:** perda silenciosa de PHI/fluxo de trabalho; telas Sentinela expõem dados sem login. **Correção:** remover o `DELETE` de inicialização; colocar migrações de schema atrás de etapa explícita e versionada; exigir auth para o Sentinela.

### H6. Injeção de argumentos em `speak_pt_br`
**Categoria:** Injeção (OWASP A03)
`src-tauri/src/lib.rs:17-19` passa `text` controlado pela webview diretamente como argumento do `espeak-ng`. Texto começando com `-` é interpretado como opção (ex.: gravar em arquivo). **Correção:** passar `--` antes do texto e rejeitar `-` inicial.

### H7. Dependências vulneráveis
**Categoria:** Componentes Vulneráveis (OWASP A06)

| Pacote | Severidade | Escopo | Advisory |
|---|---|---|---|
| `cross-spawn` 7.0.0–7.0.6 | **Crítica** | dev (Windows) | Injeção de comando ao executar arquivos .bat (GHSA-ghv9-86vm-4v8m) |
| `react-router` 6.0.0–7.18.4 | Alta | prod | XSS via `escapeHtml` em meta-refresh, bypass de origem CSRF, open redirect, ReDoS, poluição de protótipo, DoS em SSR |
| `react-router-dom` | Moderada | prod | depende de `react-router` vulnerável |

Estado medido nesta revisão: `react-router` instalado em **7.18.2** (faixa afetada). `npm audit --omit=dev` → 1 alta + 1 moderada; auditoria completa → 1 crítica + 1 alta + 1 moderada. **Correção:** `npm audit fix`, subir `react-router`/`react-router-dom` acima da faixa corrigida, fixar versões, adicionar `npm audit --audit-level=high` e `cargo audit` ao CI.

### H8. Backups de PHI em texto puro no disco
**Categoria:** Exposição de Dados Sensíveis (OWASP A02)
`backups/*.dump`, `Duplicidade_*.sql` são PHI em claro. Os arquivos são `-rw-r--r--`, mas o diretório pai é `drwx------` (700), então outros usuários locais não conseguem atravessar — a exposição se limita à conta proprietária/root, não é "legível por todos" como afirmação genérica. Ainda assim: sem criptografia, sem política de retenção, e existem cópias fora do projeto (`/home/alef/ZORIONbanco.dump`, `backup_zorion_*.sql`, `Duplicidade.sql`). **Correção:** criptografar com `age`/GPG, `chmod 600`, restringir a uma conta de backup, definir retenção e eliminar cópias avulsas.

### H9. Sem rate limiting / bloqueio / expiração de sessão
**Categoria:** Autenticação (OWASP A07)
O login (`WelcomeScreen.jsx:383-407`) não tem throttling, bloqueio ou timeout de sessão; `localStorage.pharma_user` persiste indefinidamente. **Correção:** contagem de tentativas no servidor com backoff exponencial, bloqueio de conta e expiração de sessão por inatividade e absoluta.

---

## Recomendações

**Arquitetura**
1. Remover o proxy SQL (C1). Todo acesso ao banco atrás de comandos Rust tipados ou de um serviço local; o renderer nunca deve portar SQL nem credenciais de banco.
2. Trocar `localStorage` de credenciais pelo keychain do SO (Tauri Stronghold / `keyring`) e usar papéis de banco por edição impostos no Rust (C4).
3. Habilitar TLS com verificação de certificado; parar de montar connection strings com `format!` (H2).

**Segurança de aplicação**
4. Definir CSP estrita em `tauri.conf.json` (substituindo `"csp": null`):
   `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'`.
5. Eliminar concatenação de HTML com `document.write`; escapar todas as interpolações ou sanitizar com DOMPurify (C2). Adicionar testes de regressão de XSS com payloads em campos de paciente/medicamento/observação.
6. Hash de senha com Argon2id, projeção explícita de colunas (nunca `SELECT *` em `Usuario`), remover `admin123`/`root`, forçar troca no primeiro login, adicionar bloqueio e expiração de sessão (C3, C5, H9).
7. Remover segredos dos payloads de auditoria; derivar o ator da auditoria no servidor; tornar `Auditoria` append-only (H3).
8. Capacidades Tauri de menor privilégio: remover `fs:write-all` e `shell:default`; escopar `fs` aos dados do app (H4).
9. Remover o `DELETE` de inicialização e colocar mudanças de schema atrás de migrações versionadas (H5). Passar `--` antes do texto do espeak (H6).

**Cadeia de suprimentos e operação**
10. `npm audit fix`; subir `react-router`; adicionar gates de CI: `npm audit --audit-level=high`, `cargo audit`, `cargo clippy`, Semgrep, gitleaks.
11. Criptografar backups, `chmod 600`, política de retenção, eliminar dumps avulsos (H8).
12. Adicionar SAST/DAST e uma pequena suíte de testes de segurança (payloads de injeção + XSS) em `tests/`.

**Governança (LGPD / PHI)**
13. Executar um DPIA; documentar minimização de dados, log de acesso, criptografia em repouso/trânsito e plano de resposta a incidentes. Dados psiquiátricos e de substâncias controladas são sensíveis (LGPD Art. 11).
14. `README.md:395-405` aponta para `database/security/README.md`, mas `database/security/` **não existe** — criar o diretório ou corrigir o link. Atualizar `README-EDICOES.md:230` item 5 de "pendente" para item rastreado e bloqueante.

---

## Checklist de segurança

- [x] Sem segredos fixos — **CORRIGIDO no código** (`root/admin123` removido; seed trocado por senha aleatória). Instalações antigas ainda precisam de rotação manual.
- [ ] Todas as entradas validadas — **FALHA** (identificadores SQL, connection string)
- [ ] Prevenção de SQL injection — **FALHA** (proxy SQL cru + interpolação)
- [x] Prevenção de XSS — **CORRIGIDO** (`document.write` eliminado, relatórios escapados, CSP estrita)
- [ ] Proteção CSRF — **N/A** (desktop, não origem de navegador) — mas CSP/`frame-ancestors` continuam necessários
- [ ] Autenticação obrigatória — **PARCIAL** (login e reautenticação agora consultam o banco; ainda há senha em texto puro e auto-login Sentinela)
- [ ] Autorização verificada — **FALHA** (papéis por edição não usados, superusuário padrão)
- [ ] Rate limiting ativo — **FALHA** (sem throttling/bloqueio de login)
- [ ] HTTPS/TLS obrigatório — **FALHA** (`NoTls`)
- [x] Cabeçalhos de segurança — **CORRIGIDO** (CSP estrita; `freezePrototype` desativado em 2026-12-05 por incompatibilidade com `d3-color`/`recharts`)
- [x] Dependências atualizadas — **CORRIGIDO** (`react-router` 7.18.7)
- [x] Sem pacotes vulneráveis — **CORRIGIDO** (`npm audit` → 0)
- [ ] Logs sanitizados — **PARCIAL** (senhas removidas da auditoria; ator ainda vem do cliente)
- [ ] Mensagens de erro seguras — **PARCIAL** (erros SQL e queries expostos nas exceções)

---

**Veredito: NÃO PUBLICAR para produção / PHI real.** C1–C5 são bloqueadores: a combinação de proxy SQL aberto, ausência de CSP, XSS armazenado e credenciais em texto puro no cliente significa que um único campo malicioso no banco compromete o banco inteiro do hospital.

Ordem de redução de risco mais rápida: (1) CSP estrita, (2) remover o proxy SQL / parametrizar, (3) hash de senhas e parar de devolvê-las, (4) TLS + keychain + papéis de banco de menor privilégio.

> Plano de execução com patches: ver [`SECURITY_REMEDIATION_PLAN.md`](./SECURITY_REMEDIATION_PLAN.md).
