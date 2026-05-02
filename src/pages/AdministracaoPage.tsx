import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { getDaysLeft, type Company } from "@/hooks/useUsers";

const LIMIT_OPTIONS = [5, 10, 15, 20, 30, 50, 100];
const PLAN_OPTIONS = [
  { label: "1 mes", value: 1 },
  { label: "3 meses", value: 3 },
  { label: "6 meses", value: 6 },
  { label: "1 ano", value: 12 }
];

function formatCpfCnpj(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d{1,2})$/, "$1.$2.$3-$4");
  }
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3/$4")
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})\/(\d{4})(\d{1,2})$/, "$1.$2.$3/$4-$5");
}

function formatTelefone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 10) {
    return digits
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }
  return digits
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d)/, "$1-$2");
}

function addMonths(date: Date, months: number) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 24);
}

function createCompanyId(nome: string) {
  const base = slugify(nome || "empresa");
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base}-${suffix}`;
}

function formatCurrencyInput(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  const amount = Number(digits) / 100;
  return amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseCurrencyInput(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return 0;
  return Number(digits) / 100;
}

export default function AdministracaoPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [availableCodes, setAvailableCodes] = useState<any[]>([]);
  const [form, setForm] = useState({
    nome: "",
    valorVenda: "",
    cpfCnpj: "",
    telefone: "",
    emailContato: "",
    adminNome: "",
    adminEmail: "",
    cep: "",
    endereco: "",
    limiteUsuarios: "10",
    planoDuracaoMeses: "1"
  });
  const [lastCode, setLastCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [poolLoading, setPoolLoading] = useState(false);
  const [editCompanyId, setEditCompanyId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    nome: "",
    valorVenda: "",
    cpfCnpj: "",
    telefone: "",
    emailContato: "",
    adminNome: "",
    adminEmail: "",
    cep: "",
    endereco: "",
    limiteUsuarios: "10",
    planoDuracaoMeses: "1",
    status: "Ativo"
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        await api.ensureActivationPool();
        const [companiesData, codesData] = await Promise.all([
          api.listCompanies(),
          api.listAvailableActivationCodes()
        ]);
        if (!active) return;
        setCompanies(companiesData);
        setAvailableCodes(codesData);
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || "Erro ao carregar dados.");
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const handleGeneratePool = async () => {
    setError("");
    setPoolLoading(true);
    try {
      await api.ensureActivationPool();
      setRefreshKey((prev) => prev + 1);
    } catch (err: any) {
      setError(err?.message || "Erro ao gerar novo lote.");
    } finally {
      setPoolLoading(false);
    }
  };

  const handleCepLookup = async (cepValue: string, isEdit = false) => {
    const digits = cepValue.replace(/\D/g, "");
    if (digits.length !== 8) return;
    setCepLoading(true);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      if (!response.ok) throw new Error("CEP invalido");
      const data = await response.json();
      if (data?.erro) throw new Error("CEP nao encontrado");
      const endereco = [data.logradouro, data.bairro, data.localidade, data.uf]
        .filter(Boolean)
        .join(", ");
      if (isEdit) {
        setEditForm((prev) => ({
          ...prev,
          cep: digits,
          endereco: endereco || prev.endereco
        }));
      } else {
        setForm((prev) => ({
          ...prev,
          cep: digits,
          endereco: endereco || prev.endereco
        }));
      }
    } catch {
      setError("CEP nao encontrado. Preencha o endereco manualmente.");
    } finally {
      setCepLoading(false);
    }
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const nome = form.nome.trim();
    if (!nome) {
      setError("Informe o nome da empresa.");
      return;
    }
    setError("");
    setCreateLoading(true);
    const tenantId = createCompanyId(nome);
    const planoMeses = Number(form.planoDuracaoMeses || "1");
    const limiteUsuarios = Number(form.limiteUsuarios || "10");
    const planoFim = addMonths(new Date(), planoMeses).toISOString();
    try {
      await api.createCompany({
        id: tenantId,
        nome,
        valorVenda: parseCurrencyInput(form.valorVenda),
        limiteUsuarios,
        planoDuracaoMeses: planoMeses,
        planoFim,
        cpfCnpj: form.cpfCnpj.trim(),
        telefone: form.telefone.trim(),
        emailContato: form.emailContato.trim(),
        adminNome: form.adminNome.trim(),
        adminEmail: form.adminEmail.trim(),
        cep: form.cep.trim(),
        endereco: form.endereco.trim(),
        status: "Ativo"
      });
      const code = await api.assignActivationCodeToCompany(tenantId);
      const codeValue = (code as any)?.code || code;
      setLastCode(codeValue);
      setAvailableCodes((prev) => prev.filter((item) => item.code !== codeValue));
      setForm({
        nome: "",
        valorVenda: "",
        cpfCnpj: "",
        telefone: "",
        emailContato: "",
        adminNome: "",
        adminEmail: "",
        cep: "",
        endereco: "",
        limiteUsuarios: "10",
        planoDuracaoMeses: "1"
      });
      setRefreshKey((prev) => prev + 1);
    } catch (err: any) {
      setError(err?.message || "Erro ao cadastrar cliente.");
      try {
        await api.deleteCompany(tenantId);
      } catch {
        // ignore rollback errors
      }
    } finally {
      setCreateLoading(false);
    }
  };

  const handleEditOpen = (companyId: string) => {
    const company = companies.find((item) => item.id === companyId);
    if (!company) return;
    setEditCompanyId(companyId);
    setEditForm({
      nome: company.nome,
      valorVenda: company.valorVenda ? formatCurrencyInput(String(Math.round(company.valorVenda * 100))) : "",
      cpfCnpj: company.cpfCnpj || "",
      telefone: company.telefone || "",
      emailContato: company.emailContato || "",
      adminNome: company.adminNome || "",
      adminEmail: company.adminEmail || "",
      cep: company.cep || "",
      endereco: company.endereco || "",
      limiteUsuarios: String(company.limiteUsuarios || 10),
      planoDuracaoMeses: String(company.planoDuracaoMeses || 1),
      status: company.status || "Ativo"
    });
  };

  const handleEditSave = async () => {
    if (!editCompanyId) return;
    await api.updateCompany(editCompanyId, {
      nome: editForm.nome.trim(),
      valorVenda: parseCurrencyInput(editForm.valorVenda),
      cpfCnpj: editForm.cpfCnpj.trim(),
      telefone: editForm.telefone.trim(),
      emailContato: editForm.emailContato.trim(),
      adminNome: editForm.adminNome.trim(),
      adminEmail: editForm.adminEmail.trim(),
      cep: editForm.cep.trim(),
      endereco: editForm.endereco.trim(),
      limiteUsuarios: Number(editForm.limiteUsuarios || "10"),
      planoDuracaoMeses: Number(editForm.planoDuracaoMeses || "1"),
      status: editForm.status as "Ativo" | "Inativo"
    });
    setEditCompanyId(null);
    setRefreshKey((prev) => prev + 1);
  };

  const handleDelete = async (companyId: string) => {
    const company = companies.find((item) => item.id === companyId);
    const name = company?.nome || "este cliente";
    const ok = window.confirm(`Tem certeza que deseja excluir ${name}? Esta acao nao pode ser desfeita.`);
    if (!ok) return;
    await api.deleteCompany(companyId);
    setRefreshKey((prev) => prev + 1);
  };

  const handleUpdatePlan = async (tenantId: string, months: number) => {
    const nextEnd = addMonths(new Date(), months).toISOString();
    await api.updateCompany(tenantId, { planoDuracaoMeses: months, planoFim: nextEnd });
    setRefreshKey((prev) => prev + 1);
  };

  const handleUpdateLimit = async (tenantId: string, limit: number) => {
    await api.updateCompany(tenantId, { limiteUsuarios: limit });
    setRefreshKey((prev) => prev + 1);
  };

  return (
    <div className="admin-page">
      <div className="admin-sticky">
        <div className="admin-header">
          <div>
            <p className="section-label">Administracao</p>
            <h1>Controle de Clientes</h1>
            <p className="section-subtitle">
              Cadastre empresas, defina planos e acompanhe usuarios ativos.
            </p>
          </div>
          <div className="admin-stat">
            <span>Codigos disponiveis</span>
            <strong>{availableCodes.length}</strong>
            <button type="button" className="admin-link" onClick={handleGeneratePool} disabled={poolLoading}>
              {poolLoading ? "Gerando..." : "Gerar novo lote"}
            </button>
          </div>
        </div>

        <div className="admin-card admin-form">
          <div className="admin-form-header">
            <h2>Novo cliente</h2>
            <button type="button" className="btn-secondary" onClick={() => setShowForm((prev) => !prev)}>
              {showForm ? "Ocultar cadastro" : "Novo cadastro"}
            </button>
          </div>
        {showForm ? (
          <form className="admin-form-inner" onSubmit={handleCreate}>
            {lastCode ? (
              <div className="admin-code">
                <span>Codigo de ativacao:</span>
                <strong>{lastCode}</strong>
              </div>
            ) : null}
            {error ? <div className="admin-error">{error}</div> : null}
            <div className="admin-grid">
              <label>
                Nome da empresa
                <input
                  value={form.nome}
                  onChange={(event) => setForm((prev) => ({ ...prev, nome: event.target.value }))}
                  placeholder="Ex: Fabrica de Luz"
                  required
                />
              </label>
              <label>
                Valor da venda
                <input
                  value={form.valorVenda}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, valorVenda: formatCurrencyInput(event.target.value) }))
                  }
                  placeholder="R$ 0,00"
                />
              </label>
              <label>
                CPF / CNPJ
                <input
                  value={form.cpfCnpj}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, cpfCnpj: formatCpfCnpj(event.target.value) }))
                  }
                  placeholder="000.000.000-00"
                />
              </label>
              <label>
                Telefone
                <input
                  value={form.telefone}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, telefone: formatTelefone(event.target.value) }))
                  }
                  placeholder="(00) 00000-0000"
                />
              </label>
              <label>
                CEP
                <input
                  value={form.cep}
                  onChange={(event) => setForm((prev) => ({ ...prev, cep: event.target.value }))}
                  onBlur={(event) => handleCepLookup(event.target.value)}
                  placeholder="00000-000"
                />
              </label>
              <label>
                E-mail de contato
                <input
                  type="email"
                  value={form.emailContato}
                  onChange={(event) => setForm((prev) => ({ ...prev, emailContato: event.target.value }))}
                  placeholder="contato@empresa.com"
                />
              </label>
              <label>
                Nome do admin
                <input
                  value={form.adminNome}
                  onChange={(event) => setForm((prev) => ({ ...prev, adminNome: event.target.value }))}
                  placeholder="Ex: Leandro"
                />
              </label>
              <label>
                E-mail do admin
                <input
                  type="email"
                  value={form.adminEmail}
                  onChange={(event) => setForm((prev) => ({ ...prev, adminEmail: event.target.value }))}
                  placeholder="admin@empresa.com"
                />
              </label>
              <label className="admin-span-2">
                Endereco completo
                <input
                  value={form.endereco}
                  onChange={(event) => setForm((prev) => ({ ...prev, endereco: event.target.value }))}
                  placeholder="Rua, numero, bairro, cidade, UF"
                />
              </label>
              <label>
                Limite de usuarios
                <select
                  value={form.limiteUsuarios}
                  onChange={(event) => setForm((prev) => ({ ...prev, limiteUsuarios: event.target.value }))}
                >
                  {LIMIT_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value} usuarios
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Plano
                <select
                  value={form.planoDuracaoMeses}
                  onChange={(event) => setForm((prev) => ({ ...prev, planoDuracaoMeses: event.target.value }))}
                >
                  {PLAN_OPTIONS.map((plan) => (
                    <option key={plan.value} value={plan.value}>
                      {plan.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button type="submit" className="btn-submit" disabled={cepLoading || createLoading}>
              {cepLoading ? "Buscando CEP..." : createLoading ? "Cadastrando..." : "Gerar codigo e cadastrar"}
            </button>
          </form>
        ) : null}
        </div>
      </div>

      <div className="admin-list admin-list-scroll">
        {companies.map((company) => {
          const daysLeft = getDaysLeft(company.planoFim);
          const isExpiring = typeof daysLeft === "number" && daysLeft <= 10 && daysLeft >= 0;
          const isExpired = typeof daysLeft === "number" && daysLeft < 0;

          return (
            <div key={company.id} className="admin-card admin-company">
              <div className="admin-company-header">
                <div>
                  <h3>{company.nome}</h3>
                  <p>ID: {company.id}</p>
                </div>
                <div className="admin-pill">
                  {isExpired ? "Plano vencido" : `Dias restantes: ${daysLeft ?? "-"}`}
                </div>
              </div>
              <div className="admin-company-body">
                <div>
                  <span>Contato</span>
                  <strong>{company.emailContato || "-"}</strong>
                </div>
                <div>
                  <span>Telefone</span>
                  <strong>{company.telefone || "-"}</strong>
                </div>
                <div>
                  <span>Valor da venda</span>
                  <strong>
                    {(company.valorVenda || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                  </strong>
                </div>
                <div>
                  <span>Usuarios ativos</span>
                  <strong>
                    {company.activeUsers ?? 0}/{company.limiteUsuarios}
                  </strong>
                </div>
                <div>
                  <span>Usuarios inativos</span>
                  <strong>{company.inactiveUsers ?? 0}</strong>
                </div>
                <div>
                  <span>Codigo de ativacao</span>
                  <strong>{company.activationCode || "-"}</strong>
                </div>
                <div>
                  <span>Admin</span>
                  <strong>{company.adminNome || company.adminEmail || "-"}</strong>
                </div>
                <div>
                  <span>Status</span>
                  <strong>{company.status || "Ativo"}</strong>
                </div>
              </div>
              {isExpiring ? (
                <div className="admin-warning">
                  Plano expira em {daysLeft} dias. Enviar aviso ao cliente e ao vendedor.
                </div>
              ) : null}
              <div className="admin-company-actions">
                <label>
                  Limite
                  <select
                    value={company.limiteUsuarios}
                    onChange={(event) => handleUpdateLimit(company.id, Number(event.target.value))}
                  >
                    {LIMIT_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {value} usuarios
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Renovar plano
                  <select
                    value={company.planoDuracaoMeses || 1}
                    onChange={(event) => handleUpdatePlan(company.id, Number(event.target.value))}
                  >
                    {PLAN_OPTIONS.map((plan) => (
                      <option key={plan.value} value={plan.value}>
                        {plan.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="admin-company-buttons">
                  <button className="btn-secondary" type="button" onClick={() => handleEditOpen(company.id)}>
                    Editar
                  </button>
                  <button className="btn-danger" type="button" onClick={() => handleDelete(company.id)}>
                    Excluir
                  </button>
                </div>
                <div className="admin-company-meta">
                  <span>CPF/CNPJ: {company.cpfCnpj || "-"}</span>
                  <span>Endereco: {company.endereco || "-"}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {editCompanyId ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setEditCompanyId(null)}>
          <div className="modal-card admin-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>Editar cliente</h2>
              <button type="button" className="modal-close" onClick={() => setEditCompanyId(null)}>
                X
              </button>
            </div>
            <div className="admin-grid">
              <label>
                Nome da empresa
                <input
                  value={editForm.nome}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, nome: event.target.value }))}
                />
              </label>
              <label>
                Valor da venda
                <input
                  value={editForm.valorVenda}
                  onChange={(event) =>
                    setEditForm((prev) => ({ ...prev, valorVenda: formatCurrencyInput(event.target.value) }))
                  }
                  placeholder="R$ 0,00"
                />
              </label>
              <label>
                CPF / CNPJ
                <input
                  value={editForm.cpfCnpj}
                  onChange={(event) =>
                    setEditForm((prev) => ({ ...prev, cpfCnpj: formatCpfCnpj(event.target.value) }))
                  }
                />
              </label>
              <label>
                Telefone
                <input
                  value={editForm.telefone}
                  onChange={(event) =>
                    setEditForm((prev) => ({ ...prev, telefone: formatTelefone(event.target.value) }))
                  }
                />
              </label>
              <label>
                CEP
                <input
                  value={editForm.cep}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, cep: event.target.value }))}
                  onBlur={(event) => handleCepLookup(event.target.value, true)}
                />
              </label>
              <label>
                E-mail de contato
                <input
                  type="email"
                  value={editForm.emailContato}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, emailContato: event.target.value }))}
                />
              </label>
              <label>
                Nome do admin
                <input
                  value={editForm.adminNome}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, adminNome: event.target.value }))}
                />
              </label>
              <label>
                E-mail do admin
                <input
                  type="email"
                  value={editForm.adminEmail}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, adminEmail: event.target.value }))}
                />
              </label>
              <label className="admin-span-2">
                Endereco completo
                <input
                  value={editForm.endereco}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, endereco: event.target.value }))}
                />
              </label>
              <label>
                Limite de usuarios
                <select
                  value={editForm.limiteUsuarios}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, limiteUsuarios: event.target.value }))}
                >
                  {LIMIT_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value} usuarios
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Plano
                <select
                  value={editForm.planoDuracaoMeses}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, planoDuracaoMeses: event.target.value }))}
                >
                  {PLAN_OPTIONS.map((plan) => (
                    <option key={plan.value} value={plan.value}>
                      {plan.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select
                  value={editForm.status}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, status: event.target.value }))}
                >
                  <option value="Ativo">Ativo</option>
                  <option value="Inativo">Inativo</option>
                </select>
              </label>
            </div>
            <button className="btn-submit" type="button" onClick={handleEditSave}>
              Salvar alteracoes
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
