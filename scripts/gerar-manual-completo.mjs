import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { POPS } from "./pops-catalog.mjs";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "docs", "pops");
const SHOTS_DIR = path.join(OUT_DIR, "screenshots");
const OUTPUT_PDF = path.join(OUT_DIR, "POP-ZORION-COMPLETO_Manual_Ilustrado.pdf");

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadLogoDataUri() {
  try {
    const svgPath = path.join(ROOT, "src", "assets", "zorion-logo-v2.svg");
    if (fs.existsSync(svgPath)) {
      return `data:image/svg+xml;base64,${fs.readFileSync(svgPath).toString("base64")}`;
    }
  } catch {
    // ignore
  }
  return "";
}

const GRUPOS_SUMARIO = [
  { titulo: "1. Farmácia & Suprimentos", keys: ["central", "satelite", "rt"] },
  { titulo: "2. Gestão Hospitalar & Pessoas", keys: ["diretoria", "rh"] },
  { titulo: "3. Assistência Clínica & Multiprofissional", keys: ["medico", "enfermagem", "servico_social", "terapia_ocupacional"] },
  { titulo: "4. Portaria, Regulação & Segurança TV", keys: ["recepcao", "nir", "sentinela"] },
];

function buildManualCompletoHtml(popsList, shotsBase64) {
  const logoUri = loadLogoDataUri();
  const agora = new Date();
  const dataHoje = agora.toLocaleDateString("pt-BR");
  const proxRevisao = new Date(
    agora.getFullYear() + 1,
    agora.getMonth(),
    agora.getDate()
  ).toLocaleDateString("pt-BR");

  // Calcula paginação exata:
  // Pág 1 = Capa Geral | Pág 2 = Sumário Geral
  // Cada POP ocupa: 1 página de abertura + N páginas de passo (1 por tela)
  let currentPage = 3;
  const pageMap = new Map();
  for (const pop of popsList) {
    const popStart = currentPage;
    const passosPages = [];
    currentPage += 1; // página de abertura do capítulo
    for (const passo of pop.passos) {
      passosPages.push({ id: passo.id, titulo: passo.titulo, page: currentPage });
      currentPage += 1;
    }
    pageMap.set(pop.editionKey, { start: popStart, passos: passosPages });
  }
  const approvalPage = currentPage;

  // Monta Sumário Clicável agrupado por área
  const sumarioHtml = GRUPOS_SUMARIO.map((grupo) => {
    const itens = grupo.keys
      .map((k) => popsList.find((p) => p.editionKey === k))
      .filter(Boolean);
    if (itens.length === 0) return "";
    return `
      <div class="sum-grupo">
        <div class="sum-grupo-titulo">${escapeHtml(grupo.titulo)}</div>
        ${itens
          .map((pop) => {
            const info = pageMap.get(pop.editionKey);
            return `
            <a class="sum-linha" href="#pop-${escapeHtml(pop.editionKey)}">
              <span class="sum-cod">${escapeHtml(pop.codigo)}</span>
              <span class="sum-nome">${escapeHtml(pop.setor)} — <em>${escapeHtml(pop.titulo)}</em></span>
              <span class="sum-dots"></span>
              <span class="sum-pag">Pág. ${String(info.start).padStart(2, "0")}</span>
            </a>`;
          })
          .join("")}
      </div>
    `;
  }).join("");

  const capitulosHtml = popsList
    .map((pop, idx) => {
      const capNum = String(idx + 1).padStart(2, "0");
      const passosHtml = pop.passos
        .map((passo) => {
          const imgData = shotsBase64[passo.id];
          return `
          <div class="passo-pagina" id="passo-${escapeHtml(passo.id)}">
            <div class="mini-header">
              <span><strong>${escapeHtml(pop.codigo)}</strong> · Capítulo ${capNum} — ${escapeHtml(pop.setor)}</span>
              <span>Manual Completo ZORION Saúde v2</span>
            </div>

            <div class="passo-titulo-bar">
              <h3>${escapeHtml(passo.titulo)}</h3>
            </div>

            ${
              passo.oQueVe
                ? `<div class="oque-ve-box"><strong>O que você vê nesta tela:</strong> ${escapeHtml(passo.oQueVe)}</div>`
                : ""
            }

            ${
              imgData
                ? `
              <figure class="screenshot-box">
                <img src="${imgData}" alt="${escapeHtml(passo.legenda)}" />
                <figcaption>Figura — ${escapeHtml(passo.legenda)} (captura real LGPD do ZORION Saúde v2)</figcaption>
              </figure>
            `
                : ""
            }

            <div class="instrucoes-box">
              <h4>Como executar passo a passo</h4>
              <ol class="passo-lista">
                ${passo.instrucoes.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}
              </ol>
            </div>

            ${
              passo.dica
                ? `<div class="dica-box"><strong>Dica prática / Atenção:</strong> ${escapeHtml(passo.dica)}</div>`
                : ""
            }
          </div>`;
        })
        .join("\n");

      return `
      <section class="capitulo" id="pop-${escapeHtml(pop.editionKey)}">
        <div class="cap-badge-row">
          <span class="cap-num">CAPÍTULO ${capNum}</span>
          <span class="cap-cod">${escapeHtml(pop.codigo)}</span>
        </div>

        <table class="cabecalho-oficial">
          <tr>
            <td colspan="3">
              <div class="cab-gov">GOVERNO DO ESTADO DE SÃO PAULO · SECRETARIA DE ESTADO DA SAÚDE</div>
              <div class="cab-hosp">CAIS CLEMENTE FERREIRA DE LINS — CNES 2081725</div>
              <div class="cab-end">Estrada Lins-Guaiçara, S/N – KM 04 · CEP 16400-970 · Lins/SP · Tel: (14) 3533-1600</div>
            </td>
            <td class="cab-meta">
              <div><strong>CÓDIGO:</strong> ${escapeHtml(pop.codigo)}</div>
              <div><strong>VERSÃO:</strong> v${escapeHtml(pop.versao)}</div>
              <div><strong>EMISSÃO:</strong> ${dataHoje}</div>
            </td>
          </tr>
          <tr>
            <td colspan="4" class="cab-titulo">
              ${escapeHtml(pop.titulo)}
            </td>
          </tr>
          <tr>
            <td colspan="2" class="cab-sub"><strong>Setor / Aplicação:</strong> ${escapeHtml(pop.setor)}</td>
            <td colspan="2" class="cab-sub"><strong>Edição:</strong> ZORION Saúde v2 (${escapeHtml(pop.editionKey.toUpperCase())})</td>
          </tr>
        </table>

        <div class="bloco-info">
          <h4>1. Objetivo</h4>
          <p>${escapeHtml(pop.objetivo)}</p>
        </div>

        <div class="bloco-info">
          <h4>2. Responsáveis pela Execução</h4>
          <p>${escapeHtml(pop.responsaveis)}</p>
        </div>

        <div class="bloco-alerta">
          <h4>3. Regras Críticas de Segurança, Qualidade &amp; LGPD</h4>
          <ul>
            ${pop.regrasSeguranca.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}
          </ul>
        </div>

        <div class="bloco-info">
          <h4>4. Telas Ilustradas neste Capítulo (${pop.passos.length} passo(s))</h4>
          <ol class="indice-passos">
            ${pop.passos
              .map(
                (p) =>
                  `<li><a href="#passo-${escapeHtml(p.id)}" class="link-interno"><strong>${escapeHtml(p.titulo)}</strong></a> — ${escapeHtml(p.legenda)}</li>`
              )
              .join("")}
          </ol>
        </div>

        ${passosHtml}
      </section>
    `;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Manual Completo Ilustrado — ZORION Saúde v2</title>
  <style>
    @page { size: A4; margin: 13mm 12mm 15mm 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Inter", "Segoe UI", Arial, sans-serif;
      color: #0f172a;
      font-size: 10pt;
      line-height: 1.46;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    a { text-decoration: none; color: inherit; }

    /* Capa Geral */
    .capa-master {
      height: 256mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 2.5px solid #1e3a8a;
      border-radius: 14px;
      padding: 13mm 12mm;
      background: linear-gradient(180deg, #eff6ff 0%, #ffffff 30%, #ffffff 80%, #f8fafc 100%);
      page-break-after: always;
    }
    .capa-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 10px;
    }
    .capa-gov { font-size: 8pt; font-weight: 800; color: #1e40af; letter-spacing: 0.05em; }
    .capa-hosp { font-size: 14pt; font-weight: 900; color: #0f172a; margin-top: 2px; }
    .capa-end { font-size: 7.8pt; color: #64748b; margin-top: 2px; }
    .capa-logo {
      width: 58px;
      height: 58px;
      border-radius: 14px;
      background: #ffffff;
      border: 1px solid #bfdbfe;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 8px;
      flex-shrink: 0;
    }
    .capa-logo img { width: 100%; height: 100%; object-fit: contain; }
    .capa-centro { margin: 16mm 0 auto 0; }
    .capa-pill {
      display: inline-block;
      background: #1e3a8a;
      color: #ffffff;
      font-size: 10pt;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding: 6px 16px;
      border-radius: 999px;
      margin-bottom: 14px;
    }
    .capa-centro h1 {
      font-size: 26pt;
      font-weight: 900;
      color: #0f172a;
      line-height: 1.18;
      margin: 0 0 12px 0;
    }
    .capa-desc {
      font-size: 11pt;
      color: #334155;
      max-width: 92%;
      margin: 0 0 18px 0;
    }
    .capa-destaques {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-top: 10px;
    }
    .capa-kpi {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      text-align: center;
    }
    .capa-kpi strong { display: block; font-size: 16pt; font-weight: 900; color: #1e3a8a; }
    .capa-kpi span { font-size: 8pt; color: #475569; font-weight: 600; }
    .capa-meta-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
    }
    .capa-meta-table td {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      padding: 7px 10px;
      text-align: center;
      width: 25%;
    }
    .capa-meta-table span { display: block; font-size: 7pt; font-weight: 700; color: #64748b; }
    .capa-meta-table strong { display: block; font-size: 9.5pt; color: #0f172a; margin-top: 2px; }
    .capa-lgpd { text-align: center; font-size: 7.8pt; color: #64748b; }

    /* Sumário Geral Clicável */
    .sumario-pagina {
      page-break-after: always;
    }
    .sum-header {
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 8px;
      margin-bottom: 14px;
    }
    .sum-header h2 {
      margin: 0;
      font-size: 16pt;
      font-weight: 900;
      color: #1e3a8a;
    }
    .sum-header p {
      margin: 3px 0 0 0;
      font-size: 8.8pt;
      color: #64748b;
    }
    .sum-grupo { margin-bottom: 12px; }
    .sum-grupo-titulo {
      background: #eff6ff;
      border-left: 4px solid #1e3a8a;
      color: #1e3a8a;
      font-weight: 800;
      font-size: 9.5pt;
      padding: 5px 10px;
      border-radius: 4px;
      margin-bottom: 6px;
    }
    .sum-linha {
      display: flex;
      align-items: baseline;
      gap: 6px;
      padding: 4px 6px;
      border-radius: 4px;
      font-size: 9pt;
    }
    .sum-cod {
      font-family: monospace;
      font-weight: 800;
      color: #1d4ed8;
      white-space: nowrap;
      font-size: 8.5pt;
    }
    .sum-nome { color: #0f172a; font-weight: 600; }
    .sum-nome em { font-style: normal; color: #475569; font-weight: 400; font-size: 8.4pt; }
    .sum-dots {
      flex: 1;
      border-bottom: 1px dotted #94a3b8;
      margin: 0 4px;
      min-width: 16px;
    }
    .sum-pag {
      font-weight: 800;
      color: #0f172a;
      white-space: nowrap;
      font-size: 8.8pt;
    }

    /* Capítulos */
    .capitulo { page-break-before: always; }
    .cap-badge-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .cap-num {
      font-size: 8.5pt;
      font-weight: 900;
      color: #1e40af;
      letter-spacing: 0.08em;
    }
    .cap-cod {
      background: #1e3a8a;
      color: #ffffff;
      font-size: 8.5pt;
      font-weight: 800;
      padding: 2px 10px;
      border-radius: 999px;
    }
    table.cabecalho-oficial {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      font-size: 8.8pt;
    }
    table.cabecalho-oficial td {
      border: 1px solid #334155;
      padding: 6px 8px;
      vertical-align: middle;
    }
    .cab-gov { font-size: 7.4pt; font-weight: 700; color: #475569; }
    .cab-hosp { font-size: 11pt; font-weight: 900; color: #0f172a; }
    .cab-end { font-size: 7.4pt; color: #64748b; }
    .cab-meta { width: 26%; background: #f8fafc; font-size: 8.4pt; line-height: 1.5; }
    .cab-titulo {
      background: #1e3a8a;
      color: #ffffff;
      font-weight: 800;
      font-size: 10.2pt;
      text-align: center;
      padding: 7px 10px !important;
    }
    .cab-sub { background: #f8fafc; font-size: 8.5pt; }

    .bloco-info { margin-bottom: 11px; }
    .bloco-info h4, .bloco-alerta h4, .instrucoes-box h4 {
      margin: 0 0 5px 0;
      font-size: 9.8pt;
      font-weight: 800;
      color: #1e3a8a;
      text-transform: uppercase;
    }
    .bloco-info p { margin: 0; font-size: 9.8pt; color: #1e293b; }
    .bloco-alerta {
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-left: 4px solid #d97706;
      border-radius: 6px;
      padding: 9px 12px;
      margin-bottom: 12px;
    }
    .bloco-alerta h4 { color: #92400e; }
    .bloco-alerta ul { margin: 4px 0 0 0; padding-left: 18px; font-size: 9.2pt; color: #78350f; }
    .indice-passos { margin: 4px 0 0 0; padding-left: 18px; font-size: 9.2pt; color: #334155; }
    .indice-passos li { margin-bottom: 4px; }
    .link-interno { color: #1d4ed8; }

    /* Passos (1 tela real por página) */
    .passo-pagina { page-break-before: always; }
    .mini-header {
      display: flex;
      justify-content: space-between;
      font-size: 8pt;
      color: #64748b;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 4px;
      margin-bottom: 8px;
    }
    .passo-titulo-bar {
      background: #eff6ff;
      border-left: 4px solid #1d4ed8;
      border-radius: 4px;
      padding: 7px 12px;
      margin-bottom: 8px;
    }
    .passo-titulo-bar h3 { margin: 0; font-size: 11.5pt; font-weight: 800; color: #0f172a; }
    .oque-ve-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 7px 10px;
      margin-bottom: 8px;
      font-size: 9.2pt;
      color: #334155;
    }
    .screenshot-box {
      margin: 0 0 10px 0;
      text-align: center;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 6px;
    }
    .screenshot-box img {
      width: 100%;
      max-height: 118mm;
      object-fit: contain;
      border-radius: 4px;
      border: 1px solid #e2e8f0;
      display: block;
      margin: 0 auto;
    }
    .screenshot-box figcaption {
      margin-top: 4px;
      font-size: 7.8pt;
      color: #64748b;
      font-style: italic;
    }
    .instrucoes-box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 8px;
      background: #ffffff;
    }
    .passo-lista { margin: 4px 0 0 0; padding-left: 18px; font-size: 9.4pt; color: #1e293b; }
    .passo-lista li { margin-bottom: 4px; }
    .dica-box {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      border-left: 4px solid #059669;
      border-radius: 6px;
      padding: 7px 10px;
      font-size: 9pt;
      color: #065f46;
    }

    /* Folha Final de Aprovação */
    .aprovacao-pagina { page-break-before: always; }
    table.assinaturas {
      width: 100%;
      border-collapse: collapse;
      margin-top: 14px;
      font-size: 9pt;
    }
    table.assinaturas th, table.assinaturas td {
      border: 1px solid #475569;
      padding: 10px 10px;
      text-align: center;
      width: 50%;
    }
    table.assinaturas th { background: #f1f5f9; font-weight: 800; color: #1e293b; }
    .linha-ass { height: 34px; border-bottom: 1px solid #94a3b8; margin: 14px 16px 6px 16px; }
  </style>
</head>
<body>
  <!-- Página 1: Capa Geral -->
  <div class="capa-master">
    <div class="capa-top">
      <div>
        <div class="capa-gov">GOVERNO DO ESTADO DE SÃO PAULO · SECRETARIA DE ESTADO DA SAÚDE</div>
        <div class="capa-hosp">CAIS CLEMENTE FERREIRA DE LINS</div>
        <div class="capa-end">CNES 2081725 · Estrada Lins-Guaiçara, S/N – KM 04 · CEP 16400-970 · Lins/SP · Tel: (14) 3533-1600</div>
      </div>
      ${logoUri ? `<div class="capa-logo"><img src="${logoUri}" alt="ZORION Saúde v2" /></div>` : ""}
    </div>

    <div class="capa-centro">
      <div class="capa-pill">MANUAL INSTITUCIONAL COMPLETO · POP-ZORION-001 A 012</div>
      <h1>Manual Ilustrado de Procedimentos Operacionais Padrão — ZORION Saúde v2</h1>
      <p class="capa-desc">
        Coletânea oficial unificada com todos os 12 módulos hospitalares do ZORION Saúde v2, contendo instruções passo a passo, regras de segurança do paciente e capturas reais do sistema em conformidade com a LGPD.
      </p>
      <div class="capa-destaques">
        <div class="capa-kpi"><strong>${popsList.length}</strong><span>Módulos / Capítulos</span></div>
        <div class="capa-kpi"><strong>${popsList.reduce((acc, p) => acc + p.passos.length, 0)}</strong><span>Telas Reais Ilustradas</span></div>
        <div class="capa-kpi"><strong>100%</strong><span>Conformidade LGPD</span></div>
      </div>
    </div>

    <div>
      <table class="capa-meta-table">
        <tr>
          <td><span>CÓDIGO GERAL</span><strong>POP-ZORION-COMPLETO</strong></td>
          <td><span>VERSÃO</span><strong>v3.5</strong></td>
          <td><span>EMISSÃO</span><strong>${dataHoje}</strong></td>
          <td><span>PRÓXIMA REVISÃO</span><strong>${proxRevisao}</strong></td>
        </tr>
      </table>
      <div class="capa-lgpd">
        Uso interno institucional · Todos os nomes de pacientes, visitantes e documentos nas imagens estão embaçados em conformidade com a Lei nº 13.709/2018 (LGPD).
      </div>
    </div>
  </div>

  <!-- Página 2: Sumário Geral Clicável -->
  <div class="sumario-pagina">
    <div class="sum-header">
      <h2>Sumário Geral</h2>
      <p>Clique em qualquer capítulo no PDF digital para ir diretamente à página correspondente.</p>
    </div>
    ${sumarioHtml}
    <div class="sum-grupo" style="margin-top:14px;">
      <div class="sum-grupo-titulo">5. Encerramento &amp; Aprovação Institucional</div>
      <a class="sum-linha" href="#aprovacao-geral">
        <span class="sum-cod">TERMO</span>
        <span class="sum-nome">Folha de Controle de Revisões e Assinaturas da Diretoria / RT</span>
        <span class="sum-dots"></span>
        <span class="sum-pag">Pág. ${String(approvalPage).padStart(2, "0")}</span>
      </a>
    </div>
  </div>

  <!-- Capítulos 01 a 12 -->
  ${capitulosHtml}

  <!-- Última Página: Folha Única de Aprovação Geral -->
  <div class="aprovacao-pagina" id="aprovacao-geral">
    <table class="cabecalho-oficial">
      <tr>
        <td colspan="4" class="cab-titulo">
          CONTROLE DE REVISÕES E APROVAÇÃO INSTITUCIONAL — MANUAL COMPLETO ZORION SAÚDE V2
        </td>
      </tr>
      <tr>
        <td colspan="2" class="cab-sub"><strong>Unidade:</strong> CAIS Clemente Ferreira de Lins (CNES 2081725)</td>
        <td colspan="2" class="cab-sub"><strong>Código:</strong> POP-ZORION-COMPLETO · v3.5 (${dataHoje})</td>
      </tr>
    </table>

    <p style="font-size:9.8pt;color:#334155;margin:12px 0;">
      Declaramos que os procedimentos operacionais padrão descritos neste manual (<strong>POP-ZORION-001</strong> a <strong>POP-ZORION-012</strong>) foram revisados e aprovados para uso oficial nas rotinas assistenciais, farmacêuticas e administrativas do CAIS Clemente Ferreira de Lins.
    </p>

    <table class="assinaturas">
      <thead>
        <tr>
          <th>Elaboração / Tecnologia da Informação</th>
          <th>Responsável Técnico (Farmácia)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><div class="linha-ass"></div><span>Data: ${dataHoje}</span></td>
          <td><div class="linha-ass"></div><span>Data: ____/____/______</span></td>
        </tr>
      </tbody>
    </table>

    <table class="assinaturas">
      <thead>
        <tr>
          <th>Coordenação Assistencial / Enfermagem</th>
          <th>Diretoria Técnica / Geral</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><div class="linha-ass"></div><span>Data: ____/____/______</span></td>
          <td><div class="linha-ass"></div><span>Data: ____/____/______</span></td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>`;
}

async function main() {
  const shotsBase64 = {};
  for (const pop of POPS) {
    for (const passo of pop.passos) {
      const shotPath = path.join(SHOTS_DIR, `${passo.id}.png`);
      if (fs.existsSync(shotPath)) {
        shotsBase64[passo.id] = `data:image/png;base64,${fs.readFileSync(shotPath).toString("base64")}`;
      } else {
        console.warn(`⚠️  Captura ausente: ${shotPath} (rode 'npm run gerar:pop' para capturar)`);
      }
    }
  }

  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });

  try {
    const page = await browser.newPage();
    const html = buildManualCompletoHtml(POPS, shotsBase64);
    await page.setContent(html, { waitUntil: "load" });
    await page.pdf({
      path: OUTPUT_PDF,
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<div></div>",
      footerTemplate: `
        <div style="width:100%;font-size:8px;color:#64748b;padding:0 12mm;display:flex;justify-content:space-between;font-family:Arial,sans-serif;">
          <span>Manual Completo ZORION Saúde v2 · CAIS Clemente Ferreira de Lins (CNES 2081725)</span>
          <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
        </div>`,
    });
    console.log(`📘 Manual Completo com Sumário gerado com sucesso: ${OUTPUT_PDF}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("❌ Erro ao gerar Manual Completo:", err);
  process.exit(1);
});

