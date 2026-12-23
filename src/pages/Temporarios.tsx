import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { FilterX, RotateCw, Search, UserPlus, X } from "lucide-react";
import FieldSelect from "@/components/FieldSelect";
import FiltersBar from "@/components/FiltersBar";
import MilitaresTable from "@/components/MilitaresTable";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { useFilters } from "@/lib/filters";
import { errMsg } from "@/lib/format";
import { podeEditar, useCatalogos, useMe } from "@/lib/hooks";
import { apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { filterParams } from "@/pages/Dashboard";

export default function Temporarios() {
  const { categoria } = useParams();
  const { filters, setFilter, reset } = useFilters();
  const me = useMe();
  const cat = useCatalogos();
  const queryClient = useQueryClient();

  // Local search and filter states (padrão inicial: "Somente ativos")
  const [qInput, setQInput] = useState("");
  const [qApplied, setQApplied] = useState("");
  const [venc, setVenc] = useState("");
  const [situacao, setSituacao] = useState<"ATIVO" | "DESLIGADO" | "TODOS">("ATIVO");
  const [resetKey, setResetKey] = useState(0);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const catNome = cat.data?.categorias.find((c) => c.codigo === categoria)?.nome ?? categoria;

  // Debounced search input handler (500ms debounce para economizar requisições)
  const handleSearchChange = (value: string) => {
    setQInput(value);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      setQApplied(value.trim());
    }, 500);
  };

  // Centralized action that completely resets all filter states in a single place
  const handleLimparTudo = useCallback(() => {
    // 1. Cancel any pending debounce timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    // 2. Reset text search model and applied query
    setQInput("");
    setQApplied("");

    // 3. Reset expiration filter dropdown
    setVenc("");

    // 4. Reset situation / status tabs to default ("Somente ativos")
    setSituacao("ATIVO");
    setFilter("status", "");

    // 5. Reset all global filters (ano, cargo, lotação, edital, datas)
    reset();

    // 6. Force pagination reset to page 1 in MilitaresTable
    setResetKey((prev) => prev + 1);

    // 7. Trigger immediate re-fetch of militares without filters
    queryClient.invalidateQueries({ queryKey: ["militares"] });
  }, [reset, setFilter, queryClient]);

  // Clean all filters when switching between quadro categories
  // (Temporário Geral, Auxiliares, Condutores, Técnicos, Enfermeiros, Médicos)
  const prevCategoriaRef = useRef(categoria);
  useEffect(() => {
    if (prevCategoriaRef.current !== categoria) {
      prevCategoriaRef.current = categoria;
      handleLimparTudo();
    }
  }, [categoria, handleLimparTudo]);

  // Query parameters passed to MilitaresTable
  const params = {
    ...filterParams(filters),
    status: situacao === "TODOS" ? undefined : situacao,
    categoria,
    q: qApplied || undefined,
    venc: venc || undefined,
  };

  // Check if any filter or search is active
  const hasActiveFilters = Boolean(
    qInput ||
    qApplied ||
    venc ||
    situacao !== "ATIVO" ||
    filters.ano ||
    (!categoria && filters.cargo_id) ||
    filters.lotacao_id ||
    filters.edital_id ||
    filters.data_inicio ||
    filters.data_fim
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-blue-400">
            {categoria ? "Quadro de efetivo" : "Cadastro geral"}
          </p>
          <h2 className="font-heading text-xl font-extrabold text-white sm:text-2xl md:text-3xl" data-testid="page-title">
            {categoria ? catNome : "Temporários Geral"}
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:items-center">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                await apiPost("/militares/sincronizar");
              } catch (err) {
                toast.error(errMsg(err, "Não foi possível sincronizar os dados agora."));
              }
              queryClient.invalidateQueries({ queryKey: ["militares"] });
              queryClient.invalidateQueries({ queryKey: ["dashboard"] });
            }}
            className="h-10 sm:h-9 justify-center border-white/[0.11] bg-[#0B1424]/72 backdrop-blur-md text-xs text-slate-300 hover:bg-white/[0.08] hover:text-white"
            data-testid="temporarios-sync-button"
          >
            <RotateCw className="mr-1.5 size-3.5 text-blue-400" />
            Sincronizar com banco de dados
          </Button>
          {podeEditar(me.data) && (
            <Link to="/temporarios/novo" className={cn(buttonVariants(), "h-10 sm:h-9 justify-center bg-blue-600 hover:bg-blue-700")} data-testid="new-militar-button">
              <UserPlus className="size-4" /> Cadastrar temporário
            </Link>
          )}
        </div>
      </div>

      {/* Integrated FiltersBar with centralized onReset */}
      <FiltersBar
        hideStatus
        hideCargo={!!categoria}
        contextParams={{
          categoria,
          status: situacao === "TODOS" ? undefined : situacao,
          venc: venc || undefined,
        }}
        onReset={handleLimparTudo}
      />

      {/* Search, expiration and situation tabs row */}
      <div className="flex flex-col gap-2.5 sm:gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <Input
            value={qInput}
            onChange={(e) => handleSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
                setQApplied(qInput.trim());
              }
            }}
            placeholder="Pesquisar por nome ou matrícula"
            className="h-10 sm:h-9 border-white/[0.11] bg-[#09101E]/75 backdrop-blur-md pl-9 pr-8"
            data-testid="search-input"
          />
          {qInput && (
            <button
              type="button"
              onClick={() => {
                if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
                setQInput("");
                setQApplied("");
                queryClient.invalidateQueries({ queryKey: ["militares"] });
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
              title="Limpar busca"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <FieldSelect
          testId="filter-vencimento"
          className="lg:w-56"
          value={venc}
          onChange={setVenc}
          allLabel="Todos os vencimentos"
          options={[
            { value: "a_vencer", label: `A vencer (${cat.data?.config.alerta_dias ?? 30} dias)` },
            { value: "vencidos", label: "Vencidos (pendentes)" },
          ]}
        />

        <Tabs
          value={situacao}
          onValueChange={(v) => setSituacao(String(v) as "ATIVO" | "DESLIGADO" | "TODOS")}
          className="w-full sm:w-auto"
        >
          <TabsList className="grid h-10 w-full grid-cols-3 sm:inline-flex sm:h-8 sm:w-fit">
            <TabsTrigger value="ATIVO" data-testid="view-ativos">
              <span className="sm:hidden">Ativos</span>
              <span className="hidden sm:inline">Somente ativos</span>
            </TabsTrigger>
            <TabsTrigger value="DESLIGADO" data-testid="view-desligados">
              <span className="sm:hidden">Desligados</span>
              <span className="hidden sm:inline">Somente desligados</span>
            </TabsTrigger>
            <TabsTrigger value="TODOS" data-testid="view-todos">Todos</TabsTrigger>
          </TabsList>
        </Tabs>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLimparTudo}
            data-testid="clear-all-quick-filters"
            className="h-10 sm:h-8 w-full sm:w-auto justify-center text-xs text-blue-300 hover:text-white hover:bg-blue-600/20 gap-1.5 shrink-0"
            title="Limpar todos os filtros e termos de pesquisa"
          >
            <FilterX className="size-3.5" />
            Limpar tudo
          </Button>
        )}
      </div>

      {/* Military List Table with synchronous resetKey */}
      <MilitaresTable
        params={params}
        resetKey={resetKey}
        variant={situacao === "DESLIGADO" ? "desligados" : "geral"}
      />
    </div>
  );
}
