import express from "express";
import cors from "cors";
import crypto from "node:crypto";
import { readDb, writeDb, clone } from "./storage.js";

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 3006;

app.use(cors());
app.use(express.json({ limit: "5mb" }));

function hashPassword(password) {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function randomLetters() {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  return (
    letters[Math.floor(Math.random() * letters.length)] +
    letters[Math.floor(Math.random() * letters.length)]
  );
}

function randomDigits() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

function generateActivationCode() {
  return `${randomLetters()}${randomDigits()}`;
}

function generateInviteCode() {
  const part = Math.random().toString(36).slice(2, 6).toUpperCase();
  const time = Date.now().toString().slice(-4);
  return `KANBAN-${part}${time}`;
}

function normalizeStatus(atividade) {
  if (atividade.status === "Feito") return atividade;
  const today = new Date().toISOString().slice(0, 10);
  if (atividade.previsao_conclusao && atividade.previsao_conclusao < today) {
    return { ...atividade, status: "Atrasado" };
  }
  return atividade;
}

function getDaysLeft(planEnd) {
  if (!planEnd) return null;
  const end = new Date(planEnd);
  if (Number.isNaN(end.getTime())) return null;
  return Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function sanitizeUser(user) {
  const { senhaHash, ...rest } = user;
  return rest;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/admin/activation-codes/ensure", async (req, res) => {
  const total = Number(req.body?.total || 500);
  const db = await readDb();
  const existing = new Set(db.activationCodes.map((item) => item.code));
  while (db.activationCodes.length < total) {
    const code = generateActivationCode();
    if (existing.has(code)) continue;
    existing.add(code);
    db.activationCodes.push({ code, createdAt: new Date().toISOString() });
  }
  await writeDb(db);
  res.json({ total: db.activationCodes.length });
});

app.get("/api/admin/activation-codes", async (_req, res) => {
  const db = await readDb();
  const available = db.activationCodes.filter((item) => !item.usedAt && !item.companyId);
  res.json(available);
});

app.post("/api/admin/activation-codes/assign", async (req, res) => {
  const companyId = req.body?.companyId;
  if (!companyId) return res.status(400).json({ error: "companyId obrigatorio" });
  const db = await readDb();
  const entry = db.activationCodes.find((item) => !item.usedAt && !item.companyId);
  if (!entry) return res.status(409).json({ error: "Sem codigos disponiveis" });
  entry.companyId = companyId;
  await writeDb(db);
  res.json({ code: entry.code });
});

app.get("/api/activation-codes/:code", async (req, res) => {
  const code = req.params.code.toUpperCase();
  const db = await readDb();
  const entry = db.activationCodes.find((item) => item.code.toUpperCase() === code);
  if (!entry) return res.status(404).json({ error: "Codigo nao encontrado" });
  res.json(entry);
});

app.get("/api/admin/companies", async (_req, res) => {
  const db = await readDb();
  const companies = db.companies.map((company) => {
    const users = db.users.filter((user) => user.companyId === company.id);
    const activeUsers = users.filter((user) => user.status === "Ativo").length;
    const inactiveUsers = users.length - activeUsers;
    const activation = db.activationCodes.find((item) => item.companyId === company.id);
    return {
      ...company,
      activeUsers,
      inactiveUsers,
      activationCode: activation?.code || null
    };
  });
  res.json(companies);
});

app.get("/api/companies/:id", async (req, res) => {
  const db = await readDb();
  const company = db.companies.find((item) => item.id === req.params.id);
  if (!company) return res.status(404).json({ error: "Empresa nao encontrada" });
  res.json(company);
});

app.post("/api/admin/companies", async (req, res) => {
  const payload = req.body || {};
  if (!payload?.id || !payload?.nome) {
    return res.status(400).json({ error: "id e nome obrigatorios" });
  }
  const db = await readDb();
  if (db.companies.some((item) => item.id === payload.id)) {
    return res.status(409).json({ error: "Empresa ja existe" });
  }
  const created = {
    status: "Ativo",
    createdAt: new Date().toISOString(),
    ...payload
  };
  db.companies.unshift(created);
  await writeDb(db);
  res.json(created);
});

app.put("/api/admin/companies/:id", async (req, res) => {
  const db = await readDb();
  const idx = db.companies.findIndex((item) => item.id === req.params.id);
  if (idx < 0) return res.status(404).json({ error: "Empresa nao encontrada" });
  db.companies[idx] = { ...db.companies[idx], ...req.body };
  await writeDb(db);
  res.json(db.companies[idx]);
});

app.delete("/api/admin/companies/:id", async (req, res) => {
  const db = await readDb();
  db.companies = db.companies.filter((item) => item.id !== req.params.id);
  db.users = db.users.filter((user) => user.companyId !== req.params.id);
  db.invites = db.invites.filter((invite) => invite.companyId !== req.params.id);
  db.atividades = db.atividades.filter((item) => item.companyId !== req.params.id);
  db.responsaveis = db.responsaveis.filter((item) => item.companyId !== req.params.id);
  await writeDb(db);
  res.json({ ok: true });
});

app.get("/api/admin/companies/:id/activation-code", async (req, res) => {
  const db = await readDb();
  const activation = db.activationCodes.find((item) => item.companyId === req.params.id);
  res.json(activation || null);
});

app.post("/api/auth/activate", async (req, res) => {
  const { code, nomeUsuario, email, senha } = req.body || {};
  if (!code || !nomeUsuario || !email || !senha) {
    return res.status(400).json({ error: "Dados obrigatorios" });
  }
  const db = await readDb();
  const entry = db.activationCodes.find((item) => item.code.toUpperCase() === code.toUpperCase());
  if (!entry || entry.usedAt || !entry.companyId) {
    return res.status(400).json({ error: "Codigo invalido ou ja utilizado" });
  }
  const company = db.companies.find((item) => item.id === entry.companyId);
  if (!company) return res.status(404).json({ error: "Empresa nao encontrada" });
  if (company.status === "Inativo") {
    return res.status(403).json({ error: "Empresa inativa" });
  }
  const daysLeft = getDaysLeft(company.planoFim);
  if (typeof daysLeft === "number" && daysLeft < 0) {
    return res.status(403).json({ error: "Plano vencido" });
  }
  if (db.users.some((user) => user.companyId === company.id)) {
    return res.status(409).json({ error: "Empresa ja ativada" });
  }
  const user = {
    id: `usr_${Math.random().toString(36).slice(2, 10)}`,
    companyId: company.id,
    nome: nomeUsuario,
    email,
    senhaHash: hashPassword(senha),
    role: "admin",
    status: "Ativo",
    createdAt: new Date().toISOString(),
    permissions: null
  };
  db.users.unshift(user);
  entry.usedAt = new Date().toISOString();
  await writeDb(db);
  res.json({ company, user: sanitizeUser(user) });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, senha, codigoEmpresa } = req.body || {};
  if (!email || !senha) return res.status(400).json({ error: "Dados obrigatorios" });
  const db = await readDb();
  let company = null;
  let user = null;
  if (codigoEmpresa) {
    company = db.companies.find((item) => item.id === codigoEmpresa);
    if (!company) return res.status(404).json({ error: "Empresa nao encontrada" });
    user = db.users.find((item) => item.companyId === company.id && item.email.toLowerCase() === email.toLowerCase());
  } else {
    user = db.users.find((item) => item.email.toLowerCase() === email.toLowerCase());
    if (user) {
      company = db.companies.find((item) => item.id === user.companyId);
    }
  }
  if (!user || !company) return res.status(401).json({ error: "Credenciais invalidas" });
  if (user.senhaHash !== hashPassword(senha)) return res.status(401).json({ error: "Credenciais invalidas" });
  if (user.status !== "Ativo") return res.status(403).json({ error: "Usuario inativo" });
  if (company.status === "Inativo") return res.status(403).json({ error: "Empresa inativa" });
  const daysLeft = getDaysLeft(company.planoFim);
  if (typeof daysLeft === "number" && daysLeft < 0) {
    return res.status(403).json({ error: "Plano vencido" });
  }
  res.json({ company, user: sanitizeUser(user) });
});

app.post("/api/auth/invite", async (req, res) => {
  const { code, nomeUsuario, email, senha } = req.body || {};
  if (!code || !nomeUsuario || !email || !senha) {
    return res.status(400).json({ error: "Dados obrigatorios" });
  }
  const db = await readDb();
  const invite = db.invites.find((item) => item.code.toUpperCase() === code.toUpperCase());
  if (!invite || invite.usedAt) return res.status(400).json({ error: "Convite invalido" });
  const company = db.companies.find((item) => item.id === invite.companyId);
  if (!company) return res.status(404).json({ error: "Empresa nao encontrada" });
  if (company.status === "Inativo") return res.status(403).json({ error: "Empresa inativa" });
  const daysLeft = getDaysLeft(company.planoFim);
  if (typeof daysLeft === "number" && daysLeft < 0) {
    return res.status(403).json({ error: "Plano vencido" });
  }
  if (db.users.some((item) => item.companyId === company.id && item.email.toLowerCase() === email.toLowerCase())) {
    return res.status(409).json({ error: "E-mail ja cadastrado" });
  }
  const activeCount = db.users.filter((item) => item.companyId === company.id && item.status === "Ativo").length;
  if (activeCount >= (company.limiteUsuarios || 10)) {
    return res.status(409).json({ error: "Limite de usuarios ativos atingido" });
  }
  const user = {
    id: `usr_${Math.random().toString(36).slice(2, 10)}`,
    companyId: company.id,
    nome: nomeUsuario,
    email,
    senhaHash: hashPassword(senha),
    role: invite.role || "usuario",
    status: "Ativo",
    createdAt: new Date().toISOString(),
    permissions: invite.permissions || null
  };
  db.users.unshift(user);
  invite.usedAt = new Date().toISOString();
  await writeDb(db);
  res.json({ company, user: sanitizeUser(user) });
});

app.get("/api/companies/:id/users", async (req, res) => {
  const db = await readDb();
  const users = db.users.filter((item) => item.companyId === req.params.id).map(sanitizeUser);
  res.json(users);
});

app.patch("/api/companies/:id/users/:userId", async (req, res) => {
  const db = await readDb();
  const idx = db.users.findIndex((item) => item.companyId === req.params.id && item.id === req.params.userId);
  if (idx < 0) return res.status(404).json({ error: "Usuario nao encontrado" });
  db.users[idx] = { ...db.users[idx], ...req.body };
  await writeDb(db);
  res.json(sanitizeUser(db.users[idx]));
});

app.get("/api/companies/:id/invites", async (req, res) => {
  const db = await readDb();
  const invites = db.invites.filter((item) => item.companyId === req.params.id && !item.usedAt);
  res.json(invites);
});

app.post("/api/companies/:id/invites", async (req, res) => {
  const db = await readDb();
  const company = db.companies.find((item) => item.id === req.params.id);
  if (!company) return res.status(404).json({ error: "Empresa nao encontrada" });
  const code = generateInviteCode();
  const invite = {
    code,
    companyId: company.id,
    tenantName: company.nome,
    createdAt: new Date().toISOString(),
    role: req.body?.role || "usuario",
    permissions: req.body?.permissions || null
  };
  db.invites.unshift(invite);
  db.invites = db.invites.slice(0, 20);
  await writeDb(db);
  res.json(invite);
});

app.get("/api/companies/:id/atividades", async (req, res) => {
  const db = await readDb();
  const atividades = db.atividades
    .filter((item) => item.companyId === req.params.id)
    .map((item) => normalizeStatus(item));
  res.json(atividades);
});

app.post("/api/companies/:id/atividades", async (req, res) => {
  const db = await readDb();
  const items = db.atividades.filter((item) => item.companyId === req.params.id);
  const nextId = items.length ? Math.max(...items.map((item) => Number(item.id))) + 1 : 1;
  const nowIso = new Date().toISOString();
  const initialStatus = req.body?.status || "A fazer";
  const record = {
    ...req.body,
    id: String(nextId),
    status: initialStatus,
    created_at: nowIso,
    updated_at: nowIso,
    finished_at: initialStatus === "Feito" ? nowIso : null,
    companyId: req.params.id
  };
  db.atividades.push(record);
  db.auditLogs.unshift({
    id: String(Date.now() + Math.random()),
    companyId: req.params.id,
    action: "Criada",
    titulo: record.titulo,
    status: record.status,
    timestamp: new Date().toLocaleString("pt-BR")
  });
  await writeDb(db);
  res.json(record);
});

app.patch("/api/companies/:id/atividades/:atividadeId", async (req, res) => {
  const db = await readDb();
  const idx = db.atividades.findIndex(
    (item) => item.companyId === req.params.id && item.id === req.params.atividadeId
  );
  if (idx < 0) return res.status(404).json({ error: "Atividade nao encontrada" });
  const nowIso = new Date().toISOString();
  const current = db.atividades[idx];
  const next = { ...current, ...req.body };
  const nextStatus = next.status || current.status;
  if (nextStatus === "Feito" && !current.finished_at) {
    next.finished_at = nowIso;
  }
  if (nextStatus !== "Feito") {
    next.finished_at = null;
  }
  next.updated_at = nowIso;
  db.atividades[idx] = next;
  db.auditLogs.unshift({
    id: String(Date.now() + Math.random()),
    companyId: req.params.id,
    action: "Atualizada",
    titulo: db.atividades[idx].titulo,
    status: db.atividades[idx].status,
    timestamp: new Date().toLocaleString("pt-BR")
  });
  await writeDb(db);
  res.json(db.atividades[idx]);
});

app.delete("/api/companies/:id/atividades/:atividadeId", async (req, res) => {
  const db = await readDb();
  const target = db.atividades.find(
    (item) => item.companyId === req.params.id && item.id === req.params.atividadeId
  );
  db.atividades = db.atividades.filter(
    (item) => !(item.companyId === req.params.id && item.id === req.params.atividadeId)
  );
  if (target) {
    db.auditLogs.unshift({
      id: String(Date.now() + Math.random()),
      companyId: req.params.id,
      action: "Excluida",
      titulo: target.titulo,
      status: target.status,
      timestamp: new Date().toLocaleString("pt-BR")
    });
  }
  await writeDb(db);
  res.json({ ok: true });
});

app.get("/api/companies/:id/audit", async (req, res) => {
  const db = await readDb();
  res.json(db.auditLogs.filter((item) => item.companyId === req.params.id));
});

app.get("/api/companies/:id/responsaveis", async (req, res) => {
  const db = await readDb();
  const responsaveis = db.responsaveis.filter((item) => item.companyId === req.params.id);
  res.json(responsaveis);
});

app.post("/api/companies/:id/responsaveis", async (req, res) => {
  const db = await readDb();
  const items = db.responsaveis.filter((item) => item.companyId === req.params.id);
  const nextId = items.length ? Math.max(...items.map((item) => item.id)) + 1 : 1;
  const record = { id: nextId, companyId: req.params.id, ...req.body };
  db.responsaveis.push(record);
  await writeDb(db);
  res.json(record);
});

app.patch("/api/companies/:id/responsaveis/:responsavelId", async (req, res) => {
  const db = await readDb();
  const idx = db.responsaveis.findIndex(
    (item) => item.companyId === req.params.id && String(item.id) === req.params.responsavelId
  );
  if (idx < 0) return res.status(404).json({ error: "Responsavel nao encontrado" });
  db.responsaveis[idx] = { ...db.responsaveis[idx], ...req.body };
  await writeDb(db);
  res.json(db.responsaveis[idx]);
});

app.delete("/api/companies/:id/responsaveis/:responsavelId", async (req, res) => {
  const db = await readDb();
  db.responsaveis = db.responsaveis.filter(
    (item) => !(item.companyId === req.params.id && String(item.id) === req.params.responsavelId)
  );
  await writeDb(db);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Kanban API on http://localhost:${PORT}`);
});
