# Teste de loopback da Etiquetadora (tracker HL7 falso)

Antes de ligar no tracker real, valide o contrato TCP/HL7 com um tracker de
mentira na própria máquina. O app continua enviando pelo mesmo caminho de
produção (Rust → TCP → tracker); só o destino é simulado.

## 1. Subir o tracker falso

Em um terminal, dentro da raiz do projeto:

```bash
node scripts/fake-tracker.mjs
# ou: npm run tracker:fake
```

Padrão: escuta em `127.0.0.1:21000`, responde `OK` e imprime as etiquetas
recebidas. Opções:

| Opção | Efeito |
|-------|--------|
| `--porta 21000` | Porta TCP de escuta |
| `--host 127.0.0.1` | Host de escuta |
| `--resposta ok` | Responde `OK` |
| `--resposta vazio` | Fecha sem responder (o app trata como sucesso) |
| `--resposta erro` | Responde `ERRO: ...` (o app trata como falha) |
| `--uma` | Encerra após a primeira mensagem |
| `--silencioso` | Não imprime o conteúdo recebido |

## 2. Testar pelo app

1. Abra a edição **ZORION Etiquetadora** (`npm run tauri:dev:etiquetadora`).
2. Clique em **Tracker** e confirme `127.0.0.1:21000`.
3. Escolha um medicamento, um lote e a quantidade.
4. Clique em **Gerar e enviar**.

O terminal do tracker deve mostrar `MSH` + os segmentos `ZLB`, e o app deve
exibir a resposta (`OK`, vazia ou erro).

## 3. Testar sem abrir o app

Em outro terminal:

```bash
node scripts/enviar-hl7-exemplo.mjs
# ou: npm run tracker:exemplo
```

Ele monta a mensagem com as mesmas funções do módulo e envia para
`127.0.0.1:21000`. Use `--porta`, `--quantidade`, `--controlado` e `--mav`
para variar o cenário.

## 4. Testes automatizados do caminho Rust

```bash
cd src-tauri
cargo test printer
```

Os testes sobem um `TcpListener` efêmero no loopback e exercitam o envio real:
resposta `OK`, resposta vazia e tracker desligado.

## Contrato observado

- Transporte: TCP, uma conexão curta por envio.
- Codificação: UTF-8.
- Terminador: `\r` ao fim de cada segmento, incluindo o último.
- Mensagem: `MSH|^~\&|ZORION|FARMACIA|TRACKER|ETIQUETADORA|<AAAAMMDDHHMMSS>||ZLB^Z01|<id>|P|2.5`
  seguida de um `ZLB` por etiqueta:
  `ZLB|sequencial|codigo|nome|concentracao|lote|validade|S/N|S/N`.
- Resposta: `OK`, vazia (sucesso) ou iniciada por `ERRO`/`ERROR` (falha).

Se o tracker real exigir outro terminador, encoding ou um segmento diferente,
ajuste `src/utils/etiquetadoraUtils.js` e `scripts/fake-tracker.mjs` juntos
para manter o teste fiel ao contrato.
