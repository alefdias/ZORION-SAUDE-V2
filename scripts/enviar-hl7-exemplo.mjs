#!/usr/bin/env node
/**
 * Envia uma mensagem HL7 de exemplo para o tracker (real ou falso).
 *
 * Usa exatamente as mesmas funções de montagem do módulo Etiquetadora, então
 * serve como smoke test do contrato antes de ligar no equipamento real.
 *
 * Uso:
 *   node scripts/enviar-hl7-exemplo.mjs
 *   node scripts/enviar-hl7-exemplo.mjs --porta 21000 --quantidade 3
 *   node scripts/enviar-hl7-exemplo.mjs --controlado --mav
 *
 * Fluxo recomendado:
 *   terminal 1: node scripts/fake-tracker.mjs
 *   terminal 2: node scripts/enviar-hl7-exemplo.mjs
 */

import net from "node:net";

import { montarMensagemHL7 } from "../src/utils/etiquetadoraUtils.js";

const HOST_PADRAO = "127.0.0.1";
const PORTA_PADRAO = 21000;
const TIMEOUT_MS = 5000;

function lerArgumentos(argv) {
  const opcoes = {
    host: HOST_PADRAO,
    porta: PORTA_PADRAO,
    quantidade: 2,
    medicamento: "DIPIRONA",
    concentracao: "500MG",
    lote: "L001",
    validade: "12/2026",
    codigoBase: "123",
    controlado: false,
    mav: false,
  };

  for (let indice = 0; indice < argv.length; indice += 1) {
    const argumento = argv[indice];

    if (argumento === "--host") {
      opcoes.host = String(argv[(indice += 1)] || HOST_PADRAO);
    } else if (argumento === "--porta" || argumento === "--port") {
      opcoes.porta = Number(argv[(indice += 1)]);
    } else if (argumento === "--quantidade") {
      opcoes.quantidade = Number(argv[(indice += 1)]);
    } else if (argumento === "--medicamento") {
      opcoes.medicamento = String(argv[(indice += 1)] || opcoes.medicamento);
    } else if (argumento === "--concentracao") {
      opcoes.concentracao = String(argv[(indice += 1)] || opcoes.concentracao);
    } else if (argumento === "--lote") {
      opcoes.lote = String(argv[(indice += 1)] || opcoes.lote);
    } else if (argumento === "--validade") {
      opcoes.validade = String(argv[(indice += 1)] || opcoes.validade);
    } else if (argumento === "--codigo-base") {
      opcoes.codigoBase = String(argv[(indice += 1)] || opcoes.codigoBase);
    } else if (argumento === "--controlado") {
      opcoes.controlado = true;
    } else if (argumento === "--mav") {
      opcoes.mav = true;
    } else if (argumento === "--help" || argumento === "-h") {
      console.log(
        "Uso: node scripts/enviar-hl7-exemplo.mjs [--host ip] [--porta n] " +
          "[--quantidade n] [--medicamento nome] [--concentracao x] " +
          "[--lote x] [--validade MM/AAAA] [--codigo-base n] [--controlado] [--mav]"
      );
      process.exit(0);
    } else {
      console.error(`Argumento desconhecido: ${argumento}`);
      process.exit(2);
    }
  }

  if (!Number.isInteger(opcoes.porta) || opcoes.porta < 1 || opcoes.porta > 65535) {
    console.error("Porta inválida. Use um número entre 1 e 65535.");
    process.exit(2);
  }
  if (
    !Number.isInteger(opcoes.quantidade) ||
    opcoes.quantidade < 1 ||
    opcoes.quantidade > 10000
  ) {
    console.error("Quantidade inválida. Use um número entre 1 e 10000.");
    process.exit(2);
  }

  return opcoes;
}

function montarExemplo(opcoes) {
  const base = String(opcoes.codigoBase).replace(/\D/g, "").padStart(3, "0");
  const itens = Array.from({ length: opcoes.quantidade }, (_, indice) => ({
    sequencial: indice + 1,
    codigo: `${base}+${String(indice + 1).padStart(3, "0")}`,
  }));

  return montarMensagemHL7({
    itens,
    medicamento: {
      nome: opcoes.medicamento,
      concentracao: opcoes.concentracao,
      portaria_344: opcoes.controlado,
      is_mav: opcoes.mav,
    },
    lote: {
      numero_lote: opcoes.lote,
      data_validade: opcoes.validade,
    },
    mensagemId: `ETQ-LOOPBACK-${Date.now()}`,
  });
}

function enviar(opcoes, mensagem) {
  console.log("Mensagem HL7 (\\r exibido como quebra de linha):\n");
  console.log(mensagem.replace(/\r/g, "\n").trim());
  console.log(
    `\n${Buffer.byteLength(mensagem, "utf8")} byte(s) → ${opcoes.host}:${opcoes.porta}\n`
  );

  const socket = net.createConnection({ host: opcoes.host, port: opcoes.porta });
  socket.setEncoding("utf8");

  let resposta = "";
  let concluido = false;

  const finalizar = (codigo, texto) => {
    if (concluido) return;
    concluido = true;
    clearTimeout(temporizador);
    socket.destroy();
    console.log(texto);
    process.exit(codigo);
  };

  const temporizador = setTimeout(() => {
    // O app trata silêncio como sucesso; aqui só avisamos.
    finalizar(0, "Sem resposta do tracker em 5 s (o app trataria como sucesso).");
  }, TIMEOUT_MS);

  socket.on("connect", () => {
    socket.write(mensagem);
  });

  socket.on("data", (dados) => {
    resposta += dados;
  });

  socket.on("end", () => {
    const texto = resposta.trim();
    finalizar(0, `Resposta do tracker: ${texto || "(vazia — tratada como sucesso)"}`);
  });

  socket.on("error", (erro) => {
    finalizar(1, `Falha de conexão com ${opcoes.host}:${opcoes.porta}: ${erro.message}`);
  });
}

const opcoes = lerArgumentos(process.argv.slice(2));
enviar(opcoes, montarExemplo(opcoes));
