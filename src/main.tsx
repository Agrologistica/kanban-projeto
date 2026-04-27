import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import App from "./App";
import DashboardPage from "./pages/DashboardPage";
import KanbanPage from "./pages/KanbanPage";
import PlaceholderPage from "./pages/PlaceholderPage";
import RelatorioPage from "./pages/RelatorioPage";
import ResponsaveisPage from "./pages/ResponsaveisPage";
import AjudaPage from "./pages/AjudaPage";
import UsuariosPage from "./pages/UsuariosPage";
import FinanceiroPage from "./pages/FinanceiroPage";
import AdministracaoPage from "./pages/AdministracaoPage";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />}>
          <Route index element={<DashboardPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="kanban" element={<KanbanPage />} />
          <Route path="relatorio" element={<RelatorioPage />} />
          <Route path="responsaveis" element={<ResponsaveisPage />} />
          <Route path="usuarios" element={<UsuariosPage />} />
          <Route path="administracao" element={<AdministracaoPage />} />
          <Route path="financeiro" element={<FinanceiroPage />} />
          <Route path="ajuda" element={<AjudaPage />} />
          <Route path="*" element={<DashboardPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
