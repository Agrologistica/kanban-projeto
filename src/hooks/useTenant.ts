import { useSyncExternalStore } from "react";

export type TenantInfo = {
  id: string;
  nome: string;
  email: string;
  role: "admin" | "usuario";
  userId?: string;
  userName?: string;
  planoFim?: string;
  permissions?: {
    viewDashboard: boolean;
    viewKanban: boolean;
    viewRelatorio: boolean;
    viewResponsaveis: boolean;
    manageResponsaveis: boolean;
    manageUsuarios: boolean;
    editActivities: boolean;
    deleteActivities: boolean;
  };
};

const STORAGE_KEY = "kanban_projeto_tenant_v1";
let tenantStore: TenantInfo | null = loadTenant();
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function loadTenant(): TenantInfo | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TenantInfo;
    if (!parsed?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveTenant(next: TenantInfo | null) {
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
  return tenantStore;
}

export function setTenant(next: TenantInfo) {
  tenantStore = next;
  saveTenant(next);
  notify();
}

export function clearTenant() {
  tenantStore = null;
  saveTenant(null);
  notify();
}

export function useTenant() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useTenantId() {
  const tenant = useTenant();
  return tenant?.id || null;
}
