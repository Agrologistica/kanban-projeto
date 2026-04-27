import { useState } from "react";
import { useResponsaveis } from "@/hooks/useResponsaveis";
import { useTenant } from "@/hooks/useTenant";
import { getUserPermissions } from "@/hooks/useUsers";

export default function ResponsaveisPage() {
  const tenant = useTenant();
  const permissions = tenant ? getUserPermissions({ role: tenant.role, permissions: tenant.permissions }) : null;
  const { responsaveis, addResponsavel, removeResponsavel, updateResponsavel } = useResponsaveis();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState({ nome: "", cargo: "", foto: "" });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    if (!permissions?.manageResponsaveis) return;
    if (!form.nome.trim()) return;
    if (editingId !== null) {
      updateResponsavel(editingId, { nome: form.nome, cargo: form.cargo, foto: form.foto });
    } else {
      addResponsavel({ nome: form.nome, cargo: form.cargo, foto: form.foto });
    }
    setForm({ nome: "", cargo: "", foto: "" });
    setEditingId(null);
    setIsModalOpen(false);
  };

  const handleFotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, foto: String(reader.result || "") }));
    };
    reader.readAsDataURL(file);
  };

  const confirmDelete = () => {
    if (!permissions?.manageResponsaveis) return;
    if (deleteTargetId === null) return;
    removeResponsavel(deleteTargetId);
    setDeleteTargetId(null);
  };

  const openCreateModal = () => {
    if (!permissions?.manageResponsaveis) return;
    setEditingId(null);
    setForm({ nome: "", cargo: "", foto: "" });
    setIsModalOpen(true);
  };

  const openEditModal = (id: number) => {
    if (!permissions?.manageResponsaveis) return;
    const target = responsaveis.find((item) => item.id === id);
    if (!target) return;
    setEditingId(id);
    setForm({ nome: target.nome, cargo: target.cargo, foto: target.foto || "" });
    setIsModalOpen(true);
  };

  if (!permissions?.viewResponsaveis) {
    return (
      <div className="placeholder-card">
        <h2>Acesso restrito</h2>
        <p>Seu perfil nao possui acesso a esta area.</p>
      </div>
    );
  }

  return (
    <div className="responsaveis-page">
      <header className="kanban-header">
        <h1>Responsaveis</h1>
        {permissions?.manageResponsaveis ? (
          <button className="btn-primary" type="button" onClick={openCreateModal}>
            <span>+</span> Novo Responsavel
          </button>
        ) : null}
      </header>

      <div className="responsaveis-grid">
        {responsaveis.map((item) => (
            <div key={item.id} className="responsavel-card">
              <div className="responsavel-info">
                <div className="responsavel-avatar">
                {item.foto ? (
                  <img src={item.foto} alt={item.nome} />
                ) : (
                  <span>{item.nome.slice(0, 2).toUpperCase()}</span>
                )}
              </div>
              <div>
                <strong>{item.nome}</strong>
                <span>{item.cargo}</span>
                </div>
              </div>
              <div className="responsavel-actions">
                {permissions?.manageResponsaveis ? (
                  <>
                    <button className="icon-button" type="button" onClick={() => openEditModal(item.id)}>
                      Editar
                    </button>
                    <button className="icon-button danger" type="button" onClick={() => setDeleteTargetId(item.id)}>
                      Excluir
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>

      {deleteTargetId !== null ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setDeleteTargetId(null)}>
          <div className="modal-card confirm-card" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>Confirmar exclusao</h2>
              <button type="button" className="modal-close" onClick={() => setDeleteTargetId(null)}>
                X
              </button>
            </div>
            <p className="confirm-text">
              Tem certeza que deseja excluir{" "}
              <strong>{responsaveis.find((item) => item.id === deleteTargetId)?.nome || "este responsavel"}</strong>?
            </p>
            <div className="confirm-actions">
              <button className="icon-button" type="button" onClick={() => setDeleteTargetId(null)}>
                Cancelar
              </button>
              <button className="btn-submit danger" type="button" onClick={confirmDelete}>
                Excluir
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isModalOpen ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setIsModalOpen(false)}>
            <div className="modal-card" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
              <div className="modal-header">
                <h2>{editingId !== null ? "Editar Responsavel" : "Novo Responsavel"}</h2>
                <button type="button" className="modal-close" onClick={() => setIsModalOpen(false)}>
                  X
                </button>
              </div>
              <form className="modal-form" onSubmit={handleCreate}>
                <label>
                  Nome
                  <input
                    type="text"
                    value={form.nome}
                    onChange={(event) => setForm((prev) => ({ ...prev, nome: event.target.value }))}
                    placeholder="Nome do responsavel"
                    required
                  />
                </label>
                <label>
                  Cargo
                  <input
                    type="text"
                    value={form.cargo}
                    onChange={(event) => setForm((prev) => ({ ...prev, cargo: event.target.value }))}
                    placeholder="Cargo"
                  />
                </label>
                <label>
                  Foto
                  <input type="file" accept="image/*" onChange={handleFotoUpload} />
                  {form.foto ? (
                    <img className="responsavel-preview" src={form.foto} alt="Preview" />
                  ) : null}
                </label>
                <button className="btn-submit" type="submit">
                  Cadastrar
                </button>
              </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
