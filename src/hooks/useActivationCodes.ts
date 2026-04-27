import { api } from "@/lib/api";

export type ActivationCodeEntry = {
  code: string;
  usedAt?: string;
  companyId?: string;
  createdAt: string;
};

export async function ensureActivationPool(total = 500) {
  return api.ensureActivationPool(total);
}

export async function listAvailableActivationCodes() {
  return api.listAvailableActivationCodes();
}

export async function assignActivationCodeToCompany(companyId: string) {
  const result = await api.assignActivationCodeToCompany(companyId);
  return result.code;
}

export async function peekActivationCode(code: string) {
  return api.peekActivationCode(code);
}

export async function getCompanyActivationCode(companyId: string) {
  return api.getCompanyActivationCode(companyId);
}
