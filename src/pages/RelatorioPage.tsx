import { useMemo, useState } from "react";
import { utils, writeFile } from "xlsx-js-style";
import jsPDF from "jspdf";
import { useAtividades } from "@/hooks/useAtividades";
import { useResponsaveis } from "@/hooks/useResponsaveis";
import { useTenant } from "@/hooks/useTenant";
import { getUserPermissions } from "@/hooks/useUsers";

const STATUS_COLORS: Record<string, string> = {
  "A fazer": "#f8ff3b",
  "Fazendo": "#c43bff",
  "Pausado": "#ff3b7f",
  "Atrasado": "#ff1a1a",
  "Feito": "#00ff85"
};

export default function RelatorioPage() {
  const tenant = useTenant();
  const permissions = tenant ? getUserPermissions({ role: tenant.role, permissions: tenant.permissions }) : null;
  const canEdit = Boolean(permissions?.editActivities);
  const canDelete = Boolean(permissions?.deleteActivities);
  const { data, addAtividade, updateAtividade, removeAtividade } = useAtividades();
  const { responsaveis } = useResponsaveis();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [searchTerm, setSearchTerm] = useState("");
  const [leadResponsavelFilter, setLeadResponsavelFilter] = useState("Todos");
  const [leadActivityFilter, setLeadActivityFilter] = useState("");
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

  const sorted = useMemo(() => {
    const ordered = (data || [])
      .slice()
      .sort((a, b) => Number(a.id) - Number(b.id))
      .map((item, index) => ({
        id: item.id,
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
    const filtered = statusFilter === "Todos" ? ordered : ordered.filter((item) => item.status === statusFilter);
    const searched = searchTerm
      ? filtered.filter((item) =>
          `${item.codigo} ${item.descricao} ${item.responsavel} ${item.status}`
            .toLowerCase()
            .includes(searchTerm.toLowerCase())
        )
      : filtered;
    return [...searched].sort((a, b) => (a.previsao_conclusao || "").localeCompare(b.previsao_conclusao || ""));
  }, [data, statusFilter, responsavelMap, searchTerm]);

  const leadRows = useMemo(() => {
    return (data || [])
      .filter((item) => item.status === "Feito")
      .map((item, index) => {
        const startRef = item.created_at || (item.data_inicio ? `${item.data_inicio}T${item.hora_inicio || "00:00"}` : "");
        const endRef = item.finished_at || item.updated_at;
        const start = new Date(startRef);
        const end = new Date(endRef);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null;
        const leadDays = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
        return {
          id: item.id,
          codigo: formatActivityCode(index + 1),
          descricao: item.titulo,
          responsavel: item.responsavel || "Sem responsavel",
          inicio: start,
          fim: end,
          leadDays
        };
      })
      .filter(Boolean) as Array<{
      id: string;
      codigo: string;
      descricao: string;
      responsavel: string;
      inicio: Date;
      fim: Date;
      leadDays: number;
    }>;
  }, [data]);

  const leadResponsaveis = useMemo(
    () => ["Todos", ...Array.from(new Set(leadRows.map((item) => item.responsavel))).sort((a, b) => a.localeCompare(b))],
    [leadRows]
  );

  const filteredLeadRows = useMemo(() => {
    return leadRows
      .filter((item) => (leadResponsavelFilter === "Todos" ? true : item.responsavel === leadResponsavelFilter))
      .filter((item) =>
        leadActivityFilter
          ? `${item.codigo} ${item.descricao}`.toLowerCase().includes(leadActivityFilter.toLowerCase())
          : true
      )
      .sort((a, b) => b.leadDays - a.leadDays);
  }, [leadRows, leadResponsavelFilter, leadActivityFilter]);

  const leadRanking = useMemo(() => {
    const grouped = filteredLeadRows.reduce<Record<string, { total: number; count: number }>>((acc, item) => {
      if (!acc[item.responsavel]) acc[item.responsavel] = { total: 0, count: 0 };
      acc[item.responsavel].total += item.leadDays;
      acc[item.responsavel].count += 1;
      return acc;
    }, {});
    return Object.entries(grouped)
      .map(([responsavel, value]) => ({
        responsavel,
        media: value.total / value.count,
        qtd: value.count
      }))
      .sort((a, b) => a.media - b.media);
  }, [filteredLeadRows]);

  const handleDelete = (id: number) => {
    if (!canDelete) return;
    setDeleteTargetId(id);
  };

  const confirmDelete = () => {
    if (deleteTargetId === null) return;
    removeAtividade(String(deleteTargetId));
    setDeleteTargetId(null);
  };

  const openCreateModal = () => {
    if (!canEdit) return;
    setEditingId(null);
    setForm({
      descricao: "",
      prioridade: "Media",
      data_inicio: "",
      hora_inicio: "08:00",
      previsao_conclusao: "",
      responsavel: ""
    });
    setIsModalOpen(true);
  };

  const openEditModal = (id: number) => {
    if (!canEdit) return;
    const target = (data || []).find((item) => Number(item.id) === id);
    if (!target) return;
    setEditingId(id);
    setForm({
      descricao: target.titulo,
      prioridade: (target as any).prioridade || "Media",
      data_inicio: target.data_inicio,
      hora_inicio: target.hora_inicio,
      previsao_conclusao: target.previsao_conclusao,
      responsavel: target.responsavel
    });
    setIsModalOpen(true);
  };

  const flowStatus = (current: string) => {
    const order = ["A fazer", "Fazendo", "Pausado", "Atrasado", "Feito"];
    const idx = order.indexOf(current);
    if (idx === -1 || idx === order.length - 1) return current;
    return order[idx + 1];
  };

  const handleAdvance = (id: string, current: string) => {
    if (!canEdit) return;
    const next = flowStatus(current);
    if (next !== current) {
      updateAtividade(id, { status: next });
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canEdit) return;
    if (!form.descricao.trim()) return;

    if (editingId !== null) {
      updateAtividade(String(editingId), {
        titulo: form.descricao,
        prioridade: form.prioridade,
        data_inicio: form.data_inicio,
        hora_inicio: form.hora_inicio,
        previsao_conclusao: form.previsao_conclusao,
        responsavel: form.responsavel
      });
    } else {
      addAtividade({
        titulo: form.descricao,
        status: "A fazer",
        prioridade: form.prioridade,
        responsavel: form.responsavel || "Sem responsavel",
        data_inicio: form.data_inicio,
        hora_inicio: form.hora_inicio,
        previsao_conclusao: form.previsao_conclusao
      });
    }

    setIsModalOpen(false);
    setEditingId(null);
  };

  if (!permissions?.viewRelatorio) {
    return (
      <div className="placeholder-card">
        <h2>Acesso restrito</h2>
        <p>Seu perfil nao possui acesso a este modulo.</p>
      </div>
    );
  }

  return (
    <div className="report-page">
      <header className="kanban-header">
        <h1>Relatorio de Atividades</h1>
        <div className="report-header-actions">
          <label className="report-filter">
            <span>Buscar</span>
            <input
              type="text"
              placeholder="Atividade, responsável ou código"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </label>
          <label className="report-filter">
            <span>Status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="Todos">Todos</option>
              <option value="A fazer">A fazer</option>
              <option value="Fazendo">Fazendo</option>
              <option value="Pausado">Pausado</option>
              <option value="Atrasado">Atrasado</option>
              <option value="Feito">Feito</option>
            </select>
          </label>
          <button className="btn-secondary" type="button" onClick={() => exportXlsx(sorted)}>
            Exportar XLSX
          </button>
          <button className="btn-secondary" type="button" onClick={() => exportPdf(sorted)}>
            Exportar PDF
          </button>
          {canEdit ? (
            <button className="btn-primary" type="button" onClick={openCreateModal}>
              <span>+</span> Nova Atividade
            </button>
          ) : null}
        </div>
      </header>

      <div className="report-list">
        <section className="leadtime-section">
          <div className="leadtime-section-header">
            <h2>Lead Time</h2>
            <div className="leadtime-filters">
              <label className="report-filter">
                <span>Responsável</span>
                <select value={leadResponsavelFilter} onChange={(event) => setLeadResponsavelFilter(event.target.value)}>
                  {leadResponsaveis.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="report-filter">
                <span>Atividade</span>
                <input
                  type="text"
                  placeholder="Código ou descrição"
                  value={leadActivityFilter}
                  onChange={(event) => setLeadActivityFilter(event.target.value)}
                />
              </label>
            </div>
          </div>
          <div className="leadtime-grid">
            <div className="leadtime-panel">
              <h3>Ranking por Responsável</h3>
              <div className="leadtime-table">
                {leadRanking.map((row) => (
                  <div key={row.responsavel} className="leadtime-row">
                    <span>{row.responsavel}</span>
                    <strong>{row.media.toFixed(1)} dias</strong>
                    <span>{row.qtd} atividades</span>
                  </div>
                ))}
                {leadRanking.length === 0 ? <p className="critical-empty">Sem atividades concluídas no filtro.</p> : null}
              </div>
            </div>
            <div className="leadtime-panel">
              <h3>Lead Time por Atividade</h3>
              <div className="leadtime-table">
                {filteredLeadRows.map((row) => (
                  <div key={row.id} className="leadtime-row">
                    <span>{row.codigo} - {row.descricao}</span>
                    <strong>{row.leadDays.toFixed(1)} dias</strong>
                    <span>{row.responsavel}</span>
                  </div>
                ))}
                {filteredLeadRows.length === 0 ? <p className="critical-empty">Sem atividades concluídas no filtro.</p> : null}
              </div>
            </div>
          </div>
        </section>

        {sorted.map((item) => {
          const color = STATUS_COLORS[item.status] || "#38bdf8";
          const isLate = item.status === "Atrasado";
          const isDone = item.status === "Feito";
          return (
            <div
              key={item.id}
              className="report-card"
              style={{
                borderColor: `${color}70`,
                boxShadow: `0 0 16px ${color}25`
              }}
            >
              <div className="report-card-main">
                <h3
                  className={`${isLate ? "report-title-late" : ""} ${isDone ? "report-title-done" : ""}`}
                  style={{ color: isLate ? "#ff1a1a" : isDone ? "#00ff85" : "#e2e8f0" }}
                >
                  <span className="report-code">{item.codigo}</span> {item.descricao}
                </h3>
                <div className="report-meta">
                  <span>Resp: {item.responsavel}</span>
                  <span>Data: {item.data_inicio || "--/--/----"}</span>
                  <span>Hora: {item.hora_inicio}</span>
                  <span>Prev: {item.previsao_conclusao || "--/--/----"}</span>
                  <span className={`report-priority ${item.prioridade.toLowerCase()}`}>{item.prioridade}</span>
                  {item.status !== "Feito" ? (
                    <span className="report-deadline">
                      Prazo: {item.previsao_conclusao ? daysLabel(item.previsao_conclusao) : "--"}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="report-actions">
                <div className="report-photo-tall">
                  {item.responsavelFoto ? (
                    <img src={item.responsavelFoto} alt={item.responsavel} />
                  ) : (
                    <span>{item.responsavel.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
                <span className="report-badge" style={{ color, borderColor: `${color}70` }}>
                  {item.status}
                </span>
                {canEdit ? (
                  <button
                    className="icon-button"
                    type="button"
                    title="Avancar status"
                    onClick={() => handleAdvance(item.id, item.status)}
                  >
                    →
                  </button>
                ) : null}
                {canEdit ? (
                  <button className="icon-button" type="button" title="Editar" onClick={() => openEditModal(Number(item.id))}>
                    Editar
                  </button>
                ) : null}
                {canDelete ? (
                  <button className="icon-button danger" type="button" title="Excluir" onClick={() => handleDelete(Number(item.id))}>
                    Excluir
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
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
              <strong>
                {(data || []).find((item) => Number(item.id) === deleteTargetId)?.titulo || "esta atividade"}
              </strong>
              ?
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
              <h2>{editingId !== null ? "Editar Atividade" : "Nova Atividade"}</h2>
              <button type="button" className="modal-close" onClick={() => setIsModalOpen(false)}>
                X
              </button>
            </div>
            <form className="modal-form" onSubmit={handleSubmit}>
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
                {editingId !== null ? "Salvar alteracoes" : "Criar atividade"}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function daysLabel(dateStr: string) {
  const today = new Date();
  const due = new Date(dateStr + "T00:00:00");
  const diff = Math.ceil((due.getTime() - today.setHours(0, 0, 0, 0)) / (1000 * 60 * 60 * 24));
  if (diff > 0) return `${diff} dias restantes`;
  if (diff === 0) return "vence hoje";
  return `${Math.abs(diff)} dias atrasado`;
}

function formatActivityCode(index: number) {
  return `ATV-${String(index).padStart(2, "0")}`;
}

function exportXlsx(rows: Array<{ [key: string]: any }>) {
  const statusColors: Record<string, string> = {
    "A fazer": "F8FF3B",
    "Fazendo": "C43BFF",
    "Pausado": "FF3B7F",
    "Atrasado": "FF1A1A",
    "Feito": "00FF85"
  };

  const priorityColors: Record<string, string> = {
    Alta: "FF3B3B",
    Media: "FFD60A",
    Baixa: "00FF85"
  };

  const header = ["Codigo", "Atividade", "Status", "Prioridade", "Responsavel", "Data", "Hora", "Previsto", "Prazo"];
  const body = rows.map((row) => [
    row.codigo,
    row.descricao,
    row.status,
    row.prioridade,
    row.responsavel,
    row.data_inicio || "--/--/----",
    row.hora_inicio || "--:--",
    row.previsao_conclusao || "--/--/----",
    row.previsao_conclusao ? daysLabel(row.previsao_conclusao) : "--"
  ]);

  const worksheet = utils.aoa_to_sheet([header, ...body]);
  const workbook = utils.book_new();

  worksheet["!cols"] = [
    { wch: 8 },
    { wch: 26 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 12 },
    { wch: 8 },
    { wch: 12 },
    { wch: 16 }
  ];

  const headerStyle = {
    font: { bold: true, color: { rgb: "0F2056" } },
    fill: { fgColor: { rgb: "DFECFF" } },
    alignment: { vertical: "center", horizontal: "left" }
  };

  const rowStyleLight = {
    font: { color: { rgb: "0F2056" } },
    fill: { fgColor: { rgb: "FFFFFF" } },
    alignment: { vertical: "center", horizontal: "left" }
  };

  const rowStyleBlue = {
    font: { color: { rgb: "0F2056" } },
    fill: { fgColor: { rgb: "EBF3FF" } },
    alignment: { vertical: "center", horizontal: "left" }
  };

  header.forEach((_, col) => {
    const cell = utils.encode_cell({ r: 0, c: col });
    if (worksheet[cell]) worksheet[cell].s = headerStyle;
  });

  body.forEach((row, rowIndex) => {
    const style = rowIndex % 2 === 0 ? rowStyleBlue : rowStyleLight;
    row.forEach((_, colIndex) => {
      const cell = utils.encode_cell({ r: rowIndex + 1, c: colIndex });
      if (!worksheet[cell]) return;
      worksheet[cell].s = style;
    });

    const statusCell = utils.encode_cell({ r: rowIndex + 1, c: 2 });
    const status = String(row[2]);
    const statusColor = statusColors[status] || "0F2056";
    if (worksheet[statusCell]) {
      worksheet[statusCell].s = {
        ...style,
        font: { color: { rgb: "0F2056" }, bold: true },
        border: {
          top: { style: "thin", color: { rgb: statusColor } },
          bottom: { style: "thin", color: { rgb: statusColor } },
          left: { style: "thin", color: { rgb: statusColor } },
          right: { style: "thin", color: { rgb: statusColor } }
        }
      };
    }

    const prioCell = utils.encode_cell({ r: rowIndex + 1, c: 3 });
    const prio = String(row[3]);
    const prioColor = priorityColors[prio] || "0F2056";
    if (worksheet[prioCell]) {
      worksheet[prioCell].s = {
        ...style,
        font: { color: { rgb: "0F2056" }, bold: true },
        border: {
          top: { style: "thin", color: { rgb: prioColor } },
          bottom: { style: "thin", color: { rgb: prioColor } },
          left: { style: "thin", color: { rgb: prioColor } },
          right: { style: "thin", color: { rgb: prioColor } }
        }
      };
    }
  });

  utils.book_append_sheet(workbook, worksheet, "Relatorio");
  writeFile(workbook, "relatorio_atividades.xlsx");
}

function exportPdfOld(rows: Array<{ [key: string]: any }>) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;

  const statusColors: Record<string, [number, number, number]> = {
    "A fazer": [248, 255, 59],
    "Fazendo": [196, 59, 255],
    "Pausado": [255, 59, 127],
    "Atrasado": [255, 26, 26],
    "Feito": [0, 255, 133]
  };

  const priorityColors: Record<string, [number, number, number]> = {
    Alta: [239, 68, 68],
    Media: [250, 204, 21],
    Baixa: [34, 197, 94]
  };

  const counts = rows.reduce(
    (acc, row) => {
      acc.total += 1;
      acc.status[row.status] = (acc.status[row.status] || 0) + 1;
      return acc;
    },
    { total: 0, status: {} as Record<string, number> }
  );

  const drawHeader = () => {
    doc.setFillColor(11, 18, 32);
    doc.rect(0, 0, pageWidth, 26, "F");
    doc.setFillColor(0, 255, 133);
    doc.circle(16, 13, 5, "F");
    doc.setTextColor(11, 18, 32);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("K", 14.8, 15.5);
    doc.setTextColor(226, 232, 240);
    doc.setFontSize(14);
    doc.text("Relatório Executivo de Atividades", 28, 15);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")}`, 28, 21);
  };

  const drawSummary = (y: number) => {
    const cardWidth = (pageWidth - 28) / 5;
    const cardHeight = 18;
    const cards = [
      { label: "Total", value: String(counts.total), color: [59, 130, 246] as [number, number, number] },
      { label: "A fazer", value: String(counts.status["A fazer"] || 0), color: statusColors["A fazer"] },
      { label: "Fazendo", value: String(counts.status["Fazendo"] || 0), color: statusColors["Fazendo"] },
      { label: "Atrasadas", value: String(counts.status["Atrasado"] || 0), color: statusColors["Atrasado"] },
      { label: "Concluídas", value: String(counts.status["Feito"] || 0), color: statusColors["Feito"] }
    ];

    cards.forEach((card, index) => {
      const x = 12 + index * cardWidth;
      doc.setFillColor(17, 24, 39);
      doc.roundedRect(x, y, cardWidth - 6, cardHeight, 3, 3, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(card.color[0], card.color[1], card.color[2]);
      doc.text(card.value, x + 5, y + 11);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(card.label, x + 5, y + 16);
    });
  };

  const drawTableHeader = (y: number) => {
    doc.setFillColor(17, 24, 39);
    doc.rect(12, y, pageWidth - 24, 9, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(226, 232, 240);
    doc.text("Código", 16, y + 6);
    doc.text("Atividade", 34, y + 6);
    doc.text("Status", 120, y + 6);
    doc.text("Prioridade", 150, y + 6);
    doc.text("Resp.", 182, y + 6);
    doc.text("Prev.", 220, y + 6);
  };

  const drawBadge = (x: number, y: number, text: string, color: [number, number, number]) => {
    doc.setFillColor(color[0], color[1], color[2]);
    doc.roundedRect(x, y - 5, 26, 6.5, 2, 2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(11, 18, 32);
    doc.text(text, x + 2.5, y);
  };

  const drawRow = (row: any, y: number, isAlt: boolean) => {
    if (isAlt) {
      doc.setFillColor(15, 23, 42);
      doc.rect(12, y - 6, pageWidth - 24, 9, "F");
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(226, 232, 240);
    doc.text(row.codigo, 16, y);
    doc.text(String(row.descricao).slice(0, 48), 34, y);

    const statusColor = statusColors[row.status] || [125, 211, 252];
    drawBadge(118, y, row.status, statusColor);

    const prioColor = priorityColors[row.prioridade] || [148, 163, 184];
    drawBadge(150, y, row.prioridade, prioColor);

    doc.setTextColor(226, 232, 240);
    doc.text(String(row.responsavel).slice(0, 16), 182, y);
    doc.text(String(row.previsao_conclusao || "--/--/----"), 220, y);
  };

  const clamp = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

  const drawHeaderExec = () => {
    doc.setFillColor(9, 16, 30);
    doc.rect(0, 0, pageWidth, 26, "F");
    doc.setFillColor(0, 255, 133);
    doc.circle(margin + 6, 13, 5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(10, 16, 30);
    doc.text("K", margin + 4.8, 15.5);
    doc.setTextColor(226, 232, 240);
    doc.setFontSize(15);
    doc.text("Relatorio Executivo de Atividades", margin + 16, 14.5);
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")}`, margin + 16, 20.5);
    doc.setDrawColor(0, 255, 133);
    doc.setLineWidth(0.4);
    doc.line(margin, 26, pageWidth - margin, 26);
  };

  const drawSummaryCards = (y: number) => {
    const cards = [
      { label: "Total", value: String(counts.total), color: [59, 130, 246] as [number, number, number] },
      { label: "A fazer", value: String(counts.status["A fazer"] || 0), color: statusColors["A fazer"] },
      { label: "Fazendo", value: String(counts.status["Fazendo"] || 0), color: statusColors["Fazendo"] },
      { label: "Pausado", value: String(counts.status["Pausado"] || 0), color: statusColors["Pausado"] },
      { label: "Atrasado", value: String(counts.status["Atrasado"] || 0), color: statusColors["Atrasado"] },
      { label: "Feito", value: String(counts.status["Feito"] || 0), color: statusColors["Feito"] }
    ];

    const columns = 3;
    const cardGap = 6;
    const cardWidth = (contentWidth - cardGap * (columns - 1)) / columns;
    const cardHeight = 18;

    cards.forEach((card, index) => {
      const row = Math.floor(index / columns);
      const col = index % columns;
      const x = margin + col * (cardWidth + cardGap);
      const cardY = y + row * (cardHeight + 6);

      doc.setFillColor(14, 22, 38);
      doc.roundedRect(x, cardY, cardWidth, cardHeight, 3, 3, "F");
      doc.setDrawColor(card.color[0], card.color[1], card.color[2]);
      doc.setLineWidth(0.4);
      doc.roundedRect(x, cardY, cardWidth, cardHeight, 3, 3, "S");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(card.color[0], card.color[1], card.color[2]);
      doc.text(card.value, x + 5, cardY + 11);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(card.label, x + 5, cardY + 15.5);
    });

    return y + cardHeight * 2 + 12;
  };

  const drawTableHeaderExec = (y: number) => {
    doc.setFillColor(14, 22, 38);
    doc.rect(margin, y, contentWidth, 8.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(226, 232, 240);
    doc.text("Codigo", margin + 3, y + 6);
    doc.text("Atividade", margin + 24, y + 6);
    doc.text("Status", margin + 100, y + 6);
    doc.text("Prioridade", margin + 128, y + 6);
    doc.text("Resp.", margin + 155, y + 6);
    doc.text("Inicio", margin + 186, y + 6);
    doc.text("Prev.", margin + 210, y + 6);
    doc.text("Prazo", margin + 234, y + 6);
  };

  const drawBadgeExec = (x: number, y: number, text: string, color: [number, number, number]) => {
    doc.setFillColor(14, 22, 38);
    doc.roundedRect(x, y - 5.2, 24, 6.4, 2, 2, "F");
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(0.4);
    doc.roundedRect(x, y - 5.2, 24, 6.4, 2, 2, "S");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(color[0], color[1], color[2]);
    doc.text(text, x + 2, y);
  };

  const drawRowExec = (row: any, y: number, isAlt: boolean) => {
    if (isAlt) {
      doc.setFillColor(11, 18, 32);
      doc.rect(margin, y - 6, contentWidth, 9.5, "F");
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(226, 232, 240);

    doc.text(String(row.codigo), margin + 3, y);
    doc.text(clamp(String(row.descricao), 28), margin + 24, y);

    const statusColor = statusColors[row.status] || [125, 211, 252];
    drawBadgeExec(margin + 96, y, row.status, statusColor);

    const prioColor = priorityColors[row.prioridade] || [148, 163, 184];
    drawBadgeExec(margin + 126, y, row.prioridade, prioColor);

    doc.setTextColor(226, 232, 240);
    doc.text(clamp(String(row.responsavel), 14), margin + 155, y);
    doc.text(String(row.data_inicio || "--/--/----"), margin + 186, y);
    doc.text(String(row.previsao_conclusao || "--/--/----"), margin + 210, y);
    const prazo = row.previsao_conclusao ? daysLabel(row.previsao_conclusao) : "--";
    doc.text(clamp(prazo, 16), margin + 234, y);
  };

  drawHeaderExec();
  let y = 32;
  y = drawSummaryCards(y);
  drawTableHeaderExec(y);
  y += 10;

  rows.forEach((row, index) => {
    if (y > pageHeight - 14) {
      doc.addPage();
      drawHeaderExec();
      y = 32;
      drawTableHeaderExec(y);
      y += 10;
    }
    drawRowExec(row, y, index % 2 === 0);
    y += 9.5;
  });

  doc.save("relatorio_atividades.pdf");
}

function exportPdf(rows: Array<{ [key: string]: any }>) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;

  const statusColors: Record<string, [number, number, number]> = {
    "A fazer": [248, 255, 59],
    "Fazendo": [196, 59, 255],
    "Pausado": [255, 59, 127],
    "Atrasado": [255, 26, 26],
    "Feito": [0, 255, 133]
  };

  const priorityColors: Record<string, [number, number, number]> = {
    Alta: [255, 59, 59],
    Media: [255, 214, 10],
    Baixa: [0, 255, 133]
  };

  const counts = rows.reduce(
    (acc, row) => {
      acc.total += 1;
      acc.status[row.status] = (acc.status[row.status] || 0) + 1;
      return acc;
    },
    { total: 0, status: {} as Record<string, number> }
  );

  const clamp = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}...` : value);
  const textPrimary: [number, number, number] = [15, 32, 86];
  const textMuted: [number, number, number] = [24, 58, 122];

  const drawHeader = () => {
    doc.setFillColor(230, 240, 255);
    doc.rect(0, 0, pageWidth, 22, "F");
    doc.setDrawColor(120, 160, 230);
    doc.setLineWidth(0.4);
    doc.line(margin, 22, pageWidth - margin, 22);

    doc.setFillColor(0, 255, 133);
    doc.circle(margin + 6, 11, 5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(textPrimary[0], textPrimary[1], textPrimary[2]);
    doc.text("K", margin + 4.8, 13.2);

    doc.setTextColor(textPrimary[0], textPrimary[1], textPrimary[2]);
    doc.setFontSize(14);
    doc.text("Relatorio Executivo de Atividades", margin + 16, 12.2);
    doc.setFontSize(8.5);
    doc.setTextColor(textMuted[0], textMuted[1], textMuted[2]);
    doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")}`, margin + 16, 17.2);
  };

  const drawSummaryCards = (y: number) => {
    const cards = [
      { label: "Total", value: String(counts.total), color: [59, 130, 246] as [number, number, number] },
      { label: "A fazer", value: String(counts.status["A fazer"] || 0), color: statusColors["A fazer"] },
      { label: "Fazendo", value: String(counts.status["Fazendo"] || 0), color: statusColors["Fazendo"] },
      { label: "Pausado", value: String(counts.status["Pausado"] || 0), color: statusColors["Pausado"] },
      { label: "Atrasado", value: String(counts.status["Atrasado"] || 0), color: statusColors["Atrasado"] },
      { label: "Feito", value: String(counts.status["Feito"] || 0), color: statusColors["Feito"] }
    ];

    const columns = 3;
    const cardGap = 6;
    const cardWidth = (contentWidth - cardGap * (columns - 1)) / columns;
    const cardHeight = 16;

    cards.forEach((card, index) => {
      const row = Math.floor(index / columns);
      const col = index % columns;
      const x = margin + col * (cardWidth + cardGap);
      const cardY = y + row * (cardHeight + 6);

      doc.setDrawColor(card.color[0], card.color[1], card.color[2]);
      doc.setLineWidth(0.6);
      doc.roundedRect(x, cardY, cardWidth, cardHeight, 3, 3, "S");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(textPrimary[0], textPrimary[1], textPrimary[2]);
      doc.text(card.value, x + 5, cardY + 10);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(textPrimary[0], textPrimary[1], textPrimary[2]);
      doc.text(card.label, x + 5, cardY + 14);
    });

    return y + cardHeight * 2 + 12;
  };

  const drawTableHeader = (y: number) => {
    doc.setFillColor(223, 236, 255);
    doc.rect(margin, y, contentWidth, 8.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(textPrimary[0], textPrimary[1], textPrimary[2]);
    doc.text("Codigo", margin + 3, y + 6);
    doc.text("Atividade", margin + 24, y + 6);
    doc.text("Status", margin + 100, y + 6);
    doc.text("Prioridade", margin + 128, y + 6);
    doc.text("Resp.", margin + 155, y + 6);
    doc.text("Inicio", margin + 186, y + 6);
    doc.text("Prev.", margin + 210, y + 6);
    doc.text("Prazo", margin + 234, y + 6);
  };

  const drawBadge = (x: number, y: number, text: string, color: [number, number, number]) => {
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(0.6);
    doc.roundedRect(x, y - 5.1, 24, 6.2, 2, 2, "S");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(textPrimary[0], textPrimary[1], textPrimary[2]);
    doc.text(text, x + 2, y);
  };

  const drawRow = (row: any, y: number, isAlt: boolean) => {
    if (isAlt) {
      doc.setFillColor(235, 243, 255);
      doc.rect(margin, y - 6, contentWidth, 9.5, "F");
    } else {
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, y - 6, contentWidth, 9.5, "F");
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(textPrimary[0], textPrimary[1], textPrimary[2]);

    doc.text(String(row.codigo), margin + 3, y);
    doc.text(clamp(String(row.descricao), 28), margin + 24, y);

    const statusColor = statusColors[row.status] || [59, 130, 246];
    drawBadge(margin + 96, y, row.status, statusColor);

    const prioColor = priorityColors[row.prioridade] || [59, 130, 246];
    drawBadge(margin + 126, y, row.prioridade, prioColor);

    doc.text(clamp(String(row.responsavel), 14), margin + 155, y);
    doc.text(String(row.data_inicio || "--/--/----"), margin + 186, y);
    doc.text(String(row.previsao_conclusao || "--/--/----"), margin + 210, y);
    const prazo = row.previsao_conclusao ? daysLabel(row.previsao_conclusao) : "--";
    doc.text(clamp(prazo, 16), margin + 234, y);
  };

  drawHeader();
  let y = 28;
  y = drawSummaryCards(y);
  drawTableHeader(y);
  y += 10;

  rows.forEach((row, index) => {
    if (y > pageHeight - 14) {
      doc.addPage();
      drawHeader();
      y = 28;
      drawTableHeader(y);
      y += 10;
    }
    drawRow(row, y, index % 2 === 0);
    y += 9.5;
  });

  doc.save("relatorio_atividades.pdf");
}

