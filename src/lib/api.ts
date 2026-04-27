import { getDaysLeft, type Company, type UserAccount } from "@/hooks/useUsers";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";

async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {})
    },
    ...options
  });
  if (!response.ok) {
    let message = "Erro na requisicao";
    try {
      const data = await response.json();
      message = data?.error || message;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return response.json();
}

export const api = {
  health: () => apiRequest("/health"),
  ensureActivationPool: (total = 500) =>
    apiRequest("/admin/activation-codes/ensure", {
      method: "POST",
      body: JSON.stringify({ total })
    }),
  listAvailableActivationCodes: () => apiRequest("/admin/activation-codes"),
  assignActivationCodeToCompany: (companyId: string) =>
    apiRequest<{ code: string }>("/admin/activation-codes/assign", {
      method: "POST",
      body: JSON.stringify({ companyId })
    }),
  peekActivationCode: (code: string) => apiRequest(`/activation-codes/${encodeURIComponent(code)}`),
  getCompanyActivationCode: (companyId: string) =>
    apiRequest(`/admin/companies/${encodeURIComponent(companyId)}/activation-code`),
  listCompanies: () => apiRequest<Company[]>("/admin/companies"),
  getCompany: (companyId: string) =>
    apiRequest<Company>(`/companies/${encodeURIComponent(companyId)}`),
  createCompany: (payload: Company) =>
    apiRequest<Company>("/admin/companies", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateCompany: (companyId: string, payload: Partial<Company>) =>
    apiRequest<Company>(`/admin/companies/${encodeURIComponent(companyId)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    }),
  deleteCompany: (companyId: string) =>
    apiRequest(`/admin/companies/${encodeURIComponent(companyId)}`, { method: "DELETE" }),
  activateCompany: (payload: {
    code: string;
    nomeUsuario: string;
    email: string;
    senha: string;
  }) =>
    apiRequest("/auth/activate", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  login: (payload: { email: string; senha: string; codigoEmpresa?: string }) =>
    apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  redeemInvite: (payload: {
    code: string;
    nomeUsuario: string;
    email: string;
    senha: string;
  }) =>
    apiRequest("/auth/invite", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  listUsers: (companyId: string) =>
    apiRequest<UserAccount[]>(`/companies/${encodeURIComponent(companyId)}/users`),
  updateUser: (companyId: string, userId: string, payload: Partial<UserAccount>) =>
    apiRequest<UserAccount>(`/companies/${encodeURIComponent(companyId)}/users/${encodeURIComponent(userId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload)
      }
    ),
  listInvites: (companyId: string) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/invites`),
  createInvite: (companyId: string, payload: { role?: string; permissions?: any }) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/invites`, {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  listAtividades: (companyId: string) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/atividades`),
  createAtividade: (companyId: string, payload: any) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/atividades`, {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateAtividade: (companyId: string, atividadeId: string, payload: any) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/atividades/${encodeURIComponent(atividadeId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload)
      }
    ),
  deleteAtividade: (companyId: string, atividadeId: string) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/atividades/${encodeURIComponent(atividadeId)}`,
      { method: "DELETE" }
    ),
  listAudit: (companyId: string) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/audit`),
  listResponsaveis: (companyId: string) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/responsaveis`),
  createResponsavel: (companyId: string, payload: any) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/responsaveis`, {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  updateResponsavel: (companyId: string, responsavelId: number, payload: any) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/responsaveis/${encodeURIComponent(String(responsavelId))}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload)
      }
    ),
  deleteResponsavel: (companyId: string, responsavelId: number) =>
    apiRequest(`/companies/${encodeURIComponent(companyId)}/responsaveis/${encodeURIComponent(String(responsavelId))}`,
      { method: "DELETE" }
    )
};

export function withPlanMeta(company: Company) {
  return {
    ...company,
    diasRestantes: getDaysLeft(company.planoFim)
  };
}
