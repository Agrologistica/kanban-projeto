import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAtividades, useAuditLog } from "@/hooks/useAtividades";
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { cn } from "@/lib/utils";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday, startOfWeek, endOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";

const STATUS_COLORS: Record<string, string> = {
  "A fazer": "#f8ff3b",
  "Fazendo": "#c43bff",
  "Pausado": "#ff3b7f",
  "Atrasado": "#ff1a1a",
  "Feito": "#00ff85"
};

const STATUSES = ["A fazer", "Fazendo", "Pausado", "Atrasado", "Feito"];

export default function DashboardPage() {
  const { data: atividades } = useAtividades();
  const { logs } = useAuditLog();
  const navigate = useNavigate();
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [pieMonth, setPieMonth] = useState<number | "all">(now.getMonth());
  const [pieYear, setPieYear] = useState<number | "all">(now.getFullYear());

  const barData = useMemo(() => {
    return STATUSES.map((s) => ({
      name: s,
      total: (atividades || []).filter((a) => a.status === s).length
    }));
  }, [atividades]);

  const statusDeadlines = useMemo(() => {
    const map: Record<string, string> = {};
    STATUSES.forEach((status) => {
      if (status === "Feito") {
        map[status] = "";
        return;
      }
      const items = (atividades || []).filter((a) => a.status === status && a.previsao_conclusao);
      if (!items.length) {
        map[status] = "Sem prazo";
        return;
      }
      const diffs = items.map((a) => daysDiff(a.previsao_conclusao));
      const minDiff = Math.min(...diffs);
      map[status] = daysLabel(minDiff);
    });
    return map;
  }, [atividades]);

  const pieYearOptions = useMemo(() => {
    const years = new Set<number>();
    years.add(now.getFullYear());
    (atividades || []).forEach((a) => {
      const updated = new Date(a.updated_at);
      if (!Number.isNaN(updated.getTime())) years.add(updated.getFullYear());
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [atividades, now]);

  const pieData = useMemo(() => {
    const filtered = (atividades || []).filter((a) => {
      const updated = new Date(a.updated_at);
      if (Number.isNaN(updated.getTime())) return false;
      const okYear = pieYear === "all" ? true : updated.getFullYear() === pieYear;
      const okMonth = pieMonth === "all" ? true : updated.getMonth() === pieMonth;
      return okYear && okMonth;
    });
    return STATUSES.map((status) => ({
      name: status,
      value: filtered.filter((a) => a.status === status).length
    }));
  }, [atividades, pieMonth, pieYear]);

  const viewDate = new Date(selectedYear, selectedMonth, 1);
  const monthStart = startOfMonth(viewDate);
  const monthEnd = endOfMonth(viewDate);
  const calStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const calDays = eachDayOfInterval({ start: calStart, end: calEnd });

  const dayMap = useMemo(() => {
    const map: Record<string, { count: number; hasLate: boolean; color: string }> = {};
    (atividades || []).forEach((a) => {
      [a.data_inicio, a.previsao_conclusao].forEach((d) => {
        if (!map[d]) map[d] = { count: 0, hasLate: false, color: STATUS_COLORS[a.status] || "#38bdf8" };
        map[d].count++;
        if (a.status === "Atrasado") {
          map[d].hasLate = true;
          map[d].color = STATUS_COLORS["Atrasado"];
        } else if (!map[d].hasLate) {
          map[d].color = STATUS_COLORS[a.status] || map[d].color;
        }
      });
    });
    return map;
  }, [atividades]);

  const weekDays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const critical = useMemo(() => {
    return (atividades || [])
      .filter((a) => a.status === "Atrasado" && a.previsao_conclusao)
      .map((a) => ({
        ...a,
        diff: daysDiff(a.previsao_conclusao)
      }))
      .sort((a, b) => a.diff - b.diff)
      .slice(0, 3);
  }, [atividades]);

  const leadTimeData = useMemo(() => {
    const finished = (atividades || []).filter((a) => a.status === "Feito");
    const detailed = finished
      .map((a) => {
        const startRef = a.created_at || (a.data_inicio ? `${a.data_inicio}T${a.hora_inicio || "00:00"}` : "");
        const endRef = a.finished_at || a.updated_at;
        const start = new Date(startRef);
        const end = new Date(endRef);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null;
        const days = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
        return { ...a, leadDays: days };
      })
      .filter(Boolean) as Array<{ responsavel: string; leadDays: number }>;

    const avgDays = detailed.length ? detailed.reduce((acc, item) => acc + item.leadDays, 0) / detailed.length : 0;
    const byResponsavel = Object.entries(
      detailed.reduce<Record<string, { total: number; count: number }>>((acc, item) => {
        const key = item.responsavel || "Sem responsavel";
        if (!acc[key]) acc[key] = { total: 0, count: 0 };
        acc[key].total += item.leadDays;
        acc[key].count += 1;
        return acc;
      }, {})
    ).map(([name, values]) => ({
      name,
      avg: values.total / values.count,
      count: values.count
    }));
    const sorted = [...byResponsavel].sort((a, b) => a.avg - b.avg);
    return {
      avgDays,
      best: sorted[0] || null,
      worst: sorted[sorted.length - 1] || null
    };
  }, [atividades]);

  return (
    <div className="space-y-8">
      <h1 className="font-display text-2xl font-bold">Dashboard-Kanban Sistema Logístico</h1>

      <div className="grid status-grid gap-3">
        {STATUSES.map((s) => {
          const count = (atividades || []).filter((a) => a.status === s).length;
          const isLate = s === "Atrasado" && count > 0;
          return (
            <div
              key={s}
              className={cn(
                "rounded-xl border bg-card text-center transition-all duration-300 ease-out status-card",
                "hover:scale-105 hover:-translate-y-1 cursor-default",
                isLate && "animate-pulse-late"
              )}
              style={{
                borderColor: STATUS_COLORS[s],
                boxShadow: `0 0 8px ${STATUS_COLORS[s]}55, 0 0 20px ${STATUS_COLORS[s]}25`
              }}
            >
              <p className="text-2xl font-bold font-display" style={{ color: STATUS_COLORS[s] }}>
                {count}
              </p>
              <p className="text-xs text-muted-foreground mt-1">{s}</p>
              {statusDeadlines[s] ? <p className="status-deadline">{statusDeadlines[s]}</p> : null}
            </div>
          );
        })}
      </div>

      <div className="leadtime-kpis">
        <div className="leadtime-card">
          <span>Lead Time Médio (Feito)</span>
          <strong>{leadTimeData.avgDays ? `${leadTimeData.avgDays.toFixed(1)} dias` : "--"}</strong>
        </div>
        <div className="leadtime-card">
          <span>Mais Rápido</span>
          <strong>
            {leadTimeData.best ? `${leadTimeData.best.name} (${leadTimeData.best.avg.toFixed(1)}d)` : "--"}
          </strong>
        </div>
        <div className="leadtime-card">
          <span>Mais Lento</span>
          <strong>
            {leadTimeData.worst ? `${leadTimeData.worst.name} (${leadTimeData.worst.avg.toFixed(1)}d)` : "--"}
          </strong>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 chart-grid">
        <div
          className="rounded-xl border bg-card p-5 chart-card"
          style={{
            borderColor: "hsl(160, 100%, 50%, 0.4)",
            boxShadow: "0 0 18px hsl(160, 100%, 50%, 0.25), inset 0 1px 0 hsl(160, 100%, 50%, 0.1)"
          }}
        >
          <h2 className="font-display text-lg font-semibold mb-4">Atividades por Status</h2>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={barData} barCategoryGap={24} margin={{ top: 18, right: 20, left: 8, bottom: 8 }}>
                    <XAxis
                      dataKey="name"
                      tick={renderAxisTick}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      tickMargin={8}
                    />
                    <Tooltip
                      cursor={{ fill: "transparent" }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null;
                        const color = STATUS_COLORS[label] || "#7dd3fc";
                        const value = payload[0].value ?? 0;
                        return (
                          <div
                            style={{
                              background: "#0b1220",
                              border: "1px solid #1f2a44",
                              borderRadius: 10,
                              padding: "8px 10px",
                              boxShadow: "0 0 12px rgba(0,0,0,0.35)",
                              color: "#e2e8f0"
                            }}
                          >
                            <div style={{ color, fontWeight: 700 }}>{label}</div>
                            <div style={{ color, fontWeight: 600 }}>total: {value}</div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="total"
                      radius={[12, 12, 0, 0]}
                      background={false}
                      activeBar={false}
                      className="neon-bar"
                      label={renderBarLabel}
                    >
                      {barData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={STATUS_COLORS[entry.name]}
                          stroke={STATUS_COLORS[entry.name]}
                          strokeWidth={3}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
        </div>

        <div
          className="rounded-xl border bg-card p-5 chart-card"
          style={{
            borderColor: "hsl(280, 100%, 65%, 0.4)",
            boxShadow: "0 0 18px hsl(280, 100%, 65%, 0.25), inset 0 1px 0 hsl(280, 100%, 65%, 0.1)"
          }}
        >
          <div className="chart-header-filters">
            <h2 className="font-display text-lg font-semibold">Status por Periodo</h2>
            <div className="calendar-filters">
              <label className="calendar-filter">
                <span>Mês</span>
                <select
                  value={String(pieMonth)}
                  onChange={(event) => {
                    const value = event.target.value;
                    setPieMonth(value === "all" ? "all" : Number(value));
                  }}
                >
                  <option value="all">Todos</option>
                  {Array.from({ length: 12 }).map((_, index) => (
                    <option key={index} value={index}>
                      {format(new Date(2026, index, 1), "MMMM", { locale: ptBR })}
                    </option>
                  ))}
                </select>
              </label>
              <label className="calendar-filter">
                <span>Ano</span>
                <select
                  value={String(pieYear)}
                  onChange={(event) => {
                    const value = event.target.value;
                    setPieYear(value === "all" ? "all" : Number(value));
                  }}
                >
                  <option value="all">Todos</option>
                  {pieYearOptions.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={90}
                dataKey="value"
                paddingAngle={4}
                label={({ name, value }) => (Number(value) > 0 ? `${name}: ${value}` : "")}
                labelLine={false}
              >
                {pieData.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={STATUS_COLORS[entry.name] || "#38bdf8"}
                    stroke={STATUS_COLORS[entry.name] || "#38bdf8"}
                    strokeWidth={2}
                  />
                ))}
              </Pie>
              <Tooltip
                cursor={false}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const color = payload[0].color || "#7dd3fc";
                  const label = payload[0].name || "";
                  const value = payload[0].value ?? 0;
                  return (
                    <div
                      style={{
                        background: "#0b1220",
                        border: "1px solid #1f2a44",
                        borderRadius: 10,
                        padding: "8px 10px",
                        boxShadow: "0 0 12px rgba(0,0,0,0.35)",
                        color: "#e2e8f0"
                      }}
                    >
                      <div style={{ color, fontWeight: 700 }}>{label}</div>
                      <div style={{ color, fontWeight: 600 }}>total: {value}</div>
                    </div>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex justify-center gap-6 text-xs text-muted-foreground" style={{ flexWrap: "wrap" }}>
            {STATUSES.map((status) => (
              <span key={status} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLORS[status] }} />
                {status}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 chart-grid">
        <div className="rounded-xl border bg-card p-5 chart-card">
          <h2 className="font-display text-lg font-semibold mb-4">Atividades Críticas</h2>
          <div className="critical-list">
            {critical.length ? (
              critical.slice(0, 10).map((item) => (
                <div key={item.id} className="critical-item">
                  <div>
                    <strong>{item.titulo}</strong>
                    <span>{item.responsavel}</span>
                  </div>
                  <span className="critical-days">{daysLabel(item.diff)}</span>
                </div>
              ))
            ) : (
              <div className="critical-empty">Nenhuma atividade atrasada.</div>
            )}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-5 chart-card">
          <h2 className="font-display text-lg font-semibold mb-4">Histórico Rápido</h2>
          <div className="audit-list">
            {(logs || []).slice(0, 10).map((log) => (
              <div key={log.id} className="audit-item">
                <div>
                  <strong>{log.titulo}</strong>
                  <span>{log.action}</span>
                </div>
                <span className="audit-time">{log.timestamp}</span>
              </div>
            ))}
            {(!logs || logs.length === 0) ? <div className="critical-empty">Sem movimentações.</div> : null}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="calendar-header">
          <h2 className="font-display text-lg font-semibold">
            Calendário — {format(viewDate, "yyyy", { locale: ptBR })}
          </h2>
          <div className="calendar-filters">
            <label className="calendar-filter">
              <span>Mês</span>
              <select value={selectedMonth} onChange={(event) => setSelectedMonth(Number(event.target.value))}>
                {Array.from({ length: 12 }).map((_, index) => (
                  <option key={index} value={index}>
                    {format(new Date(selectedYear, index, 1), "MMMM", { locale: ptBR })}
                  </option>
                ))}
              </select>
            </label>
            <label className="calendar-filter">
              <span>Ano</span>
              <select value={selectedYear} onChange={(event) => setSelectedYear(Number(event.target.value))}>
                {[selectedYear - 1, selectedYear, selectedYear + 1].map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 calendar-grid">
          {weekDays.map((d) => (
            <div key={d} className="py-2 text-center text-xs font-medium text-muted-foreground">
              {d}
            </div>
          ))}
          {calDays.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const info = dayMap[key];
            const inMonth = isSameMonth(day, now);
            const today = isToday(day);

            return (
              <button
                key={key}
                onClick={() => (info?.count ? navigate(`/relatorio?date=${key}`) : null)}
                className={cn(
                  "calendar-day",
                  !inMonth && "calendar-day-muted",
                  inMonth && "calendar-day-in-month",
                  today && "calendar-day-today",
                  info?.count && "calendar-day-clickable",
                  info?.hasLate && "calendar-day-late"
                )}
              >
                {format(day, "d")}
                {info?.count && inMonth ? (
                  <span
                    className="calendar-marker"
                    style={{ background: info.color, boxShadow: `0 0 10px ${info.color}` }}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function daysDiff(dateStr: string) {
  const today = new Date();
  const due = new Date(dateStr + "T00:00:00");
  return Math.ceil((due.getTime() - today.setHours(0, 0, 0, 0)) / (1000 * 60 * 60 * 24));
}

function daysLabel(diff: number) {
  if (diff > 0) return `${diff} dias restantes`;
  if (diff === 0) return "vence hoje";
  return `${Math.abs(diff)} dias atrasado`;
}

function renderAxisTick({ x, y, payload }: { x: number; y: number; payload: { value: string } }) {
  const color = "#7dd3fc";
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={12}
        textAnchor="middle"
        fill={color}
        fontSize={12}
        fontWeight={700}
        style={{ textShadow: "none" }}
      >
        {payload.value}
      </text>
    </g>
  );
}

function renderBarLabel(props: any) {
  const { x, y, width, value, fill } = props;
  if (!value || Number(value) <= 0) return null;
  const radius = Math.max(8, Math.min(13, width / 2 - 2));
  const cx = x + width / 2;
  const cy = y + radius + 3;
  return (
    <g>
      <circle cx={cx} cy={cy} r={radius} fill="#0b1220" stroke={fill || "#e2e8f0"} strokeWidth={1.4} />
      <text x={cx} y={cy + 4.5} fill={fill || "#e2e8f0"} textAnchor="middle" fontSize={13} fontWeight={800}>
        {value}
      </text>
    </g>
  );
}



