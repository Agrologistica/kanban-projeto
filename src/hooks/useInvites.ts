import { api } from "@/lib/api";

export type InviteEntry = {
  code: string;
  tenantId: string;
  tenantName: string;
  createdAt: string;
  usedAt?: string;
  role?: "admin" | "usuario";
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

export async function createInvite(
  tenantId: string,
  _tenantName: string,
  options?: { role?: "admin" | "usuario"; permissions?: InviteEntry["permissions"] }
) {
  const invite = await api.createInvite(tenantId, {
    role: options?.role,
    permissions: options?.permissions
  });
  return invite.code as string;
}

export async function listInvites(tenantId: string) {
  return api.listInvites(tenantId);
}

export async function redeemInvite(code: string) {
  return api.redeemInvite({ code, nomeUsuario: "", email: "", senha: "" });
}
