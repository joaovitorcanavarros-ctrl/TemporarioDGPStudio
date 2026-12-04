import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { motion, useReducedMotion } from "motion/react";

export type EntryPhase = "idle" | "centered" | "docking" | "revealing";

interface DockTarget {
  x: number;
  y: number;
  scale: number;
  fadeOut: boolean;
}

interface SystemEntryContextValue {
  startEntrySplash: () => void;
  phase: EntryPhase;
  entrySequenceId: number;
  isBrandLogoHidden: boolean;
  isEntryActive: boolean;
}

const SystemEntryContext = createContext<SystemEntryContextValue>({
  startEntrySplash: () => {},
  phase: "idle",
  entrySequenceId: 0,
  isBrandLogoHidden: false,
  isEntryActive: false,
});

export function useSystemEntry() {
  return useContext(SystemEntryContext);
}

const MIN_CENTER_HOLD_MS = 820;
const MAX_CENTER_WAIT_MS = 5500;
const DOCK_DURATION_S = 1.05;
const REVEAL_SETTLE_MS = 1350;
const SILK_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function SystemEntryProvider({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<EntryPhase>("idle");
  const [entrySequenceId, setEntrySequenceId] = useState(0);
  const [dockTarget, setDockTarget] = useState<DockTarget | null>(null);
  const startedAtRef = useRef<number>(0);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const splashImgRef = useRef<HTMLImageElement | null>(null);
  const dockingScheduledRef = useRef(false);

  const startEntrySplash = useCallback(() => {
    if (reduceMotion) return;
    startedAtRef.current = performance.now();
    dockingScheduledRef.current = false;
    setDockTarget(null);
    setEntrySequenceId((n) => n + 1);
    setPhase("centered");
  }, [reduceMotion]);

  useEffect(() => {
    if (phase !== "centered") return;

    let cancelled = false;
    let raf1: number | null = null;
    let raf2: number | null = null;

    const launchDocking = () => {
      if (cancelled) return;
      const overlayEl = overlayRef.current;
      const fromImg = splashImgRef.current;
      if (!overlayEl || !fromImg) return;
      const overlayRect = overlayEl.getBoundingClientRect();
      const fromSize = fromImg.offsetWidth;
      if (fromSize <= 0 || overlayRect.width <= 0) return;

      const fromCenterX = overlayRect.left + overlayRect.width / 2;
      const fromCenterY = overlayRect.top + overlayRect.height / 2;

      const targetImg = document.querySelector(
        'aside[data-testid="sidebar"] [data-testid="brand-logo"]'
      ) as HTMLElement | null;

      if (targetImg) {
        const toRect = targetImg.getBoundingClientRect();
        if (toRect.width > 0 && toRect.height > 0) {
          const toCenterX = toRect.left + toRect.width / 2;
          const toCenterY = toRect.top + toRect.height / 2;
          setDockTarget({
            x: toCenterX - fromCenterX,
            y: toCenterY - fromCenterY,
            scale: toRect.width / fromSize,
            fadeOut: false,
          });
          setPhase("docking");
          return;
        }
      }

      // Mobile / collapsed layout without visible desktop sidebar logo
      setDockTarget({
        x: 38 - fromCenterX,
        y: 38 - fromCenterY,
        scale: 0.34,
        fadeOut: true,
      });
      setPhase("docking");
    };

    const tryStartDocking = () => {
      if (cancelled || dockingScheduledRef.current) return;
      const elapsed = performance.now() - startedAtRef.current;

      if (elapsed >= MAX_CENTER_WAIT_MS) {
        setPhase("idle");
        setDockTarget(null);
        return;
      }

      if (elapsed < MIN_CENTER_HOLD_MS) return;

      const appShellMounted = Boolean(document.querySelector('[data-testid="system-title"]'));
      if (!appShellMounted) return;

      // Wait two animation frames so React + Recharts layout commits cleanly before docking starts
      dockingScheduledRef.current = true;
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(launchDocking);
      });
    };

    const intervalId = window.setInterval(tryStartDocking, 50);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      if (raf1 !== null) window.cancelAnimationFrame(raf1);
      if (raf2 !== null) window.cancelAnimationFrame(raf2);
    };
  }, [phase]);

  // Safety transition from docking -> revealing if animation callback is skipped
  useEffect(() => {
    if (phase !== "docking") return;
    const timeoutId = window.setTimeout(() => {
      setPhase("revealing");
      setDockTarget(null);
    }, DOCK_DURATION_S * 1000 + 220);
    return () => window.clearTimeout(timeoutId);
  }, [phase]);

  // Settle revealing -> idle after dashboard cascade completes
  useEffect(() => {
    if (phase !== "revealing") return;
    const timeoutId = window.setTimeout(() => {
      setPhase("idle");
    }, REVEAL_SETTLE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [phase]);

  const showOverlay = phase === "centered" || phase === "docking";
  const isBrandLogoHidden = phase === "docking" && Boolean(dockTarget && !dockTarget.fadeOut);

  const value = useMemo<SystemEntryContextValue>(
    () => ({
      startEntrySplash,
      phase,
      entrySequenceId,
      isBrandLogoHidden,
      isEntryActive: phase !== "idle",
    }),
    [startEntrySplash, phase, entrySequenceId, isBrandLogoHidden]
  );

  return (
    <SystemEntryContext.Provider value={value}>
      {children}

      {showOverlay && (
        <div
          ref={overlayRef}
          aria-hidden="true"
          className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden ${
            phase === "docking" ? "pointer-events-none" : "pointer-events-auto"
          }`}
        >
          {/* Fundo obsidian escuro com pool radial azul safira (sem scale full-screen para manter 60fps sobre backdrop-blur) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: phase === "docking" ? 0 : 1 }}
            transition={
              phase === "docking"
                ? { duration: 0.92, delay: 0.08, ease: SILK_EASE }
                : { duration: 0.42, ease: SILK_EASE }
            }
            className="absolute inset-0 bg-[#03060C] will-change-[opacity]"
          >
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 50% 48%, rgba(37, 99, 235, 0.24) 0%, rgba(14, 165, 233, 0.08) 26%, rgba(8, 14, 28, 0.94) 56%, #03060C 100%)",
              }}
            />
          </motion.div>

          {/* Onda radial pré-suavizada via gradiente (zero CSS filter: blur animado, 100% GPU composited) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.52 }}
            animate={
              phase === "docking"
                ? { opacity: [0.55, 0.26, 0], scale: 2.9 }
                : { opacity: [0.18, 0.48, 0.34], scale: [0.9, 1.06, 1] }
            }
            transition={
              phase === "docking"
                ? { duration: 1.0, ease: SILK_EASE }
                : { duration: 0.95, ease: SILK_EASE }
            }
            style={{
              background:
                "radial-gradient(circle, rgba(59, 130, 246, 0.28) 0%, rgba(56, 189, 248, 0.14) 38%, rgba(37, 99, 235, 0.04) 64%, transparent 76%)",
            }}
            className="pointer-events-none absolute size-72 sm:size-88 rounded-full will-change-transform"
          />

          {/* Anel luminoso concêntrico nítido ao redor do brasão */}
          <motion.div
            initial={{ opacity: 0, scale: 0.72 }}
            animate={
              phase === "docking"
                ? { opacity: 0, scale: 1.95 }
                : { opacity: 1, scale: 1 }
            }
            transition={
              phase === "docking"
                ? { duration: 0.76, ease: SILK_EASE }
                : { duration: 0.65, ease: SILK_EASE }
            }
            className="pointer-events-none absolute size-36 sm:size-44 rounded-full border border-sky-300/22 shadow-[0_0_38px_rgba(37,99,235,0.34),inset_0_0_20px_rgba(56,189,248,0.12)] will-change-transform"
          />

          {/* Brasão CBMMT centralizado deslizando suavemente até o ícone superior esquerdo da barra lateral */}
          <motion.img
            ref={splashImgRef}
            src="/cbmmt-logo.png"
            alt=""
            initial={{ opacity: 0, scale: 0.74, x: 0, y: 0 }}
            animate={
              phase === "docking" && dockTarget
                ? {
                    opacity: dockTarget.fadeOut ? 0 : 1,
                    scale: dockTarget.scale,
                    x: dockTarget.x,
                    y: dockTarget.y,
                  }
                : { opacity: 1, scale: 1, x: 0, y: 0 }
            }
            transition={
              phase === "docking"
                ? { duration: DOCK_DURATION_S, ease: SILK_EASE }
                : { duration: 0.56, ease: SILK_EASE }
            }
            onAnimationComplete={() => {
              if (phase === "docking") {
                setPhase("revealing");
                setDockTarget(null);
              }
            }}
            className="relative z-10 size-24 sm:size-32 object-contain select-none will-change-transform drop-shadow-[0_12px_28px_rgba(37,99,235,0.46)]"
          />

          {/* Identificação institucional discreta sob o emblema */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={
              phase === "docking"
                ? { opacity: 0, y: -4 }
                : { opacity: 1, y: 0 }
            }
            transition={{
              duration: phase === "docking" ? 0.3 : 0.5,
              delay: phase === "docking" ? 0 : 0.16,
              ease: SILK_EASE,
            }}
            className="pointer-events-none absolute top-[calc(50%+78px)] sm:top-[calc(50%+94px)] z-10 flex flex-col items-center text-center will-change-transform"
          >
            <span className="font-heading text-sm sm:text-[15px] font-bold tracking-[0.22em] text-slate-100 uppercase">
              CBMMT
            </span>
            <span className="mt-1 text-[11px] font-medium tracking-[0.14em] text-blue-300/80 uppercase">
              Gestão de Temporários
            </span>
          </motion.div>
        </div>
      )}
    </SystemEntryContext.Provider>
  );
}
