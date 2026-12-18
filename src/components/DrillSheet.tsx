import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Search, X } from "lucide-react";
import FieldSelect from "@/components/FieldSelect";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MilitaresTable, { type Params } from "@/components/MilitaresTable";
import { apiGet } from "@/lib/api";
import { qs } from "@/lib/format";
import { useCatalogos } from "@/lib/hooks";
import type { MilitarPage } from "@/lib/types";

export interface Drill {
  title: string;
  subtitle?: string;
  params: Params;
  variant?: "geral" | "desligados";
  allowStatusFilter?: boolean;
}

export default function DrillSheet({
  drill,
  onClose,
}: {
  drill: Drill | null;
  onClose: () => void;
}) {
  const [qInput, setQInput] = useState("");
  const [qApplied, setQApplied] = useState("");
  const [lotacaoId, setLotacaoId] = useState("");
  const [cargoId, setCargoId] = useState("");
  const [statusFilter, setStatusFilter] = useState<"TODOS" | "ATIVO" | "DESLIGADO">("TODOS");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDrillRef = useRef<Drill | null>(drill);
  const reduceMotion = useReducedMotion();
  const titleId = useId();
  const cat = useCatalogos();

  if (drill) {
    lastDrillRef.current = drill;
  }
  const shownDrill = drill ?? lastDrillRef.current;

  const facetParams = useMemo<Params | null>(() => {
    if (!shownDrill) return null;
    const { lotacao_id: _ignoredLot, cargo_id: _ignoredCargo, q: _ignoredQ, ...rest } = shownDrill.params;
    return {
      ...rest,
      ...(shownDrill.allowStatusFilter
        ? { status: statusFilter === "TODOS" ? undefined : statusFilter }
        : {}),
      all: "true",
    };
  }, [shownDrill, statusFilter]);

  const facetQuery = useQuery({
    queryKey: ["militares", "drill-facets", facetParams],
    queryFn: () => apiGet<MilitarPage>(`/militares${qs(facetParams ?? {})}`),
    enabled: Boolean(drill && facetParams),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const facetItems = facetQuery.data?.items ?? [];

  const totalDistinctCargos = useMemo(() => {
    const ids = new Set<string>();
    for (const m of facetItems) {
      if (m.cargo_id) ids.add(m.cargo_id);
    }
    return ids.size;
  }, [facetItems]);

  const showCargoFilter = totalDistinctCargos > 1 || Boolean(cargoId);

  const lotacaoOptions = useMemo(() => {
    const c = cat.data;
    const crMap = new Map((c?.comandos_regionais ?? []).map((cr) => [cr.id, cr.nome]));
    const lotCatalogMap = new Map((c?.lotacoes ?? []).map((l) => [l.id, l]));

    const counts = new Map<string, number>();
    const fallbackNames = new Map<string, string>();
    for (const m of facetItems) {
      if (cargoId && m.cargo_id !== cargoId) continue;
      if (!m.lotacao_id) continue;
      counts.set(m.lotacao_id, (counts.get(m.lotacao_id) ?? 0) + 1);
      if (m.lotacao_nome && !fallbackNames.has(m.lotacao_id)) {
        fallbackNames.set(m.lotacao_id, m.lotacao_nome);
      }
    }

    const ids = new Set<string>(counts.keys());
    if (lotacaoId) ids.add(lotacaoId);

    return Array.from(ids)
      .map((id) => {
        const lot = lotCatalogMap.get(id);
        const label = lot?.nome ?? fallbackNames.get(id) ?? id;
        const crNome = lot?.comando_regional_id ? crMap.get(lot.comando_regional_id) : undefined;
        const crShort = crNome?.match(/^\s*(\d+[º°]\s*CRBM)/i)?.[1]?.replace("°", "º").toUpperCase();
        const count = counts.get(id) ?? 0;
        const hint = facetQuery.data
          ? crShort
            ? `${count} · ${crShort}`
            : String(count)
          : crShort;
        return {
          value: id,
          label,
          hint,
          keywords: crNome,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [cat.data, facetItems, facetQuery.data, cargoId, lotacaoId]);

  const cargoOptions = useMemo(() => {
    const c = cat.data;
    const cargoCatalogMap = new Map((c?.cargos ?? []).map((cg) => [cg.id, cg]));

    const counts = new Map<string, number>();
    const fallbackNames = new Map<string, string>();
    for (const m of facetItems) {
      if (lotacaoId && m.lotacao_id !== lotacaoId) continue;
      if (!m.cargo_id) continue;
      counts.set(m.cargo_id, (counts.get(m.cargo_id) ?? 0) + 1);
      if (m.cargo_nome && !fallbackNames.has(m.cargo_id)) {
        fallbackNames.set(m.cargo_id, m.cargo_nome);
      }
    }

    const ids = new Set<string>(counts.keys());
    if (cargoId) ids.add(cargoId);

    return Array.from(ids)
      .map((id) => {
        const cg = cargoCatalogMap.get(id);
        const label = cg?.nome ?? fallbackNames.get(id) ?? id;
        const count = counts.get(id) ?? 0;
        return {
          value: id,
          label,
          hint: facetQuery.data ? String(count) : undefined,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [cat.data, facetItems, facetQuery.data, lotacaoId, cargoId]);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setQInput("");
    setQApplied("");
    setLotacaoId(drill?.params?.lotacao_id ? String(drill.params.lotacao_id) : "");
    setCargoId(drill?.params?.cargo_id ? String(drill.params.cargo_id) : "");
    const initStatus = drill?.params?.status;
    setStatusFilter(initStatus === "ATIVO" || initStatus === "DESLIGADO" ? initStatus : "TODOS");
  }, [drill]);

  // Lock background scroll & handle Escape key cleanly
  useEffect(() => {
    if (!drill) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (
        document.querySelector(
          '[data-testid="drill-filter-lotacao-popover"], [data-testid="drill-filter-cargo-popover"]'
        )
      ) {
        return;
      }
      // Only close if no nested dialog (e.g. QuickEdit / Desligamento) is open above
      const openDialogs = document.querySelectorAll('[role="dialog"]').length;
      if (openDialogs <= 1) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [drill, onClose]);

  const handleSearchChange = (value: string) => {
    setQInput(value);
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      setQApplied(value.trim());
    }, 300);
  };

  const handleClearSearch = () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setQInput("");
    setQApplied("");
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {drill && shownDrill && (
        <div className="fixed inset-0 z-40 flex items-end justify-center p-0 sm:p-3 lg:p-4">
          {/* Smooth blurred & dimmed backdrop (opacity-driven over backdrop-blur-md for 60fps fluidity) */}
          <motion.div
            key="drill-backdrop"
            aria-hidden="true"
            onClick={onClose}
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 0.62, ease: [0.35, 0, 0.25, 1] }
            }
            className="fixed inset-0 bg-[#02040A]/76 backdrop-blur-md"
          />

          {/* Bottom-up floating pop-up card */}
          <motion.div
            key="drill-popup"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-testid="drill-sheet"
            initial={
              reduceMotion
                ? { opacity: 1 }
                : { opacity: 0, y: 96, scale: 0.965 }
            }
            animate={
              reduceMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              reduceMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    y: 72,
                    scale: 0.975,
                    transition: { duration: 0.42, ease: [0.4, 0, 0.2, 1] },
                  }
            }
            transition={
              reduceMotion
                ? { duration: 0 }
                : {
                    duration: 0.72,
                    ease: [0.28, 0.05, 0.18, 1],
                  }
            }
            className="glass-dialog relative z-10 flex max-h-[92dvh] w-full max-w-[min(1680px,100vw)] sm:max-w-[min(1680px,97vw)] flex-col overflow-hidden rounded-t-3xl rounded-b-none border-t border-x pb-safe sm:max-h-[90vh] sm:rounded-3xl sm:border will-change-transform"
          >
            {/* Subtle top grabber bar matching bottom-sheet pop-up aesthetic */}
            <div className="flex justify-center bg-[#060C18]/75 pt-2.5">
              <span className="h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
            </div>

            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.09] bg-[#060C18]/75 px-4 pb-3.5 pt-2 sm:px-6 sm:pb-4 sm:pt-2.5">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="font-heading text-base font-bold leading-snug text-white sm:text-lg"
                  data-testid="drill-sheet-title"
                >
                  {shownDrill.title}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">
                  {shownDrill.subtitle ?? "Registros correspondentes ao item selecionado no painel."}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="flex size-10 sm:size-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-slate-300 transition-colors hover:border-white/20 hover:bg-white/[0.12] hover:text-white active:scale-95 cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Scrollable table content */}
            <div className="flex-1 space-y-3 overflow-y-auto p-3 sm:p-5">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 lg:flex-nowrap">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={qInput}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        if (debounceRef.current) clearTimeout(debounceRef.current);
                        setQApplied(qInput.trim());
                      }
                    }}
                    placeholder="Pesquisar por nome ou matrícula..."
                    className="h-10 sm:h-9 border-white/[0.10] bg-[#060B15]/75 pl-9 pr-8 text-slate-100 placeholder:text-slate-500"
                    data-testid="drill-search-input"
                  />
                  {qInput && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                      title="Limpar pesquisa"
                      data-testid="drill-search-clear"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>

                {showCargoFilter && (
                  <FieldSelect
                    testId="drill-filter-cargo"
                    className="w-full shrink-0 sm:w-56 lg:w-60 [&>button:first-of-type]:sm:h-9"
                    value={cargoId}
                    onChange={setCargoId}
                    allLabel="Todos os cargos"
                    searchable
                    searchPlaceholder="Pesquisar cargo ou função..."
                    emptyMessage="Nenhum cargo encontrado."
                    options={cargoOptions}
                  />
                )}

                <FieldSelect
                  testId="drill-filter-lotacao"
                  className="w-full shrink-0 sm:w-64 lg:w-72 [&>button:first-of-type]:sm:h-9"
                  value={lotacaoId}
                  onChange={setLotacaoId}
                  allLabel="Todas as lotações / UBM"
                  searchable
                  searchPlaceholder="Pesquisar lotação, UBM ou CRBM..."
                  emptyMessage="Nenhuma lotação encontrada."
                  options={lotacaoOptions}
                />

                {shownDrill.allowStatusFilter && (
                  <Tabs
                    value={statusFilter}
                    onValueChange={(v) => setStatusFilter(String(v) as "TODOS" | "ATIVO" | "DESLIGADO")}
                    className="w-full sm:w-auto"
                  >
                    <TabsList data-testid="drill-status-filter" className="grid h-10 w-full grid-cols-3 sm:inline-flex sm:h-9 sm:w-fit">
                      <TabsTrigger value="TODOS" data-testid="drill-status-todos">Todos</TabsTrigger>
                      <TabsTrigger value="ATIVO" data-testid="drill-status-ativos">Ativos</TabsTrigger>
                      <TabsTrigger value="DESLIGADO" data-testid="drill-status-desligados">Desligados</TabsTrigger>
                    </TabsList>
                  </Tabs>
                )}
              </div>
              <MilitaresTable
                params={{
                  ...shownDrill.params,
                  ...(shownDrill.allowStatusFilter
                    ? { status: statusFilter === "TODOS" ? undefined : statusFilter }
                    : {}),
                  cargo_id: cargoId || undefined,
                  lotacao_id: lotacaoId || undefined,
                  q: qApplied || undefined,
                }}
                variant={
                  shownDrill.allowStatusFilter && statusFilter === "DESLIGADO"
                    ? "desligados"
                    : shownDrill.variant
                }
                compact
                testId="drill-table"
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
