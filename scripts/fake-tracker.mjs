#!/usr/bin/env node
/**
 * Tracker HL7 falso para teste de loopback da Etiquetadora.
 *
 * O ZORION envia uma mensagem HL7 v2.5 (MSH + segmentos ZLB) por TCP para o
 * tracker do fornecedor, que é quem conversa com a impressora. Este script
 * imita esse tracker: escuta em 127.0.0.1:21000, lê a mensagem, mostra as
 * etiquetas no terminal e responde `OK`, nada, ou um erro simulado.
 *
 * Uso:
 *   node scripts/fake-tracker.mjs
 *   node scripts/fake-tracker.mjs --porta 21000 --resposta ok
 *   node scripts/fake-tracker.mjs --uma            # encerra após 1 mensagem
 *   node scripts/fake-tracker.mjs --resposta erro  # simula falha do tracker
 *
 * Enquanto ele estiver rodando, use o módulo Etiquetadora no app com o
 * tracker configurado para 127.0.0.1:21000 e clique em "Gerar e enviar".
 */

import net from "node:net";

const HOST_PADRAO = "127.0.0.1";
const PORTA_PADRAO = 21000;
const ESPERA_MENSAGEM_MS = 80;
const RESPOSTAS = {
  ok: "OK",
  vazio: null,
  erro: "ERRO: falha simulada pelo tracker de teste",
};

function imprimirAjuda() {
  console.log(`Tracker HL7 falso — Etiquetadora ZORION

Opções:
  --host <ip>          Host de escuta (padrão: ${HOST_PADRAO})
  --porta <numero>     Porta TCP (padrão: ${PORTA_PADRAO})
  --resposta <modo>    ok | vazio | erro (padrão: ok)
  --uma                Encerra após a primeira mensagem
  --silencioso         Não imprime a mensagem recebida
  --help               Mostra esta ajuda
`);
}

function lerArgumentos(argv) {
  const opcoes = {
    host: HOST_PADRAO,
    porta: PORTA_PADRAO,
    resposta: "ok",
    uma: false,
    silencioso: false,
  };

  for (let indice = 0; indice < argv.length; indice += 1) {
    const argumento = argv[indice];

    if (argumento === "--host") {
      opcoes.host = String(argv[(indice += 1)] || HOST_PADRAO);
    } else if (argumento === "--porta" || argumento === "--port") {
      opcoes.porta = Number(argv[(indice += 1)]);
    } else if (argumento === "--resposta") {
      opcoes.resposta = String(argv[(indice += 1)] || "ok").toLowerCase();
    } else if (argumento === "--uma" || argumento === "--once") {
      opcoes.uma = true;
    } else if (argumento === "--silencioso" || argumento === "--quiet") {
      opcoes.silencioso = true;
    } else if (argumento === "--help" || argumento === "-h") {
      imprimirAjuda();
      process.exit(0);
    } else {
      console.error(`Argumento desconhecido: ${argumento}`);
      imprimirAjuda();
      process.exit(2);
    }
  }

  if (!Object.hasOwn(RESPOSTAS, opcoes.resposta)) {
    console.error(`Resposta inválida: ${opcoes.resposta}. Use ok, vazio ou erro.`);
    process.exit(2);
  }
  if (!Number.isInteger(opcoes.porta) || opcoes.porta < 1 || opcoes.porta > 65535) {
    console.error("Porta inválida. Use um número entre 1 e 65535.");
    process.exit(2);
  }

  return opcoes;
}

function campo(segmento, indice) {
  return segmento.split("|")[indice] ?? "";
}

function descreverMensagem(texto) {
  const segmentos = texto
    .split("\r")
    .map((segmento) => segmento.trim())
    .filter(Boolean);

  const msh = segmentos.find((segmento) => segmento.startsWith("MSH"));
  const etiquetas = segmentos.filter((segmento) => segmento.startsWith("ZLB"));

  const linhas = [];
  linhas.push("────────────────────────────────────────────────────────────");
  linhas.push(
    `HL7 recebido: ${segmentos.length} segmento(s), ${etiquetas.length} etiqueta(s)`
  );

  if (msh) {
    linhas.push(
      `MSH  ${campo(msh, 2) || "?"} → ${campo(msh, 4) || "?"}  ·  ` +
        `${campo(msh, 8) || "?"}  ·  ${campo(msh, 6) || "?"}  ·  id ${campo(msh, 9) || "?"}`
    );
  }

  for (const etiqueta of etiquetas) {
    const [
      ,
      sequencial,
      codigo,
      nome,
      concentracao,
      lote,
      validade,
      controlado,
      mav,
    ] = etiqueta.split("|");

    linhas.push(
      `  ${String(sequencial || "?").padStart(3, " ")}  ` +
        `${(codigo || "?").padEnd(10, " ")}  ` +
        `${nome || "?"} ${concentracao || ""}`.trimEnd()
    );
    linhas.push(
      `       lote ${lote || "—"}  ·  validade ${validade || "—"}` +
        `  ·  controlado ${controlado || "N"}  ·  MAV ${mav || "N"}`
    );
  }

  linhas.push("────────────────────────────────────────────────────────────");
  return linhas.join("\n");
}

function iniciar() {
  const opcoes = lerArgumentos(process.argv.slice(2));
  const resposta = RESPOSTAS[opcoes.resposta];

  const servidor = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let acumulado = "";
    let temporizador = null;

    const processar = () => {
      if (temporizador) {
        clearTimeout(temporizador);
        temporizador = null;
      }
      if (!acumulado.trim()) return;

      const mensagem = acumulado;
      acumulado = "";

      if (!opcoes.silencioso) {
        console.log(descreverMensagem(mensagem));
      }

      if (resposta !== null) {
        socket.write(resposta);
      }
      socket.end();

      console.log(
        `[tracker-falso] resposta: ${resposta === null ? "(vazia)" : resposta}`
      );

      if (opcoes.uma) {
        servidor.close(() => process.exit(0));
        setTimeout(() => process.exit(0), 2000).unref();
      }
    };

    socket.on("data", (dados) => {
      acumulado += dados;
      if (temporizador) clearTimeout(temporizador);
      // Espera curta para juntar todos os segmentos da mesma mensagem.
      temporizador = setTimeout(processar, ESPERA_MENSAGEM_MS);
    });

    socket.on("end", processar);
    socket.on("error", () => {});
  });

  servidor.on("error", (erro) => {
    if (erro.code === "EADDRINUSE") {
      console.error(
        `[tracker-falso] a porta ${opcoes.porta} já está em uso. ` +
          "Feche o tracker real ou use --porta <outra>."
      );
    } else {
      console.error(`[tracker-falso] erro: ${erro.message}`);
    }
    process.exit(1);
  });

  servidor.listen(opcoes.porta, opcoes.host, () => {
    console.log(
      `[tracker-falso] escutando em ${opcoes.host}:${opcoes.porta} ` +
        `(resposta: ${opcoes.resposta})`
    );
    console.log("[tracker-falso] Ctrl+C para encerrar.");
  });

  process.on("SIGINT", () => {
    console.log("\n[tracker-falso] encerrando.");
    servidor.close(() => process.exit(0));
  });
}

iniciar();
