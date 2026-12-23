import { memo, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarRange, ChevronDown, FilterX, SlidersHorizontal, X } from "lucide-react";
import FieldSelect from "@/components/FieldSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet } from "@/lib/api";
import { useFilters, type TipoDataFiltro } from "@/lib/filters";
import { fmtDate, qs } from "@/lib/format";
import { useCatalogos } from "@/lib/hooks";
import type { MilitarPage } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ContextParams {
  categoria?: string;
  status?: string;
  venc?: string;
  lockTipoData?: TipoDataFiltro;
}

interface Props {
  hideStatus?: boolean;
  hideCargo?: boolean;
  contextParams?: ContextParams;
  onReset?: () => void;
}

const TIPO_DATA_LABELS: Record<TipoDataFiltro, string> = {
  inclusao: "Data de inclusão",
  vencimento: "Vencimento de contrato",
  desligamento: "Data de desligamento",
};

const FiltersBar = memo(function FiltersBar({ hideStatus, hideCargo, contextParams, onReset }: Props) {
  const { filters, setFilter, reset } = useFilters();
  const [mobileOpen, setMobileOpen] = useState(false);
  const cat = useCatalogos();
  const c = cat.data;

  const effectiveTipoData: TipoDataFiltro = contextParams?.lockTipoData ?? filters.tipo_data ?? "inclusao";

  const handleReset = () => {
    reset();
    onReset?.();
  };

  const activeCount = useMemo(
    () =>
      [
        !hideCargo && filters.cargo_id,
        filters.lotacao_id,
        filters.edital_id,
        !hideStatus && filters.status,
        filters.data_inicio,
        filters.data_fim,
        filters.ano,
      ].filter(Boolean).length,
    [
      hideCargo,
      hideStatus,
      filters.cargo_id,
      filters.lotacao_id,
      filters.edital_id,
      filters.status,
      filters.data_inicio,
      filters.data_fim,
      filters.ano,
    ]
  );

  const facetParams = useMemo(() => {
    const effectiveStatus = contextParams?.status ?? (hideStatus ? undefined : filters.status || undefined);
    return {
      categoria: contextParams?.categoria || undefined,
      status: effectiveStatus,
      venc: contextParams?.venc || undefined,
      tipo_data: filters.data_inicio || filters.data_fim || filters.ano ? effectiveTipoData : undefined,
      ano: filters.ano || undefined,
      data_inicio: filters.data_inicio || undefined,
      data_fim: filters.data_fim || undefined,
      all: "true",
    };
  }, [
    contextParams?.categoria,
    contextParams?.status,
    contextParams?.venc,
    effectiveTipoData,
    hideStatus,
    filters.status,
    filters.ano,
    filters.data_inicio,
    filters.data_fim,
  ]);

  const facetQuery = useQuery({
    queryKey: ["militares", "filters-bar-facets", facetParams],
    queryFn: () => apiGet<MilitarPage>(`/militares${qs(facetParams)}`),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const facetItems = facetQuery.data?.items;

  const cargoOptions = useMemo(() => {
    const cargos = c?.cargos ?? [];
    if (!facetItems) {
      return cargos.map((x) => ({ value: x.id, label: x.nome }));
    }
    const cargoMap = new Map(cargos.map((x) => [x.id, x.nome]));
    const counts = new Map<string, number>();
    const fallbackNames = new Map<string, string>();
    for (const m of facetItems) {
      if (filters.lotacao_id && m.lotacao_id !== filters.lotacao_id) continue;
      if (filters.edital_id && m.edital_id !== filters.edital_id) continue;
      if (!m.cargo_id) continue;
      counts.set(m.cargo_id, (counts.get(m.cargo_id) ?? 0) + 1);
      if (m.cargo_nome && !fallbackNames.has(m.cargo_id)) {
        fallbackNames.set(m.cargo_id, m.cargo_nome);
      }
    }
    const ids = new Set<string>(counts.keys());
    if (filters.cargo_id) ids.add(filters.cargo_id);
    return Array.from(ids)
      .map((id) => ({
        value: id,
        label: cargoMap.get(id) ?? fallbackNames.get(id) ?? id,
        hint: String(counts.get(id) ?? 0),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [c?.cargos, facetItems, filters.lotacao_id, filters.edital_id, filters.cargo_id]);

  const lotacaoOptions = useMemo(() => {
    const crMap = new Map((c?.comandos_regionais ?? []).map((cr) => [cr.id, cr.nome]));
    const lotacoes = c?.lotacoes ?? [];
    if (!facetItems) {
      return lotacoes.map((x) => {
        const crNome = x.comando_regional_id ? crMap.get(x.comando_regional_id) : undefined;
        const crShort = crNome?.match(/^\s*(\d+[º°]\s*CRBM)/i)?.[1]?.replace("°", "º").toUpperCase();
        return { value: x.id, label: x.nome, hint: crShort, keywords: crNome };
      });
    }
    const lotMap = new Map(lotacoes.map((x) => [x.id, x]));
    const counts = new Map<string, number>();
    const fallbackNames = new Map<string, string>();
    for (const m of facetItems) {
      if (!hideCargo && filters.cargo_id && m.cargo_id !== filters.cargo_id) continue;
      if (filters.edital_id && m.edital_id !== filters.edital_id) continue;
      if (!m.lotacao_id) continue;
      counts.set(m.lotacao_id, (counts.get(m.lotacao_id) ?? 0) + 1);
      if (m.lotacao_nome && !fallbackNames.has(m.lotacao_id)) {
        fallbackNames.set(m.lotacao_id, m.lotacao_nome);
      }
    }
    const ids = new Set<string>(counts.keys());
    if (filters.lotacao_id) ids.add(filters.lotacao_id);
    return Array.from(ids)
      .map((id) => {
        const lot = lotMap.get(id);
        const crNome = lot?.comando_regional_id ? crMap.get(lot.comando_regional_id) : undefined;
        const crShort = crNome?.match(/^\s*(\d+[º°]\s*CRBM)/i)?.[1]?.replace("°", "º").toUpperCase();
        const count = counts.get(id) ?? 0;
        return {
          value: id,
          label: lot?.nome ?? fallbackNames.get(id) ?? id,
          hint: crShort ? `${count} · ${crShort}` : String(count),
          keywords: crNome,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [c?.comandos_regionais, c?.lotacoes, facetItems, hideCargo, filters.cargo_id, filters.edital_id, filters.lotacao_id]);

  const editalOptions = useMemo(() => {
    const editais = c?.editais ?? [];
    if (!facetItems) {
      return editais.map((x) => ({ value: x.id, label: x.nome }));
    }
    const editalMap = new Map(editais.map((x) => [x.id, x.nome]));
    const counts = new Map<string, number>();
    const fallbackNames = new Map<string, string>();
    for (const m of facetItems) {
      if (!hideCargo && filters.cargo_id && m.cargo_id !== filters.cargo_id) continue;
      if (filters.lotacao_id && m.lotacao_id !== filters.lotacao_id) continue;
      if (!m.edital_id) continue;
      counts.set(m.edital_id, (counts.get(m.edital_id) ?? 0) + 1);
      if (m.edital_nome && !fallbackNames.has(m.edital_id)) {
        fallbackNames.set(m.edital_id, m.edital_nome);
      }
    }
    const ids = new Set<string>(counts.keys());
    if (filters.edital_id) ids.add(filters.edital_id);
    return Array.from(ids)
      .map((id) => ({
        value: id,
        label: editalMap.get(id) ?? fallbackNames.get(id) ?? id,
        hint: String(counts.get(id) ?? 0),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [c?.editais, facetItems, hideCargo, filters.cargo_id, filters.lotacao_id, filters.edital_id]);

  return (
    <div data-testid="filters-bar" className="glass-bar-host relative overflow-hidden rounded-xl p-3">
      <div
        aria-hidden="true"
        className="glass-bar pointer-events-none absolute inset-0 z-0 rounded-[inherit] border"
      />
      <div className="relative z-10">
      {/* Cabeçalho retrátil apenas no mobile */}
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          data-testid="filters-mobile-toggle"
          className="flex min-h-[40px] flex-1 items-center gap-2 rounded-lg px-1.5 text-left text-sm font-semibold text-slate-100 cursor-pointer"
        >
          <SlidersHorizontal className="size-4 text-blue-400 shrink-0" />
          <span>Filtros</span>
          {activeCount > 0 && (
            <span className="num text-xs font-medium text-blue-300">
              · {activeCount} {activeCount === 1 ? "ativo" : "ativos"}
            </span>
          )}
          <ChevronDown
            className={cn(
              "ml-auto size-4 text-slate-400 transition-transform duration-200",
              mobileOpen && "rotate-180"
            )}
          />
        </button>
        {activeCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="h-9 px-2.5 text-xs text-slate-300 hover:text-white"
          >
            <FilterX className="size-3.5" /> Limpar
          </Button>
        )}
      </div>

      {/* Campos de filtro: retrátil no mobile, grade sempre visível no sm+ */}
      <div
        className={cn(
          "space-y-2.5",
          mobileOpen ? "mt-3 border-t border-white/[0.08] pt-3 sm:mt-0 sm:border-t-0 sm:pt-0" : "hidden sm:block"
        )}
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-2 lg:grid-cols-4 xl:grid-cols-5">
          {!hideCargo && (
            <FieldSelect
              testId="filter-cargo"
              value={filters.cargo_id}
              onChange={(v) => setFilter("cargo_id", v)}
              allLabel="Todos os cargos"
              searchable
              searchPlaceholder="Pesquisar cargo ou função..."
              emptyMessage="Nenhum cargo encontrado."
              options={cargoOptions}
            />
          )}
          <FieldSelect
            testId="filter-lotacao"
            value={filters.lotacao_id}
            onChange={(v) => setFilter("lotacao_id", v)}
            allLabel="Todas as lotações"
            searchable
            searchPlaceholder="Pesquisar lotação, UBM ou CRBM..."
            emptyMessage="Nenhuma lotação encontrada."
            options={lotacaoOptions}
          />
          <FieldSelect
            testId="filter-edital"
            value={filters.edital_id}
            onChange={(v) => setFilter("edital_id", v)}
            allLabel="Todos os editais"
            searchable
            searchPlaceholder="Pesquisar edital..."
            emptyMessage="Nenhum edital encontrado."
            options={editalOptions}
          />
          {!hideStatus && (
            <FieldSelect
              testId="filter-status"
              value={filters.status}
              onChange={(v) => setFilter("status", v)}
              allLabel="Todas as situações"
              options={[
                { value: "ATIVO", label: "Ativos" },
                { value: "DESLIGADO", label: "Desligados" },
              ]}
            />
          )}
          <Button
            variant="ghost"
            onClick={handleReset}
            data-testid="filter-reset"
            className="h-10 sm:h-8 justify-center text-slate-400 hover:text-white"
          >
            <FilterX className="size-4" /> Limpar filtros
          </Button>
        </div>

        {/* Faixa de filtro por período com critério explícito e rótulos sempre visíveis */}
        <div className="flex flex-col gap-2 border-t border-white/[0.07] pt-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300 shrink-0">
            <CalendarRange className="size-3.5 text-blue-400 shrink-0" />
            <span>Período por:</span>
            {contextParams?.lockTipoData ? (
              <span className="font-semibold text-slate-100">{TIPO_DATA_LABELS[effectiveTipoData]}</span>
            ) : (
              <FieldSelect
                testId="filter-tipo-data"
                className="w-48 sm:w-52"
                value={effectiveTipoData}
                onChange={(v) => setFilter("tipo_data", (v || "inclusao") as TipoDataFiltro)}
                options={[
                  { value: "inclusao", label: "Data de inclusão" },
                  { value: "vencimento", label: "Vencimento de contrato" },
                  { value: "desligamento", label: "Data de desligamento" },
                ]}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-1.5">
              <label htmlFor="filter-data-inicio-field" className="text-[11px] font-medium text-slate-400 shrink-0">
                De
              </label>
              <Input
                id="filter-data-inicio-field"
                type="date"
                aria-label={`${TIPO_DATA_LABELS[effectiveTipoData]} — data inicial`}
                data-testid="filter-data-inicio"
                value={filters.data_inicio || ""}
                onChange={(e) => setFilter("data_inicio", e.target.value)}
                className="h-10 sm:h-8 sm:w-[148px] bg-[#060B15]/75 dark:bg-[#060B15]/75 hover:bg-[#0B1424]/85 dark:hover:bg-[#0B1424]/85 border-white/[0.10] text-slate-100 [color-scheme:dark]"
              />
            </div>
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-1.5">
              <label htmlFor="filter-data-fim-field" className="text-[11px] font-medium text-slate-400 shrink-0">
                Até
              </label>
              <Input
                id="filter-data-fim-field"
                type="date"
                aria-label={`${TIPO_DATA_LABELS[effectiveTipoData]} — data final`}
                data-testid="filter-data-fim"
                value={filters.data_fim || ""}
                onChange={(e) => setFilter("data_fim", e.target.value)}
                className="h-10 sm:h-8 sm:w-[148px] bg-[#060B15]/75 dark:bg-[#060B15]/75 hover:bg-[#0B1424]/85 dark:hover:bg-[#0B1424]/85 border-white/[0.10] text-slate-100 [color-scheme:dark]"
              />
            </div>
          </div>

          {(filters.data_inicio || filters.data_fim) && (
            <div className="flex items-center gap-2 text-[11px] text-blue-300/95 sm:ml-auto">
              <span>
                {TIPO_DATA_LABELS[effectiveTipoData]}:{" "}
                <strong className="num font-semibold text-white">
                  {filters.data_inicio && filters.data_fim
                    ? `${fmtDate(filters.data_inicio)} a ${fmtDate(filters.data_fim)}`
                    : filters.data_inicio
                      ? `a partir de ${fmtDate(filters.data_inicio)}`
                      : `até ${fmtDate(filters.data_fim)}`}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setFilter("data_inicio", "");
                  setFilter("data_fim", "");
                }}
                title="Limpar datas"
                aria-label="Limpar datas"
                className="rounded p-0.5 text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
});

export default FiltersBar;
