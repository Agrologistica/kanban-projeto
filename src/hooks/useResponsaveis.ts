import { useEffect, useMemo, useState } from "react";
import { useTenantId } from "./useTenant";
import { api } from "@/lib/api";

export type Responsavel = {
  id: number;
  nome: string;
  cargo: string;
  foto?: string;
};

export function useResponsaveis() {
  const tenantId = useTenantId();
  const [responsaveis, setResponsaveis] = useState<Responsavel[]>([]);

  useEffect(() => {
    let active = true;
    if (!tenantId) return;
    api.listResponsaveis(tenantId)
      .then((items) => {
        if (active) setResponsaveis(items);
      })
      .catch(() => {
        if (active) setResponsaveis([]);
      });
    return () => {
      active = false;
    };
  }, [tenantId]);

  const addResponsavel = async (data: Omit<Responsavel, "id">) => {
    if (!tenantId) return;
    const created = await api.createResponsavel(tenantId, data);
    setResponsaveis((prev) => [...prev, created]);
  };

  const removeResponsavel = async (id: number) => {
    if (!tenantId) return;
    await api.deleteResponsavel(tenantId, id);
    setResponsaveis((prev) => prev.filter((item) => item.id !== id));
  };

  const updateResponsavel = async (id: number, data: Omit<Responsavel, "id">) => {
    if (!tenantId) return;
    const updated = await api.updateResponsavel(tenantId, id, data);
    setResponsaveis((prev) => prev.map((item) => (item.id === id ? updated : item)));
  };

  const nomes = useMemo(() => responsaveis.map((item) => item.nome), [responsaveis]);

  return {
    responsaveis,
    nomes,
    addResponsavel,
    removeResponsavel,
    updateResponsavel
  };
}
