import { useMemo, useState } from "react";
import { useAtividades } from "@/hooks/useAtividades";
import { useResponsaveis } from "@/hooks/useResponsaveis";
import { cn } from "@/lib/utils";
import { useTenant } from "@/hooks/useTenant";
import { getUserPermissions } from "@/hooks/useUsers";

type Atividade = {
  id: number;
  descricao: string;
  status: string;
  responsavel: string;
  data_inicio: string;
  hora_inicio: string;
  previsao_conclusao: string;
};

const STATUS_COLORS: Record<string, string> = {
  "A fazer": "#f8ff3b",
  "Fazendo": "#c43bff",
  "Pausado": "#ff3b7f",
  "Atrasado": "#ff1a1a",
  "Feito": "#00ff85"
};

const STATUSES = ["A fazer", "Fazendo", "Pausado", "Atrasado", "Feito"];

export default function KanbanPage() {
  const tenant = useTenant();
  const permissions = tenant ? getUserPermissions({ role: tenant.role, permissions: tenant.permissions }) : null;
  const { data, updateStatus, addAtividade } = useAtividades();
  const { responsaveis } = useResponsaveis();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState({
    descricao: "",
    prioridade: "Media",
    data_inicio: "",
    hora_inicio: "08:00",
    previsao_conclusao: "",
    responsavel: ""
  });

  const responsavelMap = useMemo(() => {
    const map = new Map<string, { foto?: string; nome: string }>();
    responsaveis.forEach((res) => map.set(res.nome, { foto: res.foto, nome: res.nome }));
    return map;
  }, [responsaveis]);

  const grouped = useMemo(() => {
    const ordered = (data || [])
      .slice()
      .sort((a, b) => Number(a.id) - Number(b.id))
      .map((item, index) => ({
        id: Number(item.id),
        codigo: formatActivityCode(index + 1),
        descricao: item.titulo,
        status: item.status,
        prioridade: (item as any).prioridade || "Media",
        responsavel: item.responsavel,
        responsavelFoto: responsavelMap.get(item.responsavel)?.foto,
        data_inicio: item.data_inicio,
        hora_inicio: item.hora_inicio,
        previsao_conclusao: item.previsao_conclusao
      }));

    return STATUSES.reduce<Record<string, Atividade[]>>((acc, status) => {
      acc[status] = ordered.filter((item) => item.status === status);
      return acc;
    }, {});
  }, [data, responsavelMap]);

  const handleDragStart = (event: React.DragEvent<HTMLDivElement>, id: number) => {
    if (!permissions?.editActivities) return;
    event.dataTransfer.setData("text/plain", String(id));
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>, status: string) => {
    if (!permissions?.editActivities) return;
    event.preventDefault();
    const id = Number(event.dataTransfer.getData("text/plain"));
    updateStatus(String(id), status);
  };

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    if (!permissions?.editActivities) return;
    if (!form.descricao.trim()) return;
    addAtividade({
      titulo: form.descricao,
      status: "A fazer",
      prioridade: form.prioridade,
      responsavel: form.responsavel || "Sem responsavel",
      data_inicio: form.data_inicio,
      hora_inicio: form.hora_inicio,
      previsao_conclusao: form.previsao_conclusao
    });
    setIsModalOpen(false);
    setForm({
      descricao: "",
      prioridade: "Media",
      data_inicio: "",
      hora_inicio: "08:00",
      previsao_conclusao: "",
      responsavel: ""
    });
  };

  if (!permissions?.viewKanban) {
    return (
      <div className="placeholder-card">
        <h2>Acesso restrito</h2>
        <p>Seu perfil nao possui acesso a este modulo.</p>
      </div>
    );
  }

  return (
    <div className="kanban-page">
      <header className="kanban-header">
        <div>
          <h1>Kanban Projeto</h1>
          <p className="kanban-subtitle">Kanban</p>
        </div>
        {permissions?.editActivities ? (
          <button className="btn-primary" type="button" onClick={() => setIsModalOpen(true)}>
            <span>+</span> Nova Atividade
          </button>
        ) : null}
      </header>

      <div className="kanban-columns">
        {STATUSES.map((status) => (
          <div
            key={status}
            className="kanban-column"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => handleDrop(event, status)}
          >
            <div className="kanban-column-header">
              <span
                className="kanban-badge"
                style={{ color: STATUS_COLORS[status], borderColor: `${STATUS_COLORS[status]}70` }}
              >
                {status}
              </span>
              <span className="kanban-count">{grouped[status]?.length || 0}</span>
            </div>
            <div className="kanban-cards">
              {(grouped[status] || []).map((item) => (
              <div
                key={item.id}
                className={cn("kanban-card", status === "Atrasado" && "kanban-card-late")}
                style={{
                  borderColor: `${STATUS_COLORS[status]}55`,
                  boxShadow: `0 0 14px ${STATUS_COLORS[status]}25`
                }}
                draggable={Boolean(permissions?.editActivities)}
                onDragStart={(event) => handleDragStart(event, item.id)}
              >
                <div className={`kanban-priority kanban-priority-badge ${item.prioridade.toLowerCase()}`}>
                  {item.prioridade}
                </div>
                <h3>
                  <span className="kanban-code">{item.codigo}</span> {item.descricao}
                </h3>
                <div className="kanban-card-meta">
                  <div className="kanban-responsavel-block">
                    <div>
                      <div className="kanban-responsavel-nome">{item.responsavel}</div>
                      <div className="kanban-responsavel-sub">Responsável</div>
                    </div>
                  </div>
                  <span>📅 {item.data_inicio || "--/--/----"}</span>
                  <span>⏰ {item.hora_inicio}</span>
                  <div className="kanban-card-footer">
                    <span className="kanban-deadline">
                      ⌛ {item.status === "Feito"
                        ? "concluida"
                        : item.previsao_conclusao
                          ? daysLabel(item.previsao_conclusao)
                          : "--"}
                    </span>
                    <div className="kanban-responsavel-preview">
                      {item.responsavelFoto ? (
                        <img src={item.responsavelFoto} alt={item.responsavel} />
                      ) : (
                        <span>{item.responsavel.slice(0, 2).toUpperCase()}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        ))}
      </div>

      {isModalOpen ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setIsModalOpen(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>Nova Atividade</h2>
              <button type="button" className="modal-close" onClick={() => setIsModalOpen(false)}>
                ✕
              </button>
            </div>
            <form className="modal-form" onSubmit={handleCreate}>
              <label>
                Descricao
                <input
                  type="text"
                  value={form.descricao}
                  onChange={(event) => setForm((prev) => ({ ...prev, descricao: event.target.value }))}
                  placeholder="Descreva a atividade"
                  required
                />
              </label>
              <label>
                Prioridade
                <select
                  value={form.prioridade}
                  onChange={(event) => setForm((prev) => ({ ...prev, prioridade: event.target.value }))}
                >
                  <option value="Alta">Alta</option>
                  <option value="Media">Media</option>
                  <option value="Baixa">Baixa</option>
                </select>
              </label>
              <div className="modal-grid">
                <label>
                  Data de inicio
                  <input
                    type="date"
                    value={form.data_inicio}
                    onChange={(event) => setForm((prev) => ({ ...prev, data_inicio: event.target.value }))}
                  />
                </label>
                <label>
                  Hora de inicio
                  <input
                    type="time"
                    value={form.hora_inicio}
                    onChange={(event) => setForm((prev) => ({ ...prev, hora_inicio: event.target.value }))}
                  />
                </label>
              </div>
              <label>
                Previsao de conclusao
                <input
                  type="date"
                  value={form.previsao_conclusao}
                  onChange={(event) => setForm((prev) => ({ ...prev, previsao_conclusao: event.target.value }))}
                />
              </label>
              <label>
                Responsavel
                <select
                  value={form.responsavel}
                  onChange={(event) => setForm((prev) => ({ ...prev, responsavel: event.target.value }))}
                >
                  <option value="">Selecione...</option>
                  {responsaveis.map((res) => (
                    <option key={res.id} value={res.nome}>
                      {res.nome}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn-submit" type="submit">
                Criar atividade
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function formatActivityCode(index: number) {
  return `ATV-${String(index).padStart(2, "0")}`;
}

function daysLabel(dateStr: string) {
  const today = new Date();
  const due = new Date(dateStr + "T00:00:00");
  const diff = Math.ceil((due.getTime() - today.setHours(0, 0, 0, 0)) / (1000 * 60 * 60 * 24));
  if (diff > 0) return `${diff} dias restantes`;
  if (diff === 0) return "vence hoje";
  return `${Math.abs(diff)} dias atrasado`;
}

