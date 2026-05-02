import { api } from "@/lib/api";

export type Company = {
  id: string;
  nome: string;
  valorVenda?: number;
  limiteUsuarios: number;
  planoDuracaoMeses?: number;
  planoFim?: string;
  cpfCnpj?: string;
  telefone?: string;
  emailContato?: string;
  cep?: string;
  endereco?: string;
  adminNome?: string;
  adminEmail?: string;
  status?: "Ativo" | "Inativo";
  createdAt?: string;
};

export type UserAccount = {
  id: string;
  nome: string;
  email: string;
  role: "admin" | "usuario";
  status: "Ativo" | "Inativo";
  createdAt: string;
  permissions?: UserPermissions;
};

export type UserPermissions = {
  viewDashboard: boolean;
  viewKanban: boolean;
  viewRelatorio: boolean;
  viewResponsaveis: boolean;
  manageResponsaveis: boolean;
  manageUsuarios: boolean;
  editActivities: boolean;
  deleteActivities: boolean;
};

const DEFAULT_ADMIN_PERMISSIONS: UserPermissions = {
  viewDashboard: true,
  viewKanban: true,
  viewRelatorio: true,
  viewResponsaveis: true,
  manageResponsaveis: true,
  manageUsuarios: true,
  editActivities: true,
  deleteActivities: true
};

const DEFAULT_USER_PERMISSIONS: UserPermissions = {
  viewDashboard: true,
  viewKanban: true,
  viewRelatorio: true,
  viewResponsaveis: false,
  manageResponsaveis: false,
  manageUsuarios: false,
  editActivities: false,
  deleteActivities: false
};

export function getUserPermissions(user: Pick<UserAccount, "role" | "permissions">) {
  if (user.role === "admin") {
    return { ...DEFAULT_ADMIN_PERMISSIONS, ...(user.permissions || {}) };
  }
  return { ...DEFAULT_USER_PERMISSIONS, ...(user.permissions || {}) };
}

export function getDaysLeft(planEnd?: string) {
  if (!planEnd) return null;
  const end = new Date(planEnd);
  if (Number.isNaN(end.getTime())) return null;
  const diff = Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return diff;
}

export async function listCompanies() {
  return api.listCompanies();
}

export async function getCompany(tenantId: string) {
  return api.getCompany(tenantId);
}

export async function addCompany(company: Company) {
  return api.createCompany(company);
}

export async function updateCompany(tenantId: string, updates: Partial<Company>) {
  return api.updateCompany(tenantId, updates);
}

export async function removeCompany(tenantId: string) {
  return api.deleteCompany(tenantId);
}

export async function listUsers(tenantId: string) {
  return api.listUsers(tenantId);
}

export async function updateUser(tenantId: string, userId: string, updates: Partial<UserAccount>) {
  return api.updateUser(tenantId, userId, updates);
}

export function countActiveUsers(users: UserAccount[]) {
  return users.filter((user) => user.status === "Ativo").length;
}
