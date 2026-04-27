import fs from "node:fs/promises";
import path from "node:path";

const DATA_PATH = path.resolve(process.cwd(), "server", "data", "db.json");

const emptyDb = {
  activationCodes: [],
  companies: [],
  users: [],
  invites: [],
  atividades: [],
  responsaveis: [],
  auditLogs: []
};

export async function readDb() {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error?.code === "ENOENT") {
      await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
      await fs.writeFile(DATA_PATH, JSON.stringify(emptyDb, null, 2), "utf8");
      return { ...emptyDb };
    }
    throw error;
  }
}

export async function writeDb(next) {
  await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
  await fs.writeFile(DATA_PATH, JSON.stringify(next, null, 2), "utf8");
}

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

