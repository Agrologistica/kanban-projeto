-- Schema Postgres para migracao do db.json atual
-- Seguro para rodar mais de uma vez

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  valor_venda NUMERIC(12, 2) DEFAULT 0,
  limite_usuarios INTEGER NOT NULL DEFAULT 10,
  plano_duracao_meses INTEGER DEFAULT 1,
  plano_fim TIMESTAMPTZ NULL,
  cpf_cnpj TEXT NULL,
  telefone TEXT NULL,
  email_contato TEXT NULL,
  cep TEXT NULL,
  endereco TEXT NULL,
  admin_nome TEXT NULL,
  admin_email TEXT NULL,
  status TEXT DEFAULT 'Ativo',
  created_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  senha_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL,
  permissions JSONB NULL,
  created_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tenant_name TEXT NULL,
  role TEXT NULL,
  permissions JSONB NULL,
  created_at TIMESTAMPTZ NULL,
  used_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS atividades (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  titulo TEXT NOT NULL,
  status TEXT NOT NULL,
  prioridade TEXT NULL,
  data_inicio TEXT NULL,
  hora_inicio TEXT NULL,
  previsao_conclusao TEXT NULL,
  responsavel TEXT NULL,
  created_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NULL,
  finished_at TIMESTAMPTZ NULL,
  PRIMARY KEY (company_id, id)
);

CREATE TABLE IF NOT EXISTS responsaveis (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  id INTEGER NOT NULL,
  nome TEXT NOT NULL,
  cargo TEXT NULL,
  foto TEXT NULL,
  PRIMARY KEY (company_id, id)
);

CREATE TABLE IF NOT EXISTS activation_codes (
  code TEXT PRIMARY KEY,
  company_id TEXT NULL REFERENCES companies(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NULL,
  used_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  titulo TEXT NOT NULL,
  status TEXT NULL,
  timestamp_text TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_company_id ON users(company_id);
CREATE INDEX IF NOT EXISTS idx_atividades_company_id ON atividades(company_id);
CREATE INDEX IF NOT EXISTS idx_responsaveis_company_id ON responsaveis(company_id);
CREATE INDEX IF NOT EXISTS idx_invites_company_id ON invites(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_id ON audit_logs(company_id);
