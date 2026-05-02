import { useEffect, useState } from "react";
import { useTenantId } from "./useTenant";
import { api } from "@/lib/api";

export type Atividade = {
  id: string;
  titulo: string;
  status: string;
  prioridade?: string;
  created_at?: string;
  finished_at?: string | null;
  data_inicio: string;
  previsao_conclusao: string;
  updated_at: string;
  responsavel: string;
  hora_inicio: string;
};

export type AuditEntry = {
  id: string;
  action: string;
  titulo: string;
  status: string;
  timestamp: string;
};

export function useAtividades() {
  const tenantId = useTenantId();
  const [data, setData] = useState<Atividade[]>([]);

  useEffect(() => {
    let active = true;
    if (!tenantId) return;
    api.listAtividades(tenantId)
      .then((items) => {
        if (active) setData(items);
      })
      .catch(() => {
        if (active) setData([]);
      });
    return () => {
      active = false;
    };
  }, [tenantId]);

  const addAtividade = async (payload: Omit<Atividade, "id" | "updated_at">) => {
    if (!tenantId) return;
    const created = await api.createAtividade(tenantId, payload);
    setData((prev) => [...prev, created]);
  };

  const updateAtividade = async (id: string, payload: Partial<Omit<Atividade, "id">>) => {
    if (!tenantId) return;
    const updated = await api.updateAtividade(tenantId, id, payload);
    setData((prev) => prev.map((item) => (item.id === id ? updated : item)));
  };

  const removeAtividade = async (id: string) => {
    if (!tenantId) return;
    await api.deleteAtividade(tenantId, id);
    setData((prev) => prev.filter((item) => item.id !== id));
  };

  const updateStatus = async (id: string, status: string) => {
    await updateAtividade(id, { status });
  };

  return {
    data,
    addAtividade,
    updateAtividade,
    removeAtividade,
    updateStatus
  };
}

export function useAuditLog() {
  const tenantId = useTenantId();
  const [logs, setLogs] = useState<AuditEntry[]>([]);

  useEffect(() => {
    let active = true;
    if (!tenantId) return;
    api.listAudit(tenantId)
      .then((items) => {
        if (active) setLogs(items);
      })
      .catch(() => {
        if (active) setLogs([]);
      });
    return () => {
      active = false;
    };
  }, [tenantId]);

  return { logs };
}
