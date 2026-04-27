import { useEffect, useMemo, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from "recharts";
import { listCompanies, listUsers, getDaysLeft } from "../hooks/useUsers";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const PLAN_LABELS: Record<number, string> = {
  1: "1 mes",
  3: "3 meses",
  6: "6 meses",
  12: "1 ano"
};
const PLAN_PRICES: Record<number, number> = {
  1: 299,
  3: 799,
  6: 1399,
  12: 2499
};

export default function FinanceiroPage() {
  const [year] = useState(new Date().getFullYear());
  const [refreshKey, setRefreshKey] = useState(0);
  const [companies, setCompanies] = useState<any[]>([]);
  const [usersByCompany, setUsersByCompany] = useState<Record<string, any[]>>({});

  useEffect(() => {
    let active = true;
    (async () => {
      const companyList = await listCompanies();
      const userMap: Record<string, any[]> = {};
      for (const company of companyList) {
        userMap[company.id] = await listUsers(company.id);
      }
      if (!active) return;
      setCompanies(companyList);
      setUsersByCompany(userMap);
    })();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const byMonth = useMemo(() => {
    const data = MONTHS.map((label, index) => ({ name: label, total: 0 }));
    companies.forEach((company) => {
      const created = company.createdAt ? new Date(company.createdAt) : null;
      if (!created || Number.isNaN(created.getTime())) return;
      if (created.getFullYear() !== year) return;
      data[created.getMonth()].total += 1;
    });
    return data;
  }, [companies, year]);

  const planPie = useMemo(() => {
    const totals: Record<string, number> = {};
    companies.forEach((company) => {
      const key = PLAN_LABELS[company.planoDuracaoMeses || 1] || "1 mes";
      totals[key] = (totals[key] || 0) + 1;
    });
    return Object.entries(totals).map(([name, value]) => ({ name, value }));
  }, [companies]);

  const totalRevenue = useMemo(() => {
    return companies.reduce((acc, company) => {
      const months = company.planoDuracaoMeses || 1;
      return acc + (PLAN_PRICES[months] || 0);
    }, 0);
  }, [companies]);

  const totalClientes = companies.length;

  const expiring = useMemo(() => {
    return companies
      .map((company) => ({
        nome: company.nome,
        dias: getDaysLeft(company.planoFim)
      }))
      .filter((item) => typeof item.dias === "number" && item.dias >= 0 && item.dias <= 10);
  }, [companies]);

  const totalUsuariosAtivos = useMemo(() => {
    return companies.reduce((acc, company) => {
      const users = usersByCompany[company.id] || [];
      return acc + users.filter((user) => user.status === "Ativo").length;
    }, 0);
  }, [companies, usersByCompany]);

  const expiringNames = expiring.map((item) => item.nome).join(", ");

  return (
    <div className="finance-page">
      <header className="kanban-header">
        <div>
          <h1>Financeiro</h1>
          <p className="kanban-subtitle">Indicadores comerciais e de contratos.</p>
        </div>
        <button className="btn-secondary" type="button" onClick={() => setRefreshKey((prev) => prev + 1)}>
          Atualizar
        </button>
      </header>

      <div className="finance-kpis">
        <div className="finance-card">
          <span>Receita total</span>
          <strong>R$ {totalRevenue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</strong>
        </div>
        <div className="finance-card">
          <span>Total de clientes</span>
          <strong>{totalClientes}</strong>
        </div>
        <div className="finance-card" title={expiringNames || "Nenhum plano vencendo"}>
          <span>Planos vencendo em 10 dias</span>
          <strong>{expiring.length}</strong>
          <small>{expiringNames ? "Passe o mouse para ver nomes" : "Nenhum vencimento"}</small>
        </div>
        <div className="finance-card">
          <span>Usuarios ativos</span>
          <strong>{totalUsuariosAtivos}</strong>
        </div>
      </div>

      <div className="finance-grid">
        <div className="finance-panel">
          <h2>Planos vendidos por mes</h2>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={byMonth}>
              <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  background: "#0b1220",
                  border: "1px solid #1f2a44",
                  borderRadius: 10,
                  color: "#e2e8f0"
                }}
              />
              <Line type="monotone" dataKey="total" stroke="#38f8d4" strokeWidth={3} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="finance-panel">
          <h2>% por tipo de plano</h2>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie data={planPie} dataKey="value" innerRadius={70} outerRadius={100} paddingAngle={4}>
                {planPie.map((entry, index) => (
                  <Cell
                    key={entry.name}
                    fill={["#00ff85", "#00e5ff", "#c43bff", "#f8ff3b"][index % 4]}
                  />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  background: "#0b1220",
                  border: "1px solid #1f2a44",
                  borderRadius: 10,
                  color: "#e2e8f0"
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="finance-legend">
            {planPie.map((entry) => (
              <span key={entry.name}>{entry.name}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
