import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./api";
import type { Catalogos, Meta, UserOut } from "./types";

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    setMatches(mq.matches);
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [query]);

  return matches;
}

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: () => apiGet<UserOut>("/auth/me"), retry: false, staleTime: 15 * 60 * 1000 });
}

export function useCatalogos() {
  return useQuery({ queryKey: ["catalogos"], queryFn: () => apiGet<Catalogos>("/catalogos"), staleTime: 15 * 60 * 1000 });
}

export function useMeta() {
  return useQuery({ queryKey: ["meta"], queryFn: () => apiGet<Meta>("/meta"), staleTime: 15 * 60 * 1000 });
}

export function podeEditar(u: UserOut | undefined): boolean {
  return u?.perfil === "ADMIN" || u?.perfil === "GESTOR";
}

export function isAdmin(u: UserOut | undefined): boolean {
  return u?.perfil === "ADMIN";
}

export const PERFIL_LABEL: Record<string, string> = {
  ADMIN: "Administrador",
  GESTOR: "Gestor de Pessoal",
  CONSULTA: "Consulta",
};

// keys whose data changes after any write to militares
export const MILITAR_KEYS = [["militares"], ["dashboard"], ["meta"], ["relatorio"], ["militar"], ["situacao"], ["auditoria"]];

