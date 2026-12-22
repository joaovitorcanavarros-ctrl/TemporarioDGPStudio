import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Download, FileUp, ListChecks, RotateCcw, Table2, X } from "lucide-react";
import FieldSelect from "@/components/FieldSelect";
import ImportUploadDropzone, { type UploadAnimPhase } from "@/components/ImportUploadDropzone";
import { useInvalidateMilitares } from "@/components/MilitarDialogs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NumberTicker } from "@/components/ui/number-ticker";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiPost } from "@/lib/api";
import { downloadText, errMsg, toCsv } from "@/lib/format";
import { podeEditar, useMe } from "@/lib/hooks";
import type { ImportAnalise, ImportLinha, ImportResultado, ImportValidacao, ImportValidarIn } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEPS = [
  { n: 1, label: "Selecionar arquivo", icon: FileUp },
  { n: 2, label: "Visualizar e mapear", icon: Table2 },
  { n: 3, label: "Validar", icon: ListChecks },
  { n: 4, label: "Confirmar", icon: CheckCircle2 },
];
const ACAO_STYLE: Record<ImportLinha["acao"], string> = {
  INSERIR: "bg-emerald-500/15 text-emerald-300",
  ATUALIZAR: "bg-blue-500/15 text-blue-300",
  IGNORAR: "bg-slate-500/15 text-slate-300",
  REJEITAR: "bg-red-500/15 text-red-300",
};

export default function Importacao() {
  const me = useMe();
  const canEdit = podeEditar(me.data);
  const invalidate = useInvalidateMilitares();
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<{ name: string; content: string } | null>(null);
  const [analise, setAnalise] = useState<ImportAnalise | null>(null);
  const [headerRow, setHeaderRow] = useState("");
  const [mapping, setMapping] = useState<Record<string, number | null>>({});
  const [val, setVal] = useState<ImportValidacao | null>(null);
  const [aprovar, setAprovar] = useState<Set<string>>(new Set());
  const [filtro, setFiltro] = useState("TODOS");
  const [res, setRes] = useState<ImportResultado | null>(null);
  const [previewMode, setPreviewMode] = useState<"mapeadas" | "planilha">("mapeadas");
  const [uploadPhase, setUploadPhase] = useState<UploadAnimPhase>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);

  const pendingAnaliseRef = useRef<ImportAnalise | null>(null);
  const waitingForApiRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);

  const clearAnim = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    waitingForApiRef.current = false;
  }, []);

  useEffect(() => clearAnim, [clearAnim]);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  const finishUploadSequence = useCallback(
    (a: ImportAnalise) => {
      const prefersReduced =
        typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setUploadProgress(100);
      setUploadPhase("complete_fill");
      schedule(() => {
        setUploadPhase("success");
        schedule(() => {
          setAnalise(a);
          setMapping(a.mapeamento);
          setHeaderRow(a.linha_cabecalho ? String(a.linha_cabecalho) : "");
          setUploadPhase("idle");
          setUploadProgress(0);
          setStep(2);
          if (!a.linha_cabecalho) {
            toast.warning("Cabeçalho não identificado automaticamente. Informe a linha e mapeie as colunas.");
          }
        }, prefersReduced ? 220 : 820);
      }, prefersReduced ? 160 : 460);
    },
    [schedule]
  );

  const analisar = useMutation({
    mutationFn: (f: { name: string; content: string }) => {
      if (!canEdit) throw new Error("Seu perfil não permite importar dados.");
      return apiPost<ImportAnalise>("/importacao/analisar", { content: f.content, filename: f.name });
    },
    onSuccess: (a) => {
      pendingAnaliseRef.current = a;
      if (waitingForApiRef.current) {
        waitingForApiRef.current = false;
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        finishUploadSequence(a);
      }
    },
    onError: (e) => {
      clearAnim();
      pendingAnaliseRef.current = null;
      setUploadPhase("idle");
      setUploadProgress(0);
      toast.error(errMsg(e));
    },
  });
  const reanalisarCabecalho = useMutation({
    mutationFn: (linhaCabecalho: number) => {
      if (!canEdit) throw new Error("Seu perfil não permite importar dados.");
      return apiPost<ImportAnalise>("/importacao/analisar", {
        content: file?.content ?? "",
        filename: file?.name ?? "arquivo.csv",
        linha_cabecalho: linhaCabecalho,
      });
    },
    onSuccess: (a) => {
      setAnalise(a);
      setMapping(a.mapeamento);
      if (a.linha_cabecalho) setHeaderRow(String(a.linha_cabecalho));
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const body = (): ImportValidarIn => ({
    content: file?.content ?? "", filename: file?.name ?? "arquivo.csv", linha_cabecalho: Number(headerRow) || 1,
    mapeamento: mapping, aprovar_atualizacoes: Array.from(aprovar),
  });
  const validar = useMutation({
    mutationFn: () => {
      if (!canEdit) throw new Error("Seu perfil não permite importar dados.");
      return apiPost<ImportValidacao>("/importacao/validar", body());
    },
    onSuccess: (v) => { setVal(v); setAprovar(new Set()); setStep(3); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const confirmar = useMutation({
    mutationFn: () => {
      if (!canEdit) throw new Error("Seu perfil não permite importar dados.");
      return apiPost<ImportResultado>("/importacao/confirmar", body());
    },
    onSuccess: (r) => { setRes(r); setStep(4); invalidate(); toast.success("Importação concluída"); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const startUploadAnimation = useCallback(() => {
    const prefersReduced =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const absorbMs = prefersReduced ? 140 : 480;
    const uploadMs = prefersReduced ? 280 : 1080;

    setUploadProgress(0);
    setUploadPhase("absorbing");

    schedule(() => {
      setUploadPhase("uploading");
      const startedAt = performance.now();

      const tick = (now: number) => {
        const t = Math.min(1, (now - startedAt) / uploadMs);
        const eased = 1 - Math.pow(1 - t, 2.2);

        if (pendingAnaliseRef.current) {
          const pct = eased * 100;
          setUploadProgress(pct);
          if (t < 1) {
            rafRef.current = window.requestAnimationFrame(tick);
          } else {
            rafRef.current = null;
            const ready = pendingAnaliseRef.current;
            pendingAnaliseRef.current = null;
            finishUploadSequence(ready);
          }
        } else {
          const pct = Math.min(94, eased * 94);
          setUploadProgress(pct);
          if (t < 1) {
            rafRef.current = window.requestAnimationFrame(tick);
          } else {
            rafRef.current = null;
            waitingForApiRef.current = true;
          }
        }
      };

      rafRef.current = window.requestAnimationFrame(tick);
    }, absorbMs);
  }, [finishUploadSequence, schedule]);

  const onFile = (f: File | undefined) => {
    if (!f || !canEdit || uploadPhase !== "idle") return;
    if (!f.name.toLowerCase().endsWith(".csv") && f.type && !f.type.includes("csv") && f.type !== "text/plain") {
      toast.error("Formato inválido. Selecione um arquivo CSV (.csv).");
      return;
    }
    if (f.size > 8_000_000) { toast.error("Arquivo muito grande (máx. 8 MB)"); return; }

    clearAnim();
    pendingAnaliseRef.current = null;
    setFile({ name: f.name, content: "" });
    startUploadAnimation();

    const reader = new FileReader();
    reader.onerror = () => {
      clearAnim();
      setUploadPhase("idle");
      setUploadProgress(0);
      toast.error("Não foi possível ler o arquivo selecionado.");
    };
    reader.onload = () => {
      const buf = reader.result instanceof ArrayBuffer ? new Uint8Array(reader.result) : null;
      let content = "";
      if (buf) {
        const utf8Text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
        content = utf8Text.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(buf) : utf8Text;
      } else {
        content = String(reader.result ?? "");
      }
      setFile({ name: f.name, content });
      analisar.mutate({ name: f.name, content });
    };
    reader.readAsArrayBuffer(f);
  };

  const baixarRejeitados = () => {
    if (!val) return;
    const rej = val.linhas.filter((l) => l.acao === "REJEITAR");
    const campos = analise?.campos.map((c) => c.key) ?? [];
    const rows = [["Linha", ...(analise?.campos.map((c) => c.label) ?? []), "Erros"], ...rej.map((l) => [l.linha, ...campos.map((c) => l.dados[c] ?? ""), l.erros.join(" | ")])];
    downloadText(`rejeitados_${file?.name ?? "importacao"}.csv`, toCsv(rows));
  };
  const baixarRelatorio = () => {
    if (!val) return;
    const rows = [["Linha", "Matrícula", "Nome", "Ação", "Erros", "Avisos", "Diferenças"],
      ...val.linhas.map((l) => [l.linha, l.matricula, l.nome_completo, l.acao, l.erros.join(" | "), l.avisos.join(" | "), l.diferencas.map((d) => `${d.campo}: ${d.atual ?? "—"} → ${d.novo ?? "—"}`).join(" | ")])];
    downloadText(`relatorio_validacao_${file?.name ?? "importacao"}.csv`, toCsv(rows));
  };

  if (me.isLoading) {
    return <p className="glass-panel rounded-xl border p-8 text-slate-400">Verificando permissões...</p>;
  }
  if (!canEdit)
    return <p className="glass-panel rounded-xl border p-8 text-slate-400" data-testid="no-permission">Seu perfil (Consulta) não permite importar dados.</p>;

  const cols = analise ? Math.max(analise.cabecalho.length, ...analise.amostra.map((r) => r.length)) : 0;

  const detectedColumns = Array.from({ length: cols }, (_, i) => {
    const rawName = (analise?.cabecalho[i] ?? "").trim();
    const sample =
      analise?.amostra.map((r) => (r[i] ?? "").trim()).find((v) => v.length > 0) ?? "";
    return {
      index: i,
      name: rawName,
      displayName: rawName || `Coluna ${i + 1}`,
      sample,
      hasContent: rawName.length > 0 || sample.length > 0,
    };
  });

  const visibleColumns = detectedColumns.filter((col) => col.hasContent);

  const colOpts = visibleColumns.map((col) => ({
    value: String(col.index),
    label: col.name ? `${col.name} (Col. ${col.index + 1})` : `Coluna ${col.index + 1}`,
  }));

  const mappedFieldByCol = new Map<number, { key: string; label: string; obrigatorio: boolean }>();
  if (analise) {
    for (const c of analise.campos) {
      const idx = mapping[c.key];
      if (idx !== null && idx !== undefined) {
        mappedFieldByCol.set(idx, c);
      }
    }
  }

  const mappedFieldsCount = analise
    ? analise.campos.filter((c) => mapping[c.key] !== null && mapping[c.key] !== undefined).length
    : 0;

  const linhas = (val?.linhas ?? []).filter((l) => filtro === "TODOS" || l.acao === filtro);
  const nAtualizar = val?.linhas.filter((l) => l.acao === "ATUALIZAR").length ?? 0;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">Migração e atualização</p>
        <h2 className="font-heading text-2xl font-extrabold text-white sm:text-3xl" data-testid="page-title">Importação de Dados</h2>
        <p className="text-sm text-slate-400">CSV em UTF-8 com separador vírgula, ponto e vírgula ou tabulação. Linhas de título antes do cabeçalho são ignoradas. Novos registros entram como ATIVO.</p>
      </div>

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="import-steps">
        {STEPS.map((s) => (
          <li key={s.n} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
            step === s.n ? "border-blue-500/60 bg-blue-500/12 text-white backdrop-blur-md" : step > s.n ? "border-emerald-500/30 bg-emerald-500/[0.05] text-emerald-300 backdrop-blur-md" : "border-white/[0.10] bg-[#09101E]/55 text-slate-400")}
            data-testid={`import-step-${s.n}`}>
            <s.icon className="size-4" /> <span className="num text-xs">{s.n}.</span> {s.label}
          </li>
        ))}
      </ol>

      {step === 1 && (
        <ImportUploadDropzone
          phase={uploadPhase}
          progress={uploadProgress}
          fileName={file?.name ?? null}
          disabled={!canEdit}
          onSelectFile={onFile}
        />
      )}

      {step === 2 && analise && (
        <div className="space-y-4">
          <section className="glass-panel space-y-5 rounded-xl border p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-300">
                <p><span className="text-slate-500">Arquivo:</span> <span className="font-medium text-white">{file?.name}</span></p>
                <p><span className="text-slate-500">Separador:</span> <span className="num text-slate-200">{analise.delimitador === "\t" ? "TAB" : analise.delimitador}</span></p>
                <p><span className="text-slate-500">Registros detectados:</span> <span className="num font-semibold text-white"><NumberTicker value={analise.total_linhas} duration={700} /></span></p>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500">Linha do cabeçalho:</span>
                  <Input
                    className="num h-8 w-20"
                    type="number"
                    min={1}
                    value={headerRow}
                    onChange={(e) => {
                      const next = e.target.value;
                      setHeaderRow(next);
                      const parsed = Number(next);
                      if (Number.isInteger(parsed) && parsed >= 1 && file?.content) {
                        reanalisarCabecalho.mutate(parsed);
                      }
                    }}
                    data-testid="import-header-row-input"
                  />
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMapping(analise.mapeamento)}
                className="h-8 border-white/[0.12] text-xs text-slate-200 hover:bg-white/[0.08]"
              >
                <RotateCcw className="mr-1.5 size-3.5" /> Reaplicar mapeamento automático
              </Button>
            </div>

            {/* Colunas encontradas na planilha CSV */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Colunas detectadas na planilha ({visibleColumns.length})
                </h3>
                <p className="text-xs text-slate-400">
                  {mappedFieldsCount} de {analise.campos.length} campos do sistema mapeados · colunas não vinculadas são ignoradas
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="import-detected-columns">
                {visibleColumns.map((col) => {
                  const mapped = mappedFieldByCol.get(col.index);
                  return (
                    <div
                      key={col.index}
                      className={cn(
                        "flex flex-col justify-between gap-1.5 rounded-lg border px-3 py-2 text-xs transition-colors",
                        mapped
                          ? "border-blue-500/35 bg-blue-500/[0.08]"
                          : "border-white/[0.08] bg-[#060B15]/55"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white" title={col.displayName}>
                            {col.displayName}
                          </p>
                          <p className="num text-[10px] text-slate-500">Coluna {col.index + 1}</p>
                        </div>
                        {mapped && !mapped.obrigatorio && (
                          <button
                            type="button"
                            title={`Ignorar coluna ${col.displayName}`}
                            onClick={() => setMapping({ ...mapping, [mapped.key]: null })}
                            className="grid size-5 shrink-0 place-items-center rounded text-slate-400 transition-colors hover:bg-white/[0.10] hover:text-white cursor-pointer"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                      {col.sample && (
                        <p className="truncate text-[11px] text-slate-400" title={col.sample}>
                          Ex.: <span className="text-slate-300">{col.sample}</span>
                        </p>
                      )}
                      <p className={cn("truncate text-[11px] font-medium", mapped ? "text-blue-300" : "text-slate-500")}>
                        {mapped ? `→ ${mapped.label}` : "Ignorada na importação"}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mapeamento por campo do sistema */}
            <div className="space-y-2.5 border-t border-white/[0.08] pt-4">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Mapeamento para os campos do sistema (Firebase)
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Escolha qual coluna da sua planilha preenche cada campo ou selecione “— não importar —” para omitir dados opcionais.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {analise.campos.map((c) => {
                  const selectedIdx = mapping[c.key];
                  const selectedCol =
                    selectedIdx !== null && selectedIdx !== undefined
                      ? detectedColumns.find((col) => col.index === selectedIdx)
                      : undefined;
                  return (
                    <div key={c.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-200">
                          {c.label}
                          {c.obrigatorio && <span className="text-red-400"> *</span>}
                        </p>
                        {selectedCol && (
                          <span className="num text-[10px] text-blue-300/90">Col. {selectedCol.index + 1}</span>
                        )}
                      </div>
                      <FieldSelect
                        testId={`map-${c.key}`}
                        value={selectedIdx === null || selectedIdx === undefined ? "" : String(selectedIdx)}
                        onChange={(v) => setMapping({ ...mapping, [c.key]: v === "" ? null : Number(v) })}
                        allLabel="— não importar —"
                        options={colOpts}
                      />
                      <p className="truncate text-[11px] text-slate-400">
                        {selectedCol?.sample ? (
                          <>1º registro: <span className="text-slate-300">{selectedCol.sample}</span></>
                        ) : selectedCol ? (
                          "1º registro vazio nesta coluna"
                        ) : (
                          <span className="text-slate-500">Não será importado</span>
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="glass-panel overflow-x-auto rounded-xl border" data-testid="import-preview">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Pré-visualização ({analise.amostra.length} primeiros registros após o cabeçalho)
              </p>
              <Tabs value={previewMode} onValueChange={(v) => setPreviewMode(v as "mapeadas" | "planilha")}>
                <TabsList className="h-8">
                  <TabsTrigger value="mapeadas" className="text-xs">Colunas mapeadas</TabsTrigger>
                  <TabsTrigger value="planilha" className="text-xs">Planilha original</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            {previewMode === "mapeadas" ? (
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    {analise.campos
                      .filter((c) => mapping[c.key] !== null && mapping[c.key] !== undefined)
                      .map((c) => {
                        const colIdx = mapping[c.key] as number;
                        const csvColName = analise.cabecalho[colIdx] || `Col. ${colIdx + 1}`;
                        return (
                          <th key={c.key} className="whitespace-nowrap bg-[#060B15]/75 px-3 py-2 text-left">
                            <span className="block font-semibold text-slate-200">{c.label}</span>
                            <span className="block text-[10px] font-normal text-blue-300/80">{csvColName}</span>
                          </th>
                        );
                      })}
                  </tr>
                </thead>
                <tbody>
                  {analise.amostra.map((r, i) => (
                    <tr key={i} className="border-t border-white/[0.06]">
                      {analise.campos
                        .filter((c) => mapping[c.key] !== null && mapping[c.key] !== undefined)
                        .map((c) => (
                          <td key={c.key} className="whitespace-nowrap px-3 py-1.5 text-slate-300">
                            {r[mapping[c.key] as number] || "—"}
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    {visibleColumns.map((col) => {
                      const mapped = mappedFieldByCol.get(col.index);
                      return (
                        <th key={col.index} className="whitespace-nowrap bg-[#060B15]/75 px-3 py-2 text-left">
                          <span className="block font-semibold text-slate-200">{col.displayName}</span>
                          <span className={cn("block text-[10px] font-normal", mapped ? "text-blue-300/80" : "text-slate-500")}>
                            {mapped ? `→ ${mapped.label}` : "Ignorada"}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {analise.amostra.map((r, i) => (
                    <tr key={i} className="border-t border-white/[0.06]">
                      {visibleColumns.map((col) => (
                        <td key={col.index} className="whitespace-nowrap px-3 py-1.5 text-slate-300">
                          {r[col.index] || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                clearAnim();
                setUploadPhase("idle");
                setUploadProgress(0);
                setStep(1);
              }}
              data-testid="import-back-1"
            >
              Voltar
            </Button>
            <Button
              className="bg-blue-600 hover:bg-blue-700"
              disabled={validar.isPending || reanalisarCabecalho.isPending || !headerRow || mappedFieldsCount === 0}
              onClick={() => validar.mutate()}
              data-testid="import-validate-button"
            >
              {validar.isPending ? "Validando..." : "Validar dados"}
            </Button>
          </div>
        </div>
      )}

      {step === 3 && val && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="import-summary">
            {([["inserir", "Serão inseridos", "text-emerald-300"], ["atualizar", "Possíveis atualizações", "text-blue-300"], ["ignorar", "Ignorados", "text-slate-300"], ["rejeitar", "Rejeitados", "text-red-300"]] as const).map(([k, l, c], idx) => (
              <div key={k} className="glass-panel rounded-xl border p-4" data-testid={`import-count-${k}`}>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">{l}</p>
                <p className={cn("num mt-1 text-3xl font-bold", c)}>
                  <NumberTicker value={val.resumo[k]} delay={idx * 55} duration={750} />
                </p>
              </div>
            ))}
          </div>
          {(val.novos_cargos.length > 0 || val.novas_lotacoes.length > 0 || val.novos_editais.length > 0) && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-200" data-testid="import-new-catalogs">
              <p className="font-semibold">Itens ainda não cadastrados que serão criados automaticamente:</p>
              {val.novos_cargos.length > 0 && <p className="mt-1 text-xs">Cargos: {val.novos_cargos.join("; ")}</p>}
              {val.novas_lotacoes.length > 0 && <p className="mt-1 text-xs">Lotações: {val.novas_lotacoes.join("; ")}</p>}
              {val.novos_editais.length > 0 && <p className="mt-1 text-xs">Editais: {val.novos_editais.join("; ")}</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tabs value={filtro} onValueChange={(v) => setFiltro(String(v))}>
              <TabsList>
                {["TODOS", "INSERIR", "ATUALIZAR", "IGNORAR", "REJEITAR"].map((t) => <TabsTrigger key={t} value={t} data-testid={`import-filter-${t.toLowerCase()}`}>{t === "TODOS" ? "Todos" : t.charAt(0) + t.slice(1).toLowerCase()}</TabsTrigger>)}
              </TabsList>
            </Tabs>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={baixarRelatorio} data-testid="import-download-report"><Download className="size-4" /> Relatório de validação</Button>
              <Button variant="outline" size="sm" onClick={baixarRejeitados} disabled={!val.resumo.rejeitar} data-testid="import-download-rejected"><Download className="size-4" /> Baixar rejeitados</Button>
            </div>
          </div>
          {nAtualizar > 0 && (
            <p className="rounded-lg border border-blue-500/30 bg-blue-500/5 px-4 py-2 text-sm text-blue-200" data-testid="import-update-hint">
              {nAtualizar} matrícula(s) já cadastrada(s) com dados diferentes. Marque as atualizações aprovadas — as não marcadas serão ignoradas.
              <button className="ml-2 font-semibold underline" onClick={() => setAprovar(new Set(val.linhas.filter((l) => l.acao === "ATUALIZAR").map((l) => l.matricula)))} data-testid="import-approve-all">Aprovar todas</button>
            </p>
          )}
          <div className="glass-panel max-h-[520px] overflow-auto rounded-xl border" data-testid="import-lines">
            <table className="w-full text-xs">
              <thead className="sticky top-0"><tr className="bg-[#080E1B] text-left text-slate-400">
                <th className="px-3 py-2">Linha</th><th className="px-3 py-2">Matrícula</th><th className="px-3 py-2">Nome</th><th className="px-3 py-2">Ação</th><th className="px-3 py-2">Detalhes</th>
              </tr></thead>
              <tbody>
                {linhas.slice(0, 500).map((l) => (
                  <tr key={l.linha} className="border-t border-white/[0.06] align-top" data-testid={`import-line-${l.linha}`}>
                    <td className="num px-3 py-2 text-slate-500">{l.linha}</td>
                    <td className="num px-3 py-2 text-slate-300">{l.matricula || "—"}</td>
                    <td className="px-3 py-2 text-slate-200">{l.nome_completo || "—"}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {l.acao === "ATUALIZAR" && (
                          <Checkbox checked={aprovar.has(l.matricula)} data-testid={`import-approve-${l.linha}`}
                            onCheckedChange={(c) => { const n = new Set(aprovar); if (c) n.add(l.matricula); else n.delete(l.matricula); setAprovar(n); }} />
                        )}
                        <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold", ACAO_STYLE[l.acao])}>{l.acao}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      {l.erros.map((e) => <p key={e} className="text-red-300">• {e}</p>)}
                      {l.diferencas.map((d) => <p key={d.campo} className="text-blue-200">{d.campo}: <span className="text-slate-400 line-through">{d.atual ?? "—"}</span> → {d.novo}</p>)}
                      {l.avisos.map((a) => <p key={a} className="text-amber-300/80">{a}</p>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep(2)} data-testid="import-back-2">Voltar ao mapeamento</Button>
            <Button className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={confirmar.isPending || val.resumo.inserir + aprovar.size === 0} onClick={() => confirmar.mutate()} data-testid="import-confirm-button">
              {confirmar.isPending ? "Importando..." : `Confirmar importação (${val.resumo.inserir} inclusões, ${aprovar.size} atualizações)`}
            </Button>
          </div>
        </div>
      )}

      {step === 4 && res && (
        <section className="glass-panel space-y-4 rounded-xl border border-emerald-500/30 p-6" data-testid="import-result">
          <h3 className="flex items-center gap-2 font-heading text-lg font-bold text-white"><CheckCircle2 className="size-5 text-emerald-400" /> Importação concluída</h3>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {([["inseridos", "Inseridos"], ["atualizados", "Atualizados"], ["ignorados", "Ignorados"], ["rejeitados", "Rejeitados"]] as const).map(([k, l], idx) => (
              <div key={k} className="glass-well rounded-lg border p-3" data-testid={`import-result-${k}`}>
                <p className="text-[11px] uppercase text-slate-400">{l}</p>
                <p className="num text-2xl font-bold text-white">
                  <NumberTicker value={res[k]} delay={idx * 55} duration={750} />
                </p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => { setStep(1); setFile(null); setVal(null); setRes(null); }} data-testid="import-new-button">Nova importação</Button>
            {val && val.resumo.rejeitar > 0 && <Button variant="outline" onClick={baixarRejeitados}><Download className="size-4" /> Baixar rejeitados</Button>}
            <Link to="/temporarios" className="inline-flex items-center rounded-md bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700" data-testid="import-go-table">Ver temporários</Link>
          </div>
        </section>
      )}
    </div>
  );
}
