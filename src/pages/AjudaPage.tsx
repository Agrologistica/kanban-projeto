import { useState } from "react";
import { useNavigate } from "react-router-dom";

const HELP_ITEMS = [
  {
    id: "dashboard",
    title: "1. Dashboard — Visão Geral",
    route: "/dashboard",
    tone: "green",
    content: [
      "O Dashboard é a tela inicial do sistema. Nele você encontra:",
      "Cartões de status com a quantidade de atividades em cada fase.",
      "Gráfico por status para visualizar a distribuição das tarefas.",
      "Concluídas este mês para acompanhar a produtividade.",
      "Calendário com os prazos e indicadores de atraso."
    ],
    alert: "Cartões com atividades atrasadas piscam para chamar atenção."
  },
  {
    id: "kanban",
    title: "2. Kanban — Gerenciamento de Tarefas",
    route: "/kanban",
    tone: "purple",
    content: [
      "O quadro Kanban organiza as atividades em colunas por status:",
      "A fazer, Fazendo, Pendente, Atrasado e Feito.",
      "Arraste e solte os cartões para atualizar o status.",
      "Use o botão Nova Atividade para criar novas tarefas."
    ],
    tips: [
      "Arrastar e soltar atualiza automaticamente o status.",
      "O prazo mostra quantos dias faltam para a conclusão."
    ]
  },
  {
    id: "relatorio",
    title: "3. Relatório — Listagem Detalhada",
    route: "/relatorio",
    tone: "green",
    content: [
      "A tela de Relatório exibe as atividades em formato de lista.",
      "Use o filtro de status para encontrar tarefas específicas.",
      "Clique na seta para avançar o status seguindo o fluxo."
    ],
    alert: "Os botões de editar e excluir são visíveis apenas para administradores."
  },
  {
    id: "responsaveis",
    title: "4. Responsáveis — Cadastro de Membros",
    route: "/responsaveis",
    tone: "green",
    content: [
      "Cadastre as pessoas que serão atribuídas às atividades.",
      "Cada responsavel possui nome, cargo e foto.",
      "Ao criar uma atividade, selecione um responsável da lista."
    ]
  },
  {
    id: "permissoes",
    title: "5. Permissões e Controle de Acesso",
    route: "/ajuda",
    tone: "red",
    content: [
      "O sistema possui dois tipos de usuários com permissões diferentes.",
      "Admins podem editar, excluir e gerenciar responsáveis.",
      "Usuários comuns têm acesso apenas às funcionalidades básicas."
    ],
    table: [
      { action: "Ver atividades", admin: true, user: true },
      { action: "Criar atividades", admin: true, user: true },
      { action: "Mover no Kanban", admin: true, user: true },
      { action: "Editar atividades", admin: true, user: false },
      { action: "Excluir atividades", admin: true, user: false },
      { action: "Gerenciar responsáveis", admin: true, user: false }
    ],
    hint: "Seu tipo de acesso aparece no menu lateral, abaixo do e-mail."
  }
];

export default function AjudaPage() {
  const navigate = useNavigate();
  const [openId, setOpenId] = useState<string | null>("dashboard");

  return (
    <div className="ajuda-page">
      <div className="ajuda-header">
        <div className="ajuda-title">
          <span className="ajuda-icon">?</span>
          <div>
            <h1>Central de Ajuda</h1>
            <p>Guia completo de uso do sistema</p>
          </div>
        </div>
      </div>

      <div className="ajuda-list">
        {HELP_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          return (
            <div
              key={item.id}
              className={`ajuda-card ajuda-${item.tone}`}
              onClick={() => {
                if (!isOpen) setOpenId(item.id);
              }}
            >
              <div className="ajuda-card-header">
                <div className="ajuda-card-left">
                  <span className="ajuda-card-icon">≡</span>
                  <span>{item.title}</span>
                </div>
                <div className="ajuda-card-actions">
                  <button
                    className="ajuda-link"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      navigate(item.route);
                    }}
                  >
                    Abrir
                  </button>
                  <button
                    className="ajuda-chevron"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setOpenId(isOpen ? null : item.id);
                    }}
                  >
                    {isOpen ? "˅" : ">"}
                  </button>
                </div>
              </div>
              {isOpen ? (
                <div className="ajuda-card-body">
                  <ul>
                    {item.content.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>

                  {item.tips ? (
                    <div className="ajuda-tip">
                      {item.tips.map((tip) => (
                        <div key={tip}>{tip}</div>
                      ))}
                    </div>
                  ) : null}

                  {item.alert ? (
                    <div className="ajuda-alert">{item.alert}</div>
                  ) : null}

                  {item.table ? (
                    <div className="ajuda-table">
                      <div className="ajuda-table-row header">
                        <span>Acao</span>
                        <span>Admin</span>
                        <span>Usuario</span>
                      </div>
                      {item.table.map((row) => (
                        <div key={row.action} className="ajuda-table-row">
                          <span>{row.action}</span>
                          <span>{row.admin ? "✓" : "✕"}</span>
                          <span>{row.user ? "✓" : "✕"}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {item.hint ? (
                    <div className="ajuda-hint">{item.hint}</div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
