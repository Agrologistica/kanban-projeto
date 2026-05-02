import fs from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";

const ROOT = process.cwd();
const DB_JSON_PATH = path.resolve(ROOT, "server", "data", "db.json");
const SCHEMA_SQL_PATH = path.resolve(ROOT, "scripts", "postgres-schema.sql");

function asIsoOrNull(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL nao definido.");
  }

  const raw = await fs.readFile(DB_JSON_PATH, "utf8");
  const db = JSON.parse(raw);
  const schemaSql = await fs.readFile(SCHEMA_SQL_PATH, "utf8");

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query("BEGIN");
    await client.query(schemaSql);

    for (const c of db.companies || []) {
      await client.query(
        `INSERT INTO companies
        (id, nome, valor_venda, limite_usuarios, plano_duracao_meses, plano_fim, cpf_cnpj, telefone, email_contato, cep, endereco, admin_nome, admin_email, status, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        ON CONFLICT (id) DO UPDATE SET
          nome = EXCLUDED.nome,
          valor_venda = EXCLUDED.valor_venda,
          limite_usuarios = EXCLUDED.limite_usuarios,
          plano_duracao_meses = EXCLUDED.plano_duracao_meses,
          plano_fim = EXCLUDED.plano_fim,
          cpf_cnpj = EXCLUDED.cpf_cnpj,
          telefone = EXCLUDED.telefone,
          email_contato = EXCLUDED.email_contato,
          cep = EXCLUDED.cep,
          endereco = EXCLUDED.endereco,
          admin_nome = EXCLUDED.admin_nome,
          admin_email = EXCLUDED.admin_email,
          status = EXCLUDED.status,
          created_at = EXCLUDED.created_at`,
        [
          c.id,
          c.nome,
          Number(c.valorVenda || 0),
          Number(c.limiteUsuarios || 10),
          Number(c.planoDuracaoMeses || 1),
          asIsoOrNull(c.planoFim),
          c.cpfCnpj || null,
          c.telefone || null,
          c.emailContato || null,
          c.cep || null,
          c.endereco || null,
          c.adminNome || null,
          c.adminEmail || null,
          c.status || "Ativo",
          asIsoOrNull(c.createdAt)
        ]
      );
    }

    for (const u of db.users || []) {
      await client.query(
        `INSERT INTO users
        (id, company_id, nome, email, senha_hash, role, status, permissions, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT (id) DO UPDATE SET
          company_id = EXCLUDED.company_id,
          nome = EXCLUDED.nome,
          email = EXCLUDED.email,
          senha_hash = EXCLUDED.senha_hash,
          role = EXCLUDED.role,
          status = EXCLUDED.status,
          permissions = EXCLUDED.permissions,
          created_at = EXCLUDED.created_at`,
        [
          u.id,
          u.companyId,
          u.nome,
          u.email,
          u.senhaHash,
          u.role,
          u.status,
          u.permissions ? JSON.stringify(u.permissions) : null,
          asIsoOrNull(u.createdAt)
        ]
      );
    }

    for (const i of db.invites || []) {
      await client.query(
        `INSERT INTO invites
        (code, company_id, tenant_name, role, permissions, created_at, used_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT (code) DO UPDATE SET
          company_id = EXCLUDED.company_id,
          tenant_name = EXCLUDED.tenant_name,
          role = EXCLUDED.role,
          permissions = EXCLUDED.permissions,
          created_at = EXCLUDED.created_at,
          used_at = EXCLUDED.used_at`,
        [
          i.code,
          i.companyId,
          i.tenantName || null,
          i.role || null,
          i.permissions ? JSON.stringify(i.permissions) : null,
          asIsoOrNull(i.createdAt),
          asIsoOrNull(i.usedAt)
        ]
      );
    }

    for (const a of db.atividades || []) {
      await client.query(
        `INSERT INTO atividades
        (company_id, id, titulo, status, prioridade, data_inicio, hora_inicio, previsao_conclusao, responsavel, created_at, updated_at, finished_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (company_id, id) DO UPDATE SET
          titulo = EXCLUDED.titulo,
          status = EXCLUDED.status,
          prioridade = EXCLUDED.prioridade,
          data_inicio = EXCLUDED.data_inicio,
          hora_inicio = EXCLUDED.hora_inicio,
          previsao_conclusao = EXCLUDED.previsao_conclusao,
          responsavel = EXCLUDED.responsavel,
          created_at = EXCLUDED.created_at,
          updated_at = EXCLUDED.updated_at,
          finished_at = EXCLUDED.finished_at`,
        [
          a.companyId,
          a.id,
          a.titulo,
          a.status,
          a.prioridade || null,
          a.data_inicio || null,
          a.hora_inicio || null,
          a.previsao_conclusao || null,
          a.responsavel || null,
          asIsoOrNull(a.created_at),
          asIsoOrNull(a.updated_at),
          asIsoOrNull(a.finished_at)
        ]
      );
    }

    for (const r of db.responsaveis || []) {
      await client.query(
        `INSERT INTO responsaveis
        (company_id, id, nome, cargo, foto)
        VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (company_id, id) DO UPDATE SET
          nome = EXCLUDED.nome,
          cargo = EXCLUDED.cargo,
          foto = EXCLUDED.foto`,
        [r.companyId, Number(r.id), r.nome, r.cargo || null, r.foto || null]
      );
    }

    for (const c of db.activationCodes || []) {
      await client.query(
        `INSERT INTO activation_codes
        (code, company_id, created_at, used_at)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (code) DO UPDATE SET
          company_id = EXCLUDED.company_id,
          created_at = EXCLUDED.created_at,
          used_at = EXCLUDED.used_at`,
        [c.code, c.companyId || null, asIsoOrNull(c.createdAt), asIsoOrNull(c.usedAt)]
      );
    }

    for (const l of db.auditLogs || []) {
      await client.query(
        `INSERT INTO audit_logs
        (id, company_id, action, titulo, status, timestamp_text)
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (id) DO UPDATE SET
          company_id = EXCLUDED.company_id,
          action = EXCLUDED.action,
          titulo = EXCLUDED.titulo,
          status = EXCLUDED.status,
          timestamp_text = EXCLUDED.timestamp_text`,
        [l.id, l.companyId, l.action, l.titulo, l.status || null, l.timestamp || null]
      );
    }

    await client.query("COMMIT");
    console.log("Migracao concluida com sucesso.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Falha na migracao:", err.message);
  process.exit(1);
});
