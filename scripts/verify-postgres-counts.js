import fs from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";

const ROOT = process.cwd();
const DB_JSON_PATH = path.resolve(ROOT, "server", "data", "db.json");

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL nao definido.");
  }

  const raw = await fs.readFile(DB_JSON_PATH, "utf8");
  const jsonDb = JSON.parse(raw);

  const expected = {
    companies: (jsonDb.companies || []).length,
    users: (jsonDb.users || []).length,
    invites: (jsonDb.invites || []).length,
    atividades: (jsonDb.atividades || []).length,
    responsaveis: (jsonDb.responsaveis || []).length,
    activation_codes: (jsonDb.activationCodes || []).length,
    audit_logs: (jsonDb.auditLogs || []).length
  };

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  const actual = {};
  for (const table of Object.keys(expected)) {
    const result = await client.query(`SELECT COUNT(*)::int AS total FROM ${table}`);
    actual[table] = result.rows[0].total;
  }
  await client.end();

  console.log("Contagens esperadas (json):", expected);
  console.log("Contagens atuais (postgres):", actual);

  const diffs = Object.keys(expected).filter((k) => expected[k] !== actual[k]);
  if (diffs.length > 0) {
    console.error("Divergencias encontradas:", diffs.join(", "));
    process.exit(1);
  }

  console.log("Validacao de contagens OK.");
}

main().catch((err) => {
  console.error("Falha na verificacao:", err.message);
  process.exit(1);
});
