import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import FieldSelect from "@/components/FieldSelect";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberTicker } from "@/components/ui/number-ticker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { errMsg, qs } from "@/lib/format";
import { PERFIL_LABEL, isAdmin, useCatalogos, useMe } from "@/lib/hooks";
import type { Config, Militar, MilitarPage, UserOut } from "@/lib/types";

const Auditoria = lazy(() => import("@/pages/Auditoria"));

type Row = Record<string, unknown> & { id: string };
interface FieldDef {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "bool" | "password";
  options?: { value: string; label: string }[];
  lockOnEdit?: boolean;
  required?: boolean;
  placeholder?: string;
}

function CrudTab({ title, rows, fields, endpoint, invalidateKey, canEdit, canDelete, testId, display }: {
  title: string; rows: Row[]; fields: FieldDef[]; endpoint: string; invalidateKey: string; canEdit: boolean; canDelete?: boolean; testId: string;
  display: { key: string; label: string; render?: (r: Row) => string }[];
}) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Row | null>(null);
  const [deletar, setDeletar] = useState<Row | null>(null);
  const [vals, setVals] = useState<Record<string, unknown>>({});
  const [filtro, setFiltro] = useState("");
  const open = (r: Row | null, isNew = false) => {
    if (!canEdit) return;
    setEdit(isNew ? ({ id: "" } as Row) : r);
    const init: Record<string, unknown> = {};
    for (const f of fields) init[f.key] = r ? r[f.key] ?? "" : f.type === "bool" ? true : "";
    setVals(init);
  };
  const mut = useMutation({
    mutationFn: () => {
      if (!canEdit) throw new Error("Seu perfil não tem permissão para alterar estes registros.");
      const body: Record<string, unknown> = {};
      for (const f of fields) {
        const v = vals[f.key];
        if (f.required && !String(v ?? "").trim()) {
          throw new Error(`Informe o campo "${f.label}"`);
        }
        body[f.key] =
          f.type === "number"
            ? v === "" || v === null
              ? null
              : Number(v)
            : f.type === "password"
              ? v
                ? v
                : null
              : typeof v === "string"
                ? v.trim()
                : v;
      }
      return edit?.id ? apiPut(`${endpoint}/${edit.id}`, body) : apiPost(endpoint, body);
    },
    onSuccess: () => {
      toast.success("Registro salvo");
      void qc.invalidateQueries({ queryKey: [invalidateKey] });
      void qc.invalidateQueries({ queryKey: ["usuarios"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
      void qc.invalidateQueries({ queryKey: ["catalogos"] });
      void qc.invalidateQueries({ queryKey: ["auditoria"] });
      void qc.invalidateQueries({ queryKey: ["meta"] });
      setEdit(null);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => {
      if (!canDelete) throw new Error("Seu perfil não tem permissão para excluir registros.");
      return apiDelete(`${endpoint}/${id}`);
    },
    onSuccess: () => {
      toast.success("Registro excluído com sucesso");
      void qc.invalidateQueries({ queryKey: [invalidateKey] });
      void qc.invalidateQueries({ queryKey: ["usuarios"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
      void qc.invalidateQueries({ queryKey: ["catalogos"] });
      void qc.invalidateQueries({ queryKey: ["auditoria"] });
      void qc.invalidateQueries({ queryKey: ["meta"] });
      setDeletar(null);
    },
    onError: (e) => toast.error(errMsg(e, "Erro ao excluir")),
  });

  const visible = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [rows, filtro]);
  return (
    <section className="glass-panel rounded-xl border" data-testid={`${testId}-tab`}>
      <div className="flex flex-col gap-2.5 border-b border-white/[0.08] p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:p-4">
        <h3 className="font-heading font-bold text-white">
          {title}{" "}
          <span className="num text-sm text-slate-500">
            (<NumberTicker value={rows.length} triggerKey={testId} duration={650} />)
          </span>
        </h3>
        <div className="flex w-full gap-2 sm:w-auto">
          <Input placeholder="Filtrar" value={filtro} onChange={(e) => setFiltro(e.target.value)} className="h-9 sm:h-8 flex-1 sm:w-48 border-white/[0.10] bg-[#060B15]/75" data-testid={`${testId}-filter`} />
          {canEdit && <Button size="sm" className="h-9 sm:h-8 shrink-0 bg-blue-600 hover:bg-blue-700" onClick={() => open(null, true)} data-testid={`${testId}-add-button`}><Plus className="size-4" /> Adicionar</Button>}
        </div>
      </div>
      <div className="max-h-[560px] overflow-auto">
        <Table>
          <TableHeader><TableRow className="border-white/[0.08] hover:bg-transparent">
            {display.map((d) => <TableHead key={d.key} className="sticky top-0 bg-[#080E1B] text-[11px] uppercase text-slate-400">{d.label}</TableHead>)}
            {canEdit && <TableHead className="sticky top-0 bg-[#080E1B] text-right text-[11px] uppercase text-slate-400">Ações</TableHead>}
          </TableRow></TableHeader>
          <TableBody>
            {visible.map((r) => (
              <TableRow key={r.id} className="border-white/[0.06] hover:bg-white/[0.04]">
                {display.map((d) => <TableCell key={d.key} className="py-2 text-slate-200">{d.render ? d.render(r) : String(r[d.key] ?? "—")}</TableCell>)}
                {canEdit && (
                  <TableCell className="py-2 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon-sm" variant="ghost" onClick={() => open(r)} data-testid={`${testId}-edit-${r.id}`} title="Editar">
                        <Pencil className="size-4" />
                      </Button>
                      {canDelete && (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                          onClick={() => setDeletar(r)}
                          data-testid={`${testId}-delete-${r.id}`}
                          title="Excluir"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="glass-dialog border" data-testid={`${testId}-dialog`}>
          <DialogHeader><DialogTitle className="text-white">{edit?.id ? "Editar" : "Adicionar"} — {title}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {fields.map((f) => (
              <div key={f.key} className="space-y-1.5">
                {f.type === "bool" ? (
                  <label className="flex items-center gap-2 text-sm text-slate-300">
                    <Checkbox checked={Boolean(vals[f.key])} onCheckedChange={(c) => setVals({ ...vals, [f.key]: Boolean(c) })} data-testid={`${testId}-field-${f.key}`} /> {f.label}
                  </label>
                ) : (
                  <>
                    <Label>{f.label}</Label>
                    {f.type === "select" ? (
                      <FieldSelect testId={`${testId}-field-${f.key}`} value={String(vals[f.key] ?? "")} onChange={(v) => setVals({ ...vals, [f.key]: v })} options={f.options ?? []} />
                    ) : (
                      <Input type={f.type === "password" ? "password" : f.type} disabled={!!edit?.id && f.lockOnEdit} value={String(vals[f.key] ?? "")}
                        onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} data-testid={`${testId}-field-${f.key}`}
                        placeholder={f.placeholder ?? (f.type === "password" && edit?.id ? "Deixe em branco para manter" : undefined)} />
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
          <DialogFooter className="flex items-center justify-between">
            {edit?.id && canDelete ? (
              <Button
                type="button"
                variant="ghost"
                className="text-red-400 hover:text-red-300 hover:bg-red-500/10 mr-auto"
                onClick={() => {
                  const toDel = edit;
                  setEdit(null);
                  setDeletar(toDel);
                }}
              >
                <Trash2 className="size-4 mr-1" /> Excluir
              </Button>
            ) : <div />}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEdit(null)} data-testid={`${testId}-cancel`}>Cancelar</Button>
              <Button className="bg-blue-600 hover:bg-blue-700" disabled={mut.isPending} onClick={() => mut.mutate()} data-testid={`${testId}-save`}>Salvar</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog for Deletion */}
      <Dialog open={!!deletar} onOpenChange={(o) => !o && setDeletar(null)}>
        <DialogContent className="glass-dialog border" data-testid={`${testId}-delete-dialog`}>
          <DialogHeader>
            <DialogTitle className="text-white">Confirmar Exclusão</DialogTitle>
          </DialogHeader>
          <div className="py-2 text-sm text-slate-300">
            <p>
              Tem certeza que deseja excluir permanentemente o registro{" "}
              <strong className="text-white">{String(deletar?.nome ?? deletar?.codigo ?? "selecionado")}</strong>?
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Esta ação removerá o registro dos catálogos do sistema.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletar(null)}>Cancelar</Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              disabled={delMut.isPending}
              onClick={() => deletar?.id && delMut.mutate(deletar.id)}
              data-testid={`${testId}-confirm-delete`}
            >
              {delMut.isPending ? "Excluindo..." : "Confirmar Exclusão"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ExcluirCadastrosTab() {
  const qc = useQueryClient();
  const [buscaInput, setBuscaInput] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [alvo, setAlvo] = useState<Militar | null>(null);
  const [confirmacaoMatricula, setConfirmacaoMatricula] = useState("");

  useEffect(() => {
    const trimmed = buscaInput.trim();
    if (!trimmed) {
      setBuscaAplicada("");
      return;
    }
    const timer = window.setTimeout(() => {
      setBuscaAplicada(trimmed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [buscaInput]);

  const termoValido = buscaAplicada.length >= 2;

  const resultado = useQuery({
    queryKey: ["militares", "exclusao-config", buscaAplicada],
    queryFn: () =>
      apiGet<MilitarPage>(
        `/militares${qs({
          q: buscaAplicada,
          page: 1,
          page_size: 25,
          sort: "nome_completo",
          direction: "asc",
        })}`
      ),
    enabled: termoValido,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const excluirMut = useMutation({
    mutationFn: (m: Militar) => apiDelete(`/militares/${m.id}`),
    onSuccess: (_data, m) => {
      toast.success(`Cadastro de ${m.nome_completo} excluído permanentemente.`);
      setAlvo(null);
      setConfirmacaoMatricula("");
      void qc.invalidateQueries({ queryKey: ["militares"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["auditoria"] });
      void qc.invalidateQueries({ queryKey: ["meta"] });
    },
    onError: (err) => {
      toast.error(errMsg(err, "Erro ao excluir cadastro do militar"));
    },
  });

  const abrirConfirmacao = (m: Militar) => {
    setAlvo(m);
    setConfirmacaoMatricula("");
  };

  const matriculaEsperada = (alvo?.matricula ?? "").trim().toLowerCase();
  const matriculaConferida = Boolean(
    alvo && confirmacaoMatricula.trim().toLowerCase() === matriculaEsperada
  );

  const items = resultado.data?.items ?? [];
  const total = resultado.data?.total ?? 0;

  return (
    <div className="space-y-4" data-testid="excluir-cadastros-tab">
      <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-400" />
          <div>
            <h4 className="text-sm font-bold text-red-200">Área Restrita — Exclusão Definitiva de Cadastros</h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Esta área é exclusiva para administradores. Pesquise pelo <strong>nome completo</strong> ou pela <strong>matrícula</strong> do militar temporário (ativo ou desligado) para localizar o registro e efetuar a exclusão permanente do sistema.
            </p>
          </div>
        </div>
      </div>

      <section className="glass-panel rounded-xl border">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setBuscaAplicada(buscaInput.trim());
          }}
          className="flex flex-col gap-2.5 border-b border-white/[0.08] p-3.5 sm:flex-row sm:items-center sm:p-4"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <Input
              value={buscaInput}
              onChange={(e) => setBuscaInput(e.target.value)}
              placeholder="Pesquisar militar por nome ou matrícula..."
              className="h-10 border-white/[0.10] bg-[#060B15]/75 pl-9 pr-9 text-slate-100"
              data-testid="excluir-cadastros-search"
            />
            {buscaInput && (
              <button
                type="button"
                onClick={() => {
                  setBuscaInput("");
                  setBuscaAplicada("");
                }}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Button
            type="submit"
            className="h-10 shrink-0 bg-blue-600 px-4 text-white hover:bg-blue-700"
            data-testid="excluir-cadastros-search-button"
          >
            <Search className="size-4" /> Pesquisar
          </Button>
        </form>

        {!termoValido ? (
          <div className="px-4 py-10 text-center text-sm text-slate-400">
            Digite ao menos 2 caracteres do nome ou da matrícula para localizar um cadastro.
          </div>
        ) : resultado.isLoading ? (
          <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-400">
            <Loader2 className="size-4 animate-spin text-blue-400" />
            <span>Buscando cadastros...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-400">
            Nenhum militar encontrado para <span className="font-medium text-slate-200">"{buscaAplicada}"</span>.
          </div>
        ) : (
          <>
            <div className="border-b border-white/[0.06] px-4 py-2 text-xs text-slate-400">
              {total === 1
                ? "1 cadastro encontrado"
                : total > items.length
                  ? `Mostrando ${items.length} de ${total} cadastros encontrados — refine o termo para localizar mais rápido.`
                  : `${total} cadastros encontrados`}
            </div>
            <div className="max-h-[520px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/[0.08] hover:bg-transparent">
                    <TableHead className="sticky top-0 bg-[#080E1B] text-[11px] uppercase text-slate-400">Matrícula</TableHead>
                    <TableHead className="sticky top-0 bg-[#080E1B] text-[11px] uppercase text-slate-400">Nome completo</TableHead>
                    <TableHead className="sticky top-0 bg-[#080E1B] text-[11px] uppercase text-slate-400">Cargo</TableHead>
                    <TableHead className="sticky top-0 bg-[#080E1B] text-[11px] uppercase text-slate-400">Lotação</TableHead>
                    <TableHead className="sticky top-0 bg-[#080E1B] text-[11px] uppercase text-slate-400">Situação</TableHead>
                    <TableHead className="sticky top-0 bg-[#080E1B] text-right text-[11px] uppercase text-slate-400">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((m) => (
                    <TableRow key={m.id} className="border-white/[0.06] hover:bg-white/[0.04]">
                      <TableCell className="num py-2.5 text-[13px] text-blue-300">{m.matricula}</TableCell>
                      <TableCell className="py-2.5">
                        <Link
                          to={`/temporarios/${m.id}`}
                          className="font-medium text-slate-100 hover:text-blue-300"
                        >
                          {m.nome_completo}
                        </Link>
                      </TableCell>
                      <TableCell className="py-2.5 text-slate-300">{m.cargo_nome}</TableCell>
                      <TableCell className="py-2.5 text-slate-300">{m.lotacao_nome}</TableCell>
                      <TableCell className="py-2.5">
                        <StatusBadge status={m.status} />
                      </TableCell>
                      <TableCell className="py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => abrirConfirmacao(m)}
                          className="h-8 border-red-500/35 bg-red-500/10 text-xs text-red-300 hover:border-red-500/55 hover:bg-red-500/20 hover:text-white"
                          data-testid={`config-delete-militar-${m.matricula}`}
                        >
                          <Trash2 className="size-3.5" /> Excluir
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </section>

      <Dialog
        open={!!alvo}
        onOpenChange={(open) => {
          if (!open && !excluirMut.isPending) {
            setAlvo(null);
            setConfirmacaoMatricula("");
          }
        }}
      >
        <DialogContent className="glass-dialog border text-white sm:max-w-md" data-testid="config-delete-militar-dialog">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-red-400">Confirmar Exclusão Permanente</DialogTitle>
            <DialogDescription className="text-slate-300">
              Esta ação removerá definitivamente o cadastro de{" "}
              <strong className="text-white">{alvo?.nome_completo}</strong> do banco de dados oficial do Firestore e não poderá ser desfeita.
            </DialogDescription>
          </DialogHeader>

          {alvo && (
            <div className="space-y-3 py-1">
              <div className="rounded-lg border border-white/[0.08] bg-[#060B15]/80 p-3 text-xs space-y-1">
                <p className="text-slate-400">
                  Matrícula: <span className="num font-semibold text-blue-300">{alvo.matricula}</span>
                </p>
                <p className="text-slate-400">
                  Cargo: <span className="text-slate-200">{alvo.cargo_nome}</span>
                </p>
                <p className="text-slate-400">
                  Lotação: <span className="text-slate-200">{alvo.lotacao_nome}</span>
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirmar-matricula-exclusao" className="text-xs text-slate-300">
                  Para confirmar, digite a matrícula <span className="num font-bold text-white">{alvo.matricula}</span>:
                </Label>
                <Input
                  id="confirmar-matricula-exclusao"
                  value={confirmacaoMatricula}
                  onChange={(e) => setConfirmacaoMatricula(e.target.value)}
                  placeholder={alvo.matricula}
                  autoComplete="off"
                  className="num border-white/[0.12] bg-[#060B15]/80 text-white"
                  data-testid="config-delete-militar-confirm-input"
                />
              </div>
            </div>
          )}

          <DialogFooter className="mt-2 flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setAlvo(null);
                setConfirmacaoMatricula("");
              }}
              disabled={excluirMut.isPending}
              className="border-white/[0.12] bg-white/[0.05] text-slate-300 hover:bg-white/[0.10] hover:text-white"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => alvo && excluirMut.mutate(alvo)}
              disabled={!matriculaConferida || excluirMut.isPending}
              className="bg-red-600 text-white hover:bg-red-700 disabled:opacity-45"
              data-testid="config-delete-militar-confirm-button"
            >
              {excluirMut.isPending ? "Excluindo..." : "Confirmar Exclusão"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const ativoCol = { key: "ativo", label: "Ativo", render: (r: Row) => (r.ativo ? "Sim" : "Não") };

export default function Configuracoes() {
  const me = useMe();
  const cat = useCatalogos();
  const qc = useQueryClient();
  const admin = isAdmin(me.data);
  const c = cat.data;
  const [alerta, setAlerta] = useState<string>("");
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") || "geral";
  const baseTabs = ["geral", "categorias", "cargos", "lotacoes", "comandos-regionais", "editais", "motivos"];
  const validTabs = admin ? [...baseTabs, "usuarios", "auditoria", "excluir-cadastros"] : baseTabs;
  const currentTab = validTabs.includes(rawTab) ? rawTab : "geral";

  const usuarios = useQuery({
    queryKey: ["usuarios"],
    queryFn: () => apiGet<UserOut[]>("/usuarios"),
    enabled: admin && currentTab === "usuarios",
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const saveCfg = useMutation({
    mutationFn: (b: Config) => {
      if (!admin) throw new Error("Acesso restrito a administradores.");
      return apiPut<Config>("/config", b);
    },
    onSuccess: () => {
      toast.success("Configuração salva");
      void qc.invalidateQueries({ queryKey: ["catalogos"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["meta"] });
      void qc.invalidateQueries({ queryKey: ["militares"] });
      void qc.invalidateQueries({ queryKey: ["auditoria"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const catOpts = (c?.categorias ?? []).map((x) => ({ value: x.codigo, label: x.nome }));
  const catNome = (cod: unknown) => c?.categorias.find((x) => x.codigo === cod)?.nome ?? String(cod);
  const crOpts = (c?.comandos_regionais ?? []).filter((x) => x.ativo).map((x) => ({ value: x.id, label: x.nome }));
  const crNome = (id: unknown) => (id ? (c?.comandos_regionais ?? []).find((x) => x.id === id)?.nome ?? String(id) : "—");

  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">Administração</p>
        <h2 className="font-heading text-xl font-extrabold text-white sm:text-2xl md:text-3xl" data-testid="page-title">Configurações e Usuários</h2>
        {!admin && <p className="text-xs sm:text-sm text-amber-300" data-testid="config-readonly">Somente o perfil Administrador pode alterar configurações. Você está em modo de consulta.</p>}
      </div>
      <Tabs value={currentTab} onValueChange={(val) => setSearchParams({ tab: val })}>
        <TabsList className="flex h-auto w-full max-w-full flex-nowrap justify-start gap-1 overflow-x-auto scrollbar-none p-1 sm:w-fit sm:flex-wrap">
          <TabsTrigger value="geral" className="shrink-0" data-testid="config-tab-geral">Geral</TabsTrigger>
          <TabsTrigger value="categorias" className="shrink-0" data-testid="config-tab-categorias">Categorias</TabsTrigger>
          <TabsTrigger value="cargos" className="shrink-0" data-testid="config-tab-cargos">Cargos</TabsTrigger>
          <TabsTrigger value="lotacoes" className="shrink-0" data-testid="config-tab-lotacoes">Lotações</TabsTrigger>
          <TabsTrigger value="comandos-regionais" className="shrink-0" data-testid="config-tab-comandos-regionais">Comandos Regionais</TabsTrigger>
          <TabsTrigger value="editais" className="shrink-0" data-testid="config-tab-editais">Editais</TabsTrigger>
          <TabsTrigger value="motivos" className="shrink-0" data-testid="config-tab-motivos">Motivos</TabsTrigger>
          {admin && <TabsTrigger value="usuarios" className="shrink-0" data-testid="config-tab-usuarios">Usuários</TabsTrigger>}
          {admin && <TabsTrigger value="auditoria" className="shrink-0" data-testid="config-tab-auditoria">Auditoria</TabsTrigger>}
          {admin && <TabsTrigger value="excluir-cadastros" className="shrink-0" data-testid="config-tab-excluir-cadastros">Exclusão de Cadastros</TabsTrigger>}
        </TabsList>
        <TabsContent value="geral" className="mt-4">
          <section className="glass-panel max-w-lg space-y-3 rounded-xl border p-5">
            <Label>Prazo de alerta de vencimento de contrato (dias)</Label>
            <div className="flex gap-2">
              <Input type="number" min={1} max={365} className="num w-32" disabled={!admin} value={alerta || String(c?.config.alerta_dias ?? "")}
                onChange={(e) => setAlerta(e.target.value)} data-testid="config-alerta-dias-input" />
              {admin && <Button className="bg-blue-600 hover:bg-blue-700" onClick={() => saveCfg.mutate({ alerta_dias: Number(alerta || c?.config.alerta_dias) })} data-testid="config-save-button">Salvar</Button>}
            </div>
            <p className="text-xs text-slate-400">Contratos ativos que vencem dentro deste prazo são destacados em amarelo. Contratos vencidos nunca geram desligamento automático.</p>
          </section>
        </TabsContent>
        <TabsContent value="categorias" className="mt-4">
          <CrudTab title="Categorias (seções do menu)" testId="categorias" endpoint="/categorias" invalidateKey="catalogos" canEdit={admin} canDelete={admin}
            rows={(c?.categorias ?? []) as unknown as Row[]}
            fields={[{ key: "codigo", label: "Código (ex.: BOMBEIRO_CIVIL)", type: "text", lockOnEdit: true }, { key: "nome", label: "Nome", type: "text" }, { key: "ordem", label: "Ordem no menu", type: "number" }, { key: "ativo", label: "Ativa", type: "bool" }]}
            display={[{ key: "codigo", label: "Código" }, { key: "nome", label: "Nome" }, { key: "ordem", label: "Ordem" }, ativoCol]} />
        </TabsContent>
        <TabsContent value="cargos" className="mt-4">
          <CrudTab title="Cargos" testId="cargos" endpoint="/cargos" invalidateKey="catalogos" canEdit={admin} canDelete={admin}
            rows={(c?.cargos ?? []) as unknown as Row[]}
            fields={[{ key: "nome", label: "Nome do cargo", type: "text" }, { key: "categoria", label: "Categoria", type: "select", options: catOpts }, { key: "ativo", label: "Ativo", type: "bool" }]}
            display={[{ key: "nome", label: "Cargo" }, { key: "categoria", label: "Categoria", render: (r) => catNome(r.categoria) }, ativoCol]} />
        </TabsContent>
        <TabsContent value="lotacoes" className="mt-4">
          <CrudTab title="Lotações / UBM" testId="lotacoes" endpoint="/lotacoes" invalidateKey="catalogos" canEdit={admin} canDelete={admin}
            rows={(c?.lotacoes ?? []) as unknown as Row[]}
            fields={[
              { key: "nome", label: "Nome", type: "text" },
              { key: "tipo", label: "Tipo", type: "select", options: [{ value: "UBM", label: "UBM" }, { value: "ADMINISTRATIVA", label: "Unidade administrativa" }] },
              { key: "comando_regional_id", label: "Comando Regional", type: "select", options: crOpts },
              { key: "ativo", label: "Ativa", type: "bool" },
            ]}
            display={[
              { key: "nome", label: "Lotação" },
              { key: "tipo", label: "Tipo" },
              { key: "comando_regional_id", label: "Comando Regional", render: (r) => crNome(r.comando_regional_id) },
              ativoCol,
            ]} />
        </TabsContent>
        <TabsContent value="comandos-regionais" className="mt-4">
          <CrudTab title="Comandos Regionais (CRBM)" testId="comandos-regionais" endpoint="/comandos-regionais" invalidateKey="catalogos" canEdit={admin} canDelete={admin}
            rows={(c?.comandos_regionais ?? []) as unknown as Row[]}
            fields={[
              { key: "nome", label: "Nome do Comando Regional", type: "text", required: true, placeholder: "Ex.: 8º CRBM — Município" },
              { key: "ativo", label: "Ativo", type: "bool" },
            ]}
            display={[{ key: "nome", label: "Comando Regional" }, ativoCol]} />
        </TabsContent>
        <TabsContent value="editais" className="mt-4">
          <CrudTab title="Editais / processos seletivos" testId="editais" endpoint="/editais" invalidateKey="catalogos" canEdit={admin} canDelete={admin}
            rows={(c?.editais ?? []) as unknown as Row[]}
            fields={[{ key: "nome", label: "Identificação", type: "text" }, { key: "ano", label: "Ano", type: "number" }, { key: "descricao", label: "Informações adicionais", type: "text" }, { key: "ativo", label: "Ativo", type: "bool" }]}
            display={[{ key: "nome", label: "Edital" }, { key: "ano", label: "Ano" }, { key: "descricao", label: "Informações" }, ativoCol]} />
        </TabsContent>
        <TabsContent value="motivos" className="mt-4">
          <CrudTab title="Motivos de desligamento" testId="motivos" endpoint="/motivos" invalidateKey="catalogos" canEdit={admin} canDelete={admin}
            rows={(c?.motivos ?? []) as unknown as Row[]}
            fields={[{ key: "nome", label: "Motivo", type: "text" }, { key: "ativo", label: "Ativo", type: "bool" }]}
            display={[{ key: "nome", label: "Motivo" }, ativoCol]} />
        </TabsContent>
        {admin && (
          <TabsContent value="usuarios" className="mt-4 space-y-4">
            <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 p-4">
              <h4 className="text-sm font-bold text-blue-200">Gestão Multiusuário e Controle de Acessos</h4>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                • <strong>Novos Usuários:</strong> Qualquer pessoa que criar uma conta ou entrar pelo Google recebe automaticamente a permissão <span className="font-semibold text-amber-300">Consulta</span> (visualização de quadros, filtros e relatórios).<br />
                • <strong>Aprovação de Administrador:</strong> Para conceder permissão de edição ou gestão a um colega, clique no botão <span className="font-semibold text-blue-300">Editar</span> na linha do usuário e altere o Perfil para <span className="font-semibold text-emerald-300">Administrador</span> ou <span className="font-semibold text-blue-300">Gestor de Pessoal</span>.<br />
                • <strong>Sincronização em Tempo Real:</strong> Todas as alterações nos cadastros e permissões são salvas na nuvem e propagadas instantaneamente para todos os dispositivos conectados.
              </p>
            </div>
            <CrudTab title="Usuários Cadastrados" testId="usuarios" endpoint="/usuarios" invalidateKey="usuarios" canEdit canDelete={admin}
              rows={(usuarios.data ?? []) as unknown as Row[]}
              fields={[
                { key: "nome", label: "Nome", type: "text" }, { key: "email", label: "E-mail", type: "text" },
                { key: "perfil", label: "Perfil", type: "select", options: Object.entries(PERFIL_LABEL).map(([value, label]) => ({ value, label })) },
                { key: "senha", label: "Senha (mín. 8, letras e números)", type: "password" }, { key: "ativo", label: "Ativo", type: "bool" },
              ]}
              display={[{ key: "nome", label: "Nome" }, { key: "email", label: "E-mail" }, { key: "perfil", label: "Perfil", render: (r) => PERFIL_LABEL[String(r.perfil)] || (String(r.perfil) === "ADMIN" ? "Administrador" : String(r.perfil) === "GESTOR" ? "Gestor de Pessoal" : "Consulta") }, ativoCol]} />
            <p className="mt-2 text-xs text-slate-500">Perfis: Administrador (usuários, configurações, reativações) · Gestor de Pessoal (cadastro, edição, importação, desligamentos) · Consulta (somente leitura).</p>
          </TabsContent>
        )}
        {admin && (
          <TabsContent value="auditoria" className="mt-4" data-testid="auditoria-tab">
            {currentTab === "auditoria" && (
              <Suspense
                fallback={
                  <div className="glass-panel flex items-center justify-center rounded-xl border p-10">
                    <Loader2 className="size-6 animate-spin text-blue-400" />
                  </div>
                }
              >
                <Auditoria />
              </Suspense>
            )}
          </TabsContent>
        )}
        {admin && (
          <TabsContent value="excluir-cadastros" className="mt-4">
            <ExcluirCadastrosTab />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
