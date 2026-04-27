import { useSyncExternalStore } from "react";

export type MasterSession = {
  email: string;
};

const STORAGE_KEY = "kanban_projeto_master_session_v1";
const CODE_KEY = "kanban_projeto_master_code_v1";

let masterStore: MasterSession | null = loadMaster();
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function loadMaster(): MasterSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MasterSession;
    if (!parsed?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveMaster(next: MasterSession | null) {
  if (typeof window === "undefined") return;
  if (!next) {
    window.localStorage.removeItem(STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getSnapshot() {
  return masterStore;
}

export function setMasterSession(next: MasterSession) {
  masterStore = next;
  saveMaster(next);
  notify();
}

export function clearMasterSession() {
  masterStore = null;
  saveMaster(null);
  notify();
}

export function useMasterSession() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function getMasterCode() {
  if (typeof window === "undefined") return "KANBAN2026";
  const saved = window.localStorage.getItem(CODE_KEY);
  if (saved) return saved;
  window.localStorage.setItem(CODE_KEY, "KANBAN2026");
  return "KANBAN2026";
}

export function setMasterCode(next: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CODE_KEY, next);
}
