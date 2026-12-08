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

## Controle de impressões por funcionário

Cada operação de impressão (Pasta `.TXT`, tracker HL7, impressora térmica,
ZPL/TSPL em rede) grava uma linha na tabela `EtiquetaImpressao` com:

- funcionário (`usuario_id` / `usuario_nome`) que estava logado no app;
- medicamento, código-base e lote;
- faixa de códigos impressos (`primeiro_codigo` → `ultimo_codigo`) e quantidade;
- canal (`txt`, `hl7`, `termica`, `zpl_tcp`, `tspl_tcp`) e destino (pasta/host);
- data e hora.

Na tela da Etiquetadora, a aba **Impressões por funcionário** mostra:

- impressões e etiquetas do dia, funcionários ativos hoje e a última impressão;
- resumo por funcionário (etiquetas, operações e última atividade);
- lista detalhada das últimas impressões, com filtro por funcionário e período.

O código unitizado também guarda `impresso_por_id` / `impresso_por_nome` da
última impressão, exibidos na aba **Etiquetas recentes**.

### Criação automática no banco

Não é preciso rodar SQL: assim como as demais tabelas do sistema, a tabela
`EtiquetaImpressao` e as colunas `impresso_por_id` / `impresso_por_nome` são
criadas automaticamente pelo aplicativo no primeiro uso (após instalar a nova
versão). O `VERSAO_SCHEMA` em `src/api/db.js` é trocado a cada mudança de
schema, o que faz os terminais reaplicarem o lote uma única vez.

O arquivo `database/migrations/2026_12_08_etiquetadora_impressoes.sql` fica
apenas como referência/auditoria e para aplicação manual em suporte:

```bash
psql -h IP_DO_SERVIDOR -U postgres -d NOME_DO_BANCO \
  -f database/migrations/2026_12_08_etiquetadora_impressoes.sql
```

## Quem pode acessar a Etiquetadora

A edição **ZORION Etiquetadora** aceita os perfis que já operam a farmácia:

- Farmacêutico;
- Auxiliar de Farmácia;
- Técnico de Farmácia;
- Administrador.

Quem possui o módulo `estoque_farmacia` entra na Etiquetadora mesmo que o
cadastro antigo não liste `etiquetadora`; o RH passa a exibir o módulo nos
perfis de farmácia para novos cadastros.

## Rótulos do TXT configuráveis (aba TI)

O sistema classifica cada medicamento **sozinho** em uma das três categorias:

- **COMUM**;
- **alta_vigilancia** (medicamento de alta vigilância / MAV);
- **CONTROLADO** (Portaria 344).

A linha do `.TXT` continua sempre no mesmo formato —
`descricao;lote;codigo13;rótulo` — onde o último campo é o texto da categoria.
No painel **TI & Suporte → Etiquetadora** a equipe de TI pode apenas:

- renomear o texto gravado no TXT de cada categoria (ex.: trocar `CONTROLADO`
  por `controlado`, tudo minúsculo);
- criar rótulos extras e remover os personalizados;
- restaurar o texto padrão de uma categoria.

Não há escolha manual de tipo na Etiquetadora, nem editor de campos, ordem,
separador ou indicadores S/N. As definições ficam salvas no PostgreSQL, na
tabela `ConfigTI` (chave `etiqueta_layouts`), valendo para todas as estações.
As três categorias essenciais são sempre recriadas se forem removidas,
garantindo que a impressão nunca quebre.
