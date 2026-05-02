# Migracao Sem Perda de Dados

Objetivo: mover de `db.json` para banco relacional sem perda para clientes existentes.

## Passo 1: Congelar e proteger dados
1. Pare alteracoes de estrutura durante a janela de migracao.
2. Gere backup:
   - `powershell -ExecutionPolicy Bypass -File scripts/backup-db.ps1`
3. Valide integridade:
   - `powershell -ExecutionPolicy Bypass -File scripts/verify-db.ps1`
4. Guarde backup fora da maquina (nuvem/drive seguro).

## Passo 2: Banco de producao
1. Criar banco Postgres.
2. Criar tabelas com versionamento (migrations).
3. Incluir campos atuais usados no sistema:
   - empresas: `valor_venda`, `plano_fim`, `status`, etc.
   - atividades: `created_at`, `updated_at`, `finished_at`, etc.

## Passo 3: Migrador (db.json -> Postgres)
1. Ler `server/data/db.json`.
2. Inserir em ordem:
   - companies
   - users
   - invites
   - responsaveis
   - atividades
   - auditLogs
   - activationCodes
3. Rodar em modo dry-run primeiro.
4. Rodar com transacao quando em modo real.

## Passo 4: Validacao pos-migracao
Comparar contagens entre origem e banco:
- companies
- users
- atividades
- responsaveis
- invites
- auditLogs
- activationCodes

## Passo 5: Virada sem downtime perceptivel
1. Subir nova API apontando para Postgres.
2. Testar `/api/health`, login e telas principais.
3. Trocar trafego.
4. Monitorar erros por 30-60 minutos.

## Passo 6: Rollback
Se falhar:
1. Voltar API anterior.
2. Restaurar backup do `db.json`.
3. Reabrir sistema apos validacao.
