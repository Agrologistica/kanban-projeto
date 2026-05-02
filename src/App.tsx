import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { clearTenant, setTenant, useTenant } from "./hooks/useTenant";
import { createInvite } from "./hooks/useInvites";
import { getDaysLeft, getUserPermissions } from "./hooks/useUsers";
import {
  clearMasterSession,
  getMasterCode,
  setMasterSession,
  useMasterSession
} from "./hooks/useMaster";
import { api } from "./lib/api";

type GateMode = "login" | "ativacao" | "convite" | "master";

export default function App() {
  const tenant = useTenant();
  const master = useMasterSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [gateMode, setGateMode] = useState<GateMode>("login");
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [activationInfo, setActivationInfo] = useState<{ empresa: string; email?: string; nome?: string } | null>(null);
  const [gateForm, setGateForm] = useState({
    nomeUsuario: "",
    email: "",
    senha: "",
    codigoEmpresa: "",
    convite: "",
    codigoAtivacao: "",
    masterEmail: "",
    masterCode: ""
  });
  const [showPassword, setShowPassword] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const defaultInvitePermissions = useMemo(
    () => ({
      viewDashboard: true,
      viewKanban: true,
      viewRelatorio: true,
      viewResponsaveis: false,
      manageResponsaveis: false,
      manageUsuarios: false,
      editActivities: false,
      deleteActivities: false
    }),
    []
  );
  const [inviteOptions, setInviteOptions] = useState({
    role: "usuario" as "admin" | "usuario",
    permissions: defaultInvitePermissions,
    preset: "Operacional"
  });

  const invitePresets = useMemo(
    () => ({
      Operacional: {
        role: "usuario" as "admin" | "usuario",
        permissions: {
          viewDashboard: true,
          viewKanban: true,
          viewRelatorio: true,
          viewResponsaveis: false,
          manageResponsaveis: false,
          manageUsuarios: false,
          editActivities: true,
          deleteActivities: false
        }
      },
      Supervisor: {
        role: "usuario" as "admin" | "usuario",
        permissions: {
          viewDashboard: true,
          viewKanban: true,
          viewRelatorio: true,
          viewResponsaveis: true,
          manageResponsaveis: true,
          manageUsuarios: false,
          editActivities: true,
          deleteActivities: true
        }
      },
      "Somente leitura": {
        role: "usuario" as "admin" | "usuario",
        permissions: {
          viewDashboard: true,
          viewKanban: true,
          viewRelatorio: true,
          viewResponsaveis: false,
          manageResponsaveis: false,
          manageUsuarios: false,
          editActivities: false,
          deleteActivities: false
        }
      }
    }),
    []
  );
  const resolvedPermissions = useMemo(() => {
    if (!tenant) return null;
    return getUserPermissions({
      role: tenant.role,
      permissions: tenant.permissions
    });
  }, [tenant]);

  const userInitials = useMemo(() => {
    if (master) return "ADM";
    if (!tenant?.email) return "LM";
    const name = tenant.email.split("@")[0] || "";
    return name.slice(0, 2).toUpperCase();
  }, [tenant?.email, master]);

  const planDaysLeft = useMemo(() => {
    if (!tenant?.planoFim) return null;
    return getDaysLeft(tenant.planoFim);
  }, [tenant?.planoFim]);

  const resetGateForm = () => {
    setGateForm({
      nomeUsuario: "",
      email: "",
      senha: "",
      codigoEmpresa: "",
      convite: "",
      codigoAtivacao: "",
      masterEmail: "",
      masterCode: ""
    });
  };

  useEffect(() => {
    setErrorMessage("");
    setInviteCode(null);
    if (gateMode !== "ativacao") {
      setActivationInfo(null);
    }
    if (gateMode === "ativacao") {
      setGateForm((prev) => ({ ...prev, codigoAtivacao: "", nomeUsuario: "", email: "", senha: "" }));
    }
    if (gateMode === "convite") {
      setGateForm((prev) => ({ ...prev, convite: "", nomeUsuario: "", email: "", senha: "" }));
    }
    if (gateMode === "login") {
      setGateForm((prev) => ({ ...prev, email: "", senha: "", codigoEmpresa: "" }));
    }
    if (gateMode === "master") {
      setGateForm((prev) => ({ ...prev, masterEmail: "", masterCode: "" }));
    }
    setShowPassword(false);
  }, [gateMode]);

  useEffect(() => {
    if (master && tenant) {
      clearTenant();
    }
  }, [master, tenant]);

  useEffect(() => {
    if (!master && (location.pathname === "/administracao" || location.pathname === "/financeiro")) {
      navigate("/dashboard", { replace: true });
    }
  }, [location.pathname, master, navigate]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!master) return;
    const allowed = ["/administracao", "/financeiro"];
    const ok = allowed.some((path) => location.pathname.startsWith(path));
    if (!ok) {
      navigate("/administracao", { replace: true });
    }
  }, [master, location.pathname, navigate]);

  const handleGateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage("");

    if (gateMode === "master") {
      const masterEmail = gateForm.masterEmail.trim();
      const masterCode = gateForm.masterCode.trim();
      if (!masterEmail || !masterCode) {
        setErrorMessage("Informe e-mail e codigo do vendedor.");
        return;
      }
      if (masterCode !== getMasterCode()) {
        setErrorMessage("Codigo do vendedor invalido.");
        return;
      }
      clearTenant();
      setMasterSession({ email: masterEmail });
      return;
    }

    if (gateMode === "ativacao") {
      const codigoAtivacao = gateForm.codigoAtivacao.trim().toUpperCase();
      const nomeUsuario = (activationInfo?.nome || gateForm.nomeUsuario).trim();
      const email = (activationInfo?.email || gateForm.email).trim();
      const senha = gateForm.senha.trim();
      if (!codigoAtivacao || !nomeUsuario || !email || !senha) {
        setErrorMessage("Preencha codigo, nome, e-mail e senha.");
        return;
      }
      try {
        const result = await api.activateCompany({
          code: codigoAtivacao,
          nomeUsuario,
          email,
          senha
        });
        const company = result.company;
        const user = result.user;
        clearMasterSession();
        const permissions = getUserPermissions({
          role: user.role,
          permissions: user.permissions
        });
        setTenant({
          id: company.id,
          nome: company.nome,
          email: user.email,
          role: user.role,
          userName: user.nome,
          userId: user.id,
          permissions,
          planoFim: company.planoFim
        });
        return;
      } catch (err: any) {
        setErrorMessage(err?.message || "Falha ao ativar empresa.");
        return;
      }
    }

    if (gateMode === "convite") {
      const nomeUsuario = gateForm.nomeUsuario.trim();
      const email = gateForm.email.trim();
      const senha = gateForm.senha.trim();
      const convite = gateForm.convite.trim();
      if (!convite || !nomeUsuario || !email || !senha) {
        setErrorMessage("Preencha convite, nome, e-mail e senha.");
        return;
      }
      try {
        const result = await api.redeemInvite({
          code: convite,
          nomeUsuario,
          email,
          senha
        });
        const company = result.company;
        const user = result.user;
        clearMasterSession();
        const permissions = getUserPermissions({
          role: user.role,
          permissions: user.permissions
        });
        setTenant({
          id: company.id,
          nome: company.nome,
          email: user.email,
          role: user.role,
          userName: user.nome,
          userId: user.id,
          permissions,
          planoFim: company.planoFim
        });
        return;
      } catch (err: any) {
        setErrorMessage(err?.message || "Convite invalido ou ja utilizado.");
        return;
      }
    }

    if (gateMode === "login") {
      const email = gateForm.email.trim();
      const senha = gateForm.senha.trim();
      const codigoEmpresa = gateForm.codigoEmpresa.trim().toLowerCase();
      if (!email || !senha) {
        setErrorMessage("Informe e-mail e senha.");
        return;
      }
      try {
        const result = await api.login({
          email,
          senha,
          codigoEmpresa: codigoEmpresa || undefined
        });
        const company = result.company;
        const user = result.user;
        const permissions = getUserPermissions({
          role: user.role,
          permissions: user.permissions
        });
        clearMasterSession();
        setTenant({
          id: company.id,
          nome: company.nome,
          email: user.email,
          role: user.role,
          userName: user.nome,
          userId: user.id,
          permissions,
          planoFim: company.planoFim
        });
        return;
      } catch (err: any) {
        setErrorMessage(err?.message || "Credenciais invalidas.");
        return;
      }
    }
  };

  const handleActivationChange = async (value: string) => {
    const next = value.toUpperCase();
    setGateForm((prev) => ({ ...prev, codigoAtivacao: next }));
    setErrorMessage("");
    if (next.length < 6) {
      setActivationInfo(null);
      return;
    }
    try {
      const entry = await api.peekActivationCode(next);
      if (!entry || entry.usedAt || !entry.companyId) {
        setActivationInfo(null);
        setErrorMessage("Codigo de ativacao invalido ou ja utilizado.");
        return;
      }
      const company = await api.getCompany(entry.companyId);
      if (!company) {
        setActivationInfo(null);
        setErrorMessage("Empresa nao encontrada para este codigo.");
        return;
      }
      if (company.status === "Inativo") {
        setActivationInfo(null);
        setErrorMessage("Empresa inativa. Contate o vendedor.");
        return;
      }
      setActivationInfo({
        empresa: company.nome,
        email: company.adminEmail || company.emailContato || "",
        nome: company.adminNome || ""
      });
      setGateForm((prev) => ({
        ...prev,
        nomeUsuario: company.adminNome || "",
        email: company.adminEmail || company.emailContato || "",
        senha: ""
      }));
    } catch (err: any) {
      setActivationInfo(null);
      setErrorMessage(err?.message || "Codigo de ativacao invalido.");
    }
  };

  const openInviteModal = () => {
    if (!tenant) return;
    const preset = invitePresets.Operacional;
    setInviteOptions({
      role: preset.role,
      permissions: preset.permissions,
      preset: "Operacional"
    });
    setInviteCode(null);
    setInviteModalOpen(true);
  };

  const showGate = !tenant && !master;

  return (
    <div className="app-shell">
      <button
        type="button"
        className="mobile-menu-toggle"
        onClick={() => setMobileMenuOpen((prev) => !prev)}
        aria-label={mobileMenuOpen ? "Fechar menu" : "Abrir menu"}
      >
        {mobileMenuOpen ? "X" : "Menu"}
      </button>
      {mobileMenuOpen ? (
        <button
          type="button"
          className="sidebar-overlay"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fechar menu lateral"
        />
      ) : null}
      {showGate ? (
        <div className="tenant-gate">
          <div className="tenant-gate-card">
            <div className="tenant-gate-header">
              <div className="tenant-gate-logo">K</div>
              <div>
                <h1>Entrada da Empresa</h1>
                <p>Acesso seguro para empresas e equipes.</p>
              </div>
              <button
                type="button"
                className="tenant-gate-close"
                onClick={() => {
                  resetGateForm();
                  setActivationInfo(null);
                  setErrorMessage("");
                  setInviteCode(null);
                  setShowPassword(false);
                  setGateMode("login");
                }}
                aria-label="Fechar"
              >
                X
              </button>
            </div>
            <div className="tenant-gate-tabs">
              <button
                type="button"
                className={gateMode === "login" ? "active" : ""}
                onClick={() => setGateMode("login")}
              >
                Entrar
              </button>
              <button
                type="button"
                className={gateMode === "ativacao" ? "active" : ""}
                onClick={() => setGateMode("ativacao")}
              >
                Primeiro acesso
              </button>
              <button
                type="button"
                className={gateMode === "convite" ? "active" : ""}
                onClick={() => setGateMode("convite")}
              >
                Convite
              </button>
              <button
                type="button"
                className={gateMode === "master" ? "active" : ""}
                onClick={() => setGateMode("master")}
              >
                Vendedor
              </button>
            </div>
            <form className="tenant-gate-form" onSubmit={handleGateSubmit}>
              {gateMode === "login" ? (
                <>
                  <label>
                    E-mail
                    <input
                      type="email"
                      value={gateForm.email}
                      onChange={(event) => setGateForm((prev) => ({ ...prev, email: event.target.value }))}
                      placeholder="seuemail@empresa.com"
                      required
                    />
                  </label>
                  <label>
                    Senha
                    <div className="password-field">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={gateForm.senha}
                        onChange={(event) => setGateForm((prev) => ({ ...prev, senha: event.target.value }))}
                        placeholder="Sua senha"
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                      >
                        {showPassword ? "Ocultar" : "Mostrar"}
                      </button>
                    </div>
                  </label>
                  <label>
                    Codigo da empresa (opcional)
                    <input
                      type="text"
                      value={gateForm.codigoEmpresa}
                      onChange={(event) => setGateForm((prev) => ({ ...prev, codigoEmpresa: event.target.value }))}
                      placeholder="Ex: fabrica-001"
                    />
                  </label>
                </>
              ) : null}
              {gateMode === "ativacao" ? (
                <>
                  <label>
                    Codigo de ativacao
                    <input
                      type="text"
                      value={gateForm.codigoAtivacao}
                      onChange={(event) => handleActivationChange(event.target.value)}
                      placeholder="Ex: AB1234"
                      required
                    />
                  </label>
                  {activationInfo ? (
                    <div className="tenant-gate-note">
                      Empresa: <strong>{activationInfo.empresa}</strong>
                    </div>
                  ) : null}
                  <label>
                    Nome do usuario
                    <input
                      type="text"
                      value={gateForm.nomeUsuario}
                      onChange={(event) => setGateForm((prev) => ({ ...prev, nomeUsuario: event.target.value }))}
                      placeholder="Ex: Leandro"
                      required
                      readOnly={Boolean(activationInfo?.nome)}
                    />
                  </label>
                  <label>
                    E-mail
                    <input
                      type="email"
                      value={gateForm.email}
                      onChange={(event) => setGateForm((prev) => ({ ...prev, email: event.target.value }))}
                      placeholder="seuemail@empresa.com"
                      required
                      readOnly={Boolean(activationInfo?.email)}
                    />
                  </label>
                  <label>
                    Senha
                    <div className="password-field">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={gateForm.senha}
                        onChange={(event) => setGateForm((prev) => ({ ...prev, senha: event.target.value }))}
                        placeholder="Crie sua senha"
                        autoComplete="new-password"
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                      >
                        {showPassword ? "Ocultar" : "Mostrar"}
                      </button>
                    </div>
                  </label>
                </>
              ) : null}
              {gateMode === "convite" ? (
                <>
                  <label>
                    Codigo do convite
                    <input
                      type="text"
                      value={gateForm.convite}
                      onChange={(event) => setGateForm((prev) => ({ ...prev, convite: event.target.value }))}
                      placeholder="Ex: KANBAN-AB12"
                      required
                    />
                  </label>
                  <label>
                    Nome do usuario
                    <input
                      type="text"
                      value={gateForm.nomeUsuario}
                      onChange={(event) => setGateForm((prev) => ({ ...prev, nomeUsuario: event.target.value }))}
                      placeholder="Ex: Maria"
                      required
                    />
                  </label>
                  <label>
                    E-mail
                    <input
                      type="email"
                      value={gateForm.email}
                      onChange={(event) => setGateForm((prev) => ({ ...prev, email: event.target.value }))}
                      placeholder="seuemail@empresa.com"
                      required
                    />
                  </label>
                  <label>
                    Senha
                    <div className="password-field">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={gateForm.senha}
                        onChange={(event) => setGateForm((prev) => ({ ...prev, senha: event.target.value }))}
                        placeholder="Crie sua senha"
                        autoComplete="new-password"
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                      >
                        {showPassword ? "Ocultar" : "Mostrar"}
                      </button>
                    </div>
                  </label>
                </>
              ) : null}
              {gateMode === "master" ? (
                <>
                  <label>
                    E-mail do vendedor
                    <input
                      type="email"
                      value={gateForm.masterEmail}
                      onChange={(event) => setGateForm((prev) => ({ ...prev, masterEmail: event.target.value }))}
                      placeholder="vendedor@kanbanpro.com"
                      required
                    />
                  </label>
                  <label>
                    Codigo do vendedor
                    <div className="password-field">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={gateForm.masterCode}
                        onChange={(event) => setGateForm((prev) => ({ ...prev, masterCode: event.target.value }))}
                        placeholder="Seu codigo seguro"
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Ocultar codigo" : "Mostrar codigo"}
                      >
                        {showPassword ? "Ocultar" : "Mostrar"}
                      </button>
                    </div>
                  </label>
                </>
              ) : null}
              {errorMessage ? <div className="tenant-gate-error">{errorMessage}</div> : null}
              <button className="btn-submit" type="submit">
                Entrar
              </button>
            </form>
          </div>
        </div>
      ) : null}

      <aside className={`sidebar ${mobileMenuOpen ? "is-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="sidebar-logo">K</div>
          <div>
            <strong>
              {master ? "KanbanPro" : tenant?.userName || tenant?.email || "Usuario"}
            </strong>
            <span>
              {master ? "Painel vendedor" : tenant?.nome || "Painel operacional"}
            </span>
          </div>
        </div>
        <nav className="sidebar-nav">
              {master ? (
                <NavLink className="sidebar-link" to="/administracao">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 1 3 5v6c0 5 3.8 9.7 9 12 5.2-2.3 9-7 9-12V5l-9-4Zm0 4.2 5 2.3v3.5c0 3.7-2.4 7-5 8.5-2.6-1.5-5-4.8-5-8.5V7.5l5-2.3Z" />
              </svg>
              Administracao
            </NavLink>
              ) : (
                <>
                  {resolvedPermissions?.viewDashboard !== false ? (
                  <NavLink className="sidebar-link" to="/dashboard">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 3h8v8H3V3Zm10 0h8v8h-8V3ZM3 13h8v8H3v-8Zm10 4h8v4h-8v-4Z" />
                    </svg>
                    Dashboard
                  </NavLink>
                  ) : null}
                  {resolvedPermissions?.viewKanban !== false ? (
                  <NavLink className="sidebar-link" to="/kanban">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 4h3v16H5V4Zm11 0h3v16h-3V4Zm-6 6h3v10h-3V10Z" />
                    </svg>
                    Kanban
                  </NavLink>
                  ) : null}
                  {resolvedPermissions?.viewRelatorio !== false ? (
                  <NavLink className="sidebar-link" to="/relatorio">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm6 1v5h5" />
                      <path d="M8 13h8v2H8v-2Zm0 4h6v2H8v-2Z" />
                    </svg>
                    Relatorio
                  </NavLink>
                  ) : null}
                  {resolvedPermissions?.viewResponsaveis ? (
                  <NavLink className="sidebar-link" to="/responsaveis">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M7 11a4 4 0 1 1 8 0 4 4 0 0 1-8 0Zm-4 9a7 7 0 0 1 18 0H3Z" />
                    </svg>
                    Responsaveis
                  </NavLink>
                  ) : null}
                  {resolvedPermissions?.manageUsuarios ? (
                    <NavLink className="sidebar-link" to="/usuarios">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M16 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8ZM3 21a7 7 0 0 1 14 0H3Zm14 0a5 5 0 0 1 7 0h-7Z" />
                      </svg>
                      Usuarios
                    </NavLink>
                  ) : null}
              <NavLink className="sidebar-link" to="/ajuda">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 15h-2v-2h2v2Zm1.2-7.3-.9.9c-.7.7-1.3 1.3-1.3 2.9h-2v-.5c0-1 .4-2 1.1-2.7l1.1-1.1a1.5 1.5 0 1 0-2.5-1H7.6a3.4 3.4 0 1 1 6.6 1.6Z" />
                </svg>
                Ajuda
              </NavLink>
            </>
          )}
          {master ? (
            <NavLink className="sidebar-link" to="/financeiro">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 4h16v4H4V4Zm0 6h16v10H4V10Zm3 3v4h2v-4H7Zm4 0v6h2v-6h-2Zm4 0v2h2v-2h-2Z" />
              </svg>
              Financeiro
            </NavLink>
          ) : null}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-user-avatar">{userInitials}</div>
            <div>
              <strong>{master ? master.email : tenant?.userName || tenant?.email || "usuario@empresa.com"}</strong>
              <span>{master ? "VENDEDOR" : tenant?.role === "usuario" ? "USUARIO" : "ADMIN"}</span>
            </div>
          </div>
          {!master && resolvedPermissions?.manageUsuarios ? (
            <button className="sidebar-link ghost" type="button" onClick={openInviteModal}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M16 3h5v5h-2V6.4l-4.3 4.3-1.4-1.4L17.6 5H16V3ZM8 21H3v-5h2v1.6l4.3-4.3 1.4 1.4L6.4 19H8v2Z" />
                <path d="M7 7a5 5 0 0 1 8.5-3.5l-1.4 1.4A3 3 0 1 0 7 9a2.9 2.9 0 0 0 .5 1.6l-1.5 1.5A5 5 0 0 1 7 7Zm10 10a5 5 0 0 1-8.5 3.5l1.4-1.4A3 3 0 1 0 17 15a2.9 2.9 0 0 0-.5-1.6l1.5-1.5A5 5 0 0 1 17 17Z" />
              </svg>
              Convites
            </button>
          ) : null}
          <button
            className="sidebar-link ghost"
            type="button"
            onClick={() => {
              if (master) {
                clearMasterSession();
                return;
              }
              clearTenant();
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14 7V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2h-2v2H6V5h6v2h2Z" />
              <path d="M14 12H8v-2h6V7l4 5-4 5v-3Z" />
            </svg>
            Sair
          </button>
        </div>
      </aside>
      <section className="app-content">
        <main className="app-main">
          {!master && typeof planDaysLeft === "number" && planDaysLeft <= 10 && planDaysLeft >= 0 ? (
            <div className="plan-warning">
              Seu plano vence em {planDaysLeft} dias. Fale com o vendedor para renovar.
            </div>
          ) : null}
          {!master && typeof planDaysLeft === "number" && planDaysLeft < 0 ? (
            <div className="plan-expired">
              Seu plano venceu. Entre em contato para renovar o acesso.
            </div>
          ) : null}
          <Outlet />
        </main>
      </section>

      {inviteModalOpen ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setInviteModalOpen(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2>Convite de acesso</h2>
              <button type="button" className="modal-close" onClick={() => setInviteModalOpen(false)}>
                X
              </button>
            </div>
            <div className="tenant-invite-body">
              <p>Defina o acesso do funcionario antes de gerar o convite.</p>
              <div className="invite-options">
                <label>
                  Perfil rapido
                  <select
                    value={inviteOptions.preset}
                    onChange={(event) => {
                      const preset = invitePresets[event.target.value as keyof typeof invitePresets];
                      setInviteOptions({
                        role: preset.role,
                        permissions: preset.permissions,
                        preset: event.target.value
                      });
                    }}
                  >
                    {Object.keys(invitePresets).map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Perfil
                  <select
                    value={inviteOptions.role}
                    onChange={(event) =>
                      setInviteOptions((prev) => ({
                        ...prev,
                        role: event.target.value as "admin" | "usuario",
                        preset: "Personalizado",
                        permissions:
                          event.target.value === "admin"
                            ? getUserPermissions({ role: "admin" })
                            : prev.permissions
                      }))
                    }
                  >
                    <option value="usuario">Usuario</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>
                <div className="invite-permissions">
                  {[
                    { key: "viewDashboard", label: "Ver Dashboard" },
                    { key: "viewKanban", label: "Ver Kanban" },
                    { key: "viewRelatorio", label: "Ver Relatorio" },
                    { key: "viewResponsaveis", label: "Ver Responsaveis" },
                    { key: "editActivities", label: "Criar/Editar atividades" },
                    { key: "deleteActivities", label: "Excluir atividades" },
                    { key: "manageResponsaveis", label: "Gerenciar responsaveis" },
                    { key: "manageUsuarios", label: "Gerenciar usuarios" }
                  ].map((item) => (
                    <label key={item.key} className="invite-check">
                      <input
                        type="checkbox"
                        checked={(inviteOptions.permissions as any)[item.key]}
                        disabled={inviteOptions.role === "admin"}
                        onChange={(event) =>
                          setInviteOptions((prev) => ({
                            ...prev,
                            preset: "Personalizado",
                            permissions: { ...prev.permissions, [item.key]: event.target.checked }
                          }))
                        }
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>
              <button
                className="btn-secondary"
                type="button"
                onClick={async () => {
                  if (!tenant) return;
                  try {
                    const code = await createInvite(tenant.id, tenant.nome, inviteOptions);
                    setInviteCode(code);
                  } catch (err: any) {
                    setErrorMessage(err?.message || "Nao foi possivel gerar convite.");
                  }
                }}
              >
                Gerar convite
              </button>
              {inviteCode ? (
                <>
                  <p>Compartilhe este codigo com o funcionario:</p>
                  <div className="tenant-invite-code">{inviteCode}</div>
                    <button
                      className="btn-secondary"
                      type="button"
                      onClick={async () => {
                        if (!inviteCode) return;
                        try {
                          if (navigator.clipboard?.writeText) {
                            await navigator.clipboard.writeText(inviteCode);
                          } else {
                            const input = document.createElement("input");
                            input.value = inviteCode;
                            document.body.appendChild(input);
                            input.select();
                            document.execCommand("copy");
                            input.remove();
                          }
                          setErrorMessage("Codigo copiado.");
                          window.setTimeout(() => setErrorMessage(""), 1500);
                        } catch {
                          setErrorMessage("Nao foi possivel copiar. Copie manualmente.");
                        }
                      }}
                    >
                      Copiar codigo
                    </button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
