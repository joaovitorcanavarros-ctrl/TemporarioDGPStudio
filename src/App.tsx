import { Component, Suspense, lazy, type ErrorInfo, type ReactNode } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import AppShell from "@/components/AppShell";
import MeshDriftBackground from "@/components/MeshDriftBackground";
import { SystemEntryProvider } from "@/components/SystemEntrySplash";

const Configuracoes = lazy(() => import("@/pages/Configuracoes"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Desligamentos = lazy(() => import("@/pages/Desligamentos"));
const Importacao = lazy(() => import("@/pages/Importacao"));
const Login = lazy(() => import("@/pages/Login"));
const MilitarDetalhe = lazy(() => import("@/pages/MilitarDetalhe"));
const MilitarForm = lazy(() => import("@/pages/MilitarForm"));
const Relatorios = lazy(() => import("@/pages/Relatorios"));
const Temporarios = lazy(() => import("@/pages/Temporarios"));

function RouteFallback() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center p-6">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Erro inesperado na interface:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#03060C] p-6 text-slate-100">
          <div className="glass-panel w-full max-w-md space-y-4 rounded-2xl border p-6 text-center">
            <h2 className="font-heading text-xl font-bold text-white">Algo deu errado ao exibir esta tela</h2>
            <p className="text-sm text-slate-400">
              Recarregue a página ou retorne para a tela inicial para continuar utilizando o sistema.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="rounded-lg border border-white/10 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.12] cursor-pointer"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.href = "/";
                }}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Voltar ao início
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <AppErrorBoundary>
      <MeshDriftBackground />
      <SystemEntryProvider>
        <div className="relative z-[1] min-h-screen">
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<AppShell />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/temporarios" element={<Temporarios />} />
                <Route path="/quadro/:categoria" element={<Temporarios />} />
                <Route path="/temporarios/novo" element={<MilitarForm />} />
                <Route path="/temporarios/:id" element={<MilitarDetalhe />} />
                <Route path="/temporarios/:id/editar" element={<MilitarForm />} />
                <Route path="/desligamentos" element={<Desligamentos />} />
                <Route path="/importacao" element={<Importacao />} />
                <Route path="/relatorios" element={<Relatorios />} />
                <Route path="/auditoria" element={<Navigate to="/configuracoes?tab=auditoria" replace />} />
                <Route path="/configuracoes" element={<Configuracoes />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </div>
      </SystemEntryProvider>
    </AppErrorBoundary>
  );
}
