/* oxlint-disable react/only-export-components -- context + hook live together */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type TipoDataFiltro = "inclusao" | "vencimento" | "desligamento";

export interface GlobalFilters {
  ano: string;
  cargo_id: string;
  lotacao_id: string;
  edital_id: string;
  status: string;
  tipo_data: TipoDataFiltro;
  data_inicio: string;
  data_fim: string;
}

export const EMPTY_FILTERS: GlobalFilters = {
  ano: "", cargo_id: "", lotacao_id: "", edital_id: "", status: "", tipo_data: "inclusao", data_inicio: "", data_fim: "",
};

interface Ctx {
  filters: GlobalFilters;
  setFilter: (k: keyof GlobalFilters, v: string) => void;
  reset: () => void;
}

const FiltersCtx = createContext<Ctx | null>(null);

export function FiltersProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<GlobalFilters>(EMPTY_FILTERS);

  const setFilter = useCallback((k: keyof GlobalFilters, v: string) => {
    setFilters((f) => {
      const n = { ...f, [k]: v };
      if (k === "ano" && v) { n.data_inicio = ""; n.data_fim = ""; }
      if ((k === "data_inicio" || k === "data_fim") && v) n.ano = "";
      return n;
    });
  }, []);

  const reset = useCallback(() => {
    setFilters(EMPTY_FILTERS);
  }, []);

  const ctxValue = useMemo(() => ({ filters, setFilter, reset }), [filters, setFilter, reset]);

  return (
    <FiltersCtx.Provider value={ctxValue}>
      {children}
    </FiltersCtx.Provider>
  );
}

export function useFilters(): Ctx {
  const c = useContext(FiltersCtx);
  if (!c) throw new Error("useFilters fora do FiltersProvider");
  return c;
}

