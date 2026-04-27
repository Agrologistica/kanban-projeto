import { useEffect, useState } from "react";
import { useTenant } from "@/hooks/useTenant";
import { countActiveUsers, getCompany, getUserPermissions, listUsers, updateUser } from "@/hooks/useUsers";

export default function UsuariosPage() {
  const tenant = useTenant();
  const [error, setError] = useState("");

  const [company, setCompany] = useState<any | null>(null);
  const [usuarios, setUsuarios] = useState<any[]>([]);
  const activeCount = countActiveUsers(usuarios);
  
  useEffect(() => {
    let active = true;
    if (!tenant) return;
    (async () => {
      const companyData = await getCompany(tenant.id);
      const usersData = await listUsers(tenant.id);
      if (!active) return;
      setCompany(companyData);
      setUsuarios(usersData);
    })();
    return () => {
      active = false;
    };
  }, [tenant?.id]);

  if (!tenant) {
    return (
      <div className="placeholder-card">
        <h2>Sem empresa selecionada</h2>
      </div>
    );
  }

  const permissions = getUserPermissions({ role: tenant.role, permissions: tenant.permissions });
  if (!permissions.manageUsuarios) {
    return (
      <div className="placeholder-card">
        <h2>Acesso restrito</h2>
        <p>Somente administradores podem gerenciar usuarios.</p>
      </div>
    );
  }

  const handleToggleStatus = async (userId: string, status: "Ativo" | "Inativo") => {
    if (!tenant) return;
    setError("");
    const user = usuarios.find((item) => item.id === userId);
    if (!user) return;
    if (status === "Ativo") {
      if (activeCount >= (company?.limiteUsuarios || 10)) {
        setError("Limite de usuarios ativos atingido. Inative um usuario ou atualize o plano.");
        return;
      }
      await updateUser(tenant.id, userId, { status: "Ativo" });
      setUsuarios(await listUsers(tenant.id));
      return;
    }
    await updateUser(tenant.id, userId, { status: "Inativo" });
    setUsuarios(await listUsers(tenant.id));
  };

  return (
    <div className="usuarios-page">
      <header className="kanban-header">
        <div>
          <h1>Usuarios</h1>
          <p className="text-muted-foreground">Gerencie quem pode acessar a empresa.</p>
        </div>
        <div className="usuarios-header-actions">
          <div className="usuarios-count">
            Ativos: <strong>{activeCount}</strong> / {company?.limiteUsuarios || 10}
          </div>
          <div className="usuarios-plan-note">
            Limite definido pelo plano contratado.
          </div>
        </div>
      </header>

      {error ? <div className="tenant-gate-error">{error}</div> : null}

      <div className="usuarios-list">
        {usuarios.map((user) => (
          <div key={user.id} className="usuario-card">
            <div className="usuario-main">
              <div className="usuario-avatar">{user.nome.slice(0, 2).toUpperCase()}</div>
              <div>
                <strong>{user.nome}</strong>
                <span>{user.email}</span>
              </div>
            </div>
            <div className="usuario-meta">
              <span className={`usuario-pill ${user.role === "admin" ? "admin" : "usuario"}`}>{user.role}</span>
              <span className={`usuario-pill ${user.status === "Ativo" ? "ativo" : "inativo"}`}>{user.status}</span>
            </div>
            <div className="usuario-actions">
              {user.status === "Ativo" ? (
                <button className="icon-button danger" type="button" onClick={() => handleToggleStatus(user.id, "Inativo")}>
                  Inativar
                </button>
              ) : (
                <button className="icon-button" type="button" onClick={() => handleToggleStatus(user.id, "Ativo")}>
                  Ativar
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
