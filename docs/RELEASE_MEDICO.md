# Release — Módulo Médico ZORION v2

**Versão:** 3.3.0
**Edição:** `medico`
**Executável:** `ZORION Medico`

---

## 1. O que entra nesta release

- Edição Médico com executável próprio.
- Prescrição, alteração, suspensão e reativação pelo médico.
- Prontuário com evolução, exames, alergias, documentos e dispensação.
- Farmácia Satélite somente leitura para prescrições.
- Ciclos de 8, 15 e personalizado.
- Complemento de ciclo.
- Registro de ciclos e eventos.
- Permissões PostgreSQL por edição.
- Central de notificações e alertas de cobertura.

## 2. Pré-release

```bash
npm ci
npm run test:medico
npm run lint
npm run build:medico
npm run build:central
npm run build:satelite
```

Aplicar em homologação:

```bash
psql -h IP -U postgres -d BANCO \
  -f database/security/00_criar_usuarios_edicoes.sql
psql -h IP -U postgres -d BANCO \
  -f database/migrations/2026_11_28_modulo_medico.sql
psql -h IP -U postgres -d BANCO \
  -f database/security/verificar_permissoes_medico.sql
```

## 3. Build local do executável

```bash
npm run tauri:build:medico
```

Artefatos esperados em `src-tauri/target/release/bundle/`:

- instalador NSIS `.exe`;
- `.msi`;
- binário portátil `zorion-medico.exe`.

## 4. CI/CD

O workflow `.github/workflows/build-edicoes.yml` compila as oito edições:

- Central
- Satélite
- RT
- Diretoria
- RH
- **Médico**
- **Recepção**
- **Enfermagem**

Cada edição gera instalador, portátil e MSI, com checksums.

## 5. Checklist de publicação

- [ ] Versão sincronizada em `package.json`, `tauri.conf.json` e `Cargo.toml`.
- [ ] Migração aplicada em produção.
- [ ] Usuário `zorion_medico` criado com senha forte.
- [ ] Permissões verificadas.
- [ ] Testes unitários aprovados.
- [ ] Homologação manual concluída.
- [ ] Build das oito edições aprovado.
- [ ] Release publicada no GitHub.
- [ ] Aviso aos usuários sobre o novo executável e o fluxo de ciclos.

## 6. Rollback

1. Suspender a distribuição do executável Médico.
2. Manter as tabelas `PrescricaoCiclo` e `PrescricaoEvento` (não há perda de dados).
3. Reverter o app para a versão anterior, se necessário.
4. Não remover a role `zorion_medico` sem antes exportar os dados clínicos.

## 7. Observações

- A migração é idempotente.
- O módulo Médico compartilha o mesmo banco das demais edições.
- O médico nunca escreve em estoque, lote, entrada, saída ou usuários.
- A Farmácia Satélite não cria, altera nem suspende prescrição.
