import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CloudUpload } from "lucide-react";
import { cn } from "@/lib/utils";

export type UploadAnimPhase = "idle" | "absorbing" | "uploading" | "complete_fill" | "success";

interface ImportUploadDropzoneProps {
  phase: UploadAnimPhase;
  progress: number;
  fileName: string | null;
  disabled?: boolean;
  onSelectFile: (file: File | undefined) => void;
}

const BUBBLES = [
  { id: 1, size: 9, x: 10, y: -12, dx: 12, dy: -28, delay: 0.04 },
  { id: 2, size: 5.5, x: 22, y: -6, dx: 20, dy: -22, delay: 0.11 },
  { id: 3, size: 4, x: 4, y: -16, dx: 6, dy: -32, delay: 0.18 },
  { id: 4, size: 6.5, x: 16, y: -14, dx: 16, dy: -36, delay: 0.24 },
  { id: 5, size: 3.5, x: 26, y: -12, dx: 25, dy: -27, delay: 0.3 },
];

function CsvDocumentMiniCard({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={cn(
        "relative select-none rounded-[10px] border border-white/60 bg-gradient-to-b from-slate-50 via-slate-100 to-slate-200/95 shadow-[0_14px_28px_-8px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.9)]",
        compact ? "h-[46px] w-[38px] p-1.5" : "h-[60px] w-[49px] p-2"
      )}
    >
      {/* Dobra superior direita da folha */}
      <svg
        aria-hidden="true"
        viewBox="0 0 14 14"
        className={cn("pointer-events-none absolute top-0 right-0", compact ? "size-3" : "size-3.5")}
      >
        <path d="M0 0 L14 14 L0 14 Z" fill="#CBD5E1" />
        <path d="M0 0 L14 0 L14 14 Z" fill="#0F172A" fillOpacity="0.16" />
      </svg>

      {/* Linhas estilizadas da planilha */}
      <div className={cn("flex flex-col", compact ? "mt-1 gap-[3px]" : "mt-1.5 gap-[4.5px]")}>
        <span className="block h-[3px] w-[58%] rounded-full bg-slate-300" />
        <span className="block h-[3px] w-[86%] rounded-full bg-slate-300/90" />
        <span className="block h-[3px] w-[72%] rounded-full bg-slate-300/80" />
      </div>

      {/* Etiqueta CSV inferior */}
      <div
        className={cn(
          "absolute flex items-center gap-1 rounded-[4px] bg-emerald-600 font-mono font-extrabold tracking-wider text-white shadow-[0_2px_6px_rgba(5,150,105,0.45)]",
          compact ? "bottom-1.5 left-1 px-1 py-[1px] text-[7px]" : "bottom-2 left-1.5 px-1.5 py-[1.5px] text-[8.5px]"
        )}
      >
        <span>CSV</span>
      </div>
      <span
        aria-hidden="true"
        className={cn(
          "absolute rounded-full bg-slate-300",
          compact ? "right-1.5 bottom-2 size-[3px]" : "right-2 bottom-2.5 size-[4px]"
        )}
      />
    </div>
  );
}

export default function ImportUploadDropzone({
  phase,
  progress,
  fileName,
  disabled = false,
  onSelectFile,
}: ImportUploadDropzoneProps) {
  const prefersReduced = useReducedMotion();
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const isBusy = phase !== "idle";
  const isEmerald = phase === "complete_fill" || phase === "success";
  const showCrest = phase === "absorbing" || phase === "uploading";
  const clampedProgress = Math.max(0, Math.min(100, Math.round(progress)));

  const handleDragEnter = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || isBusy) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || isBusy) return;
    e.dataTransfer.dropEffect = "copy";
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (disabled || isBusy) return;
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      onSelectFile(droppedFile);
    }
  };

  const helperText = (() => {
    if (phase === "absorbing") return "Recebendo e integralizando o arquivo CSV...";
    if (phase === "uploading") return "Integralizando e analisando estrutura do arquivo CSV...";
    if (phase === "complete_fill" || phase === "success") {
      return "Arquivo integralizado — abrindo visualização e mapeamento...";
    }
    return "Ex.: PLANILHA DE BM TEMPORÁRIOS — AUXILIARES.csv · Arraste e solte ou clique para selecionar";
  })();

  return (
    <label
      data-testid="import-dropzone"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "glass-panel group relative flex min-h-[272px] sm:min-h-[304px] flex-col items-center justify-center overflow-hidden rounded-xl border px-4 py-10 sm:px-8 sm:py-12 text-center transition-[border-color,box-shadow] duration-300",
        isBusy || disabled ? "cursor-default" : "cursor-pointer",
        isEmerald
          ? "border-emerald-400/40 shadow-[0_24px_56px_-20px_rgba(16,185,129,0.30)]"
          : isDragging
            ? "border-blue-400/70 shadow-[0_24px_56px_-20px_rgba(59,130,246,0.38)]"
            : isHovered
              ? "border-blue-400/45"
              : "border-white/[0.12]"
      )}
    >
      {/* Brilho ambiente sutil responsivo ao estado */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background: isEmerald
            ? "radial-gradient(65% 65% at 50% 48%, rgba(16, 185, 129, 0.22) 0%, rgba(16, 185, 129, 0.05) 50%, transparent 78%)"
            : phase === "absorbing" || phase === "uploading"
              ? "radial-gradient(65% 65% at 50% 48%, rgba(245, 158, 11, 0.14) 0%, rgba(59, 130, 246, 0.08) 46%, transparent 78%)"
              : isDragging
                ? "radial-gradient(65% 65% at 50% 48%, rgba(59, 130, 246, 0.24) 0%, rgba(59, 130, 246, 0.06) 50%, transparent 78%)"
                : "radial-gradient(65% 65% at 50% 48%, rgba(59, 130, 246, 0.11) 0%, transparent 72%)",
        }}
      />

      {/* Palco central da cápsula animada */}
      <div className="relative z-10 flex w-full flex-col items-center justify-center pt-12 pb-3">
        <div className="relative flex items-center justify-center">
          {/* Card do arquivo CSV flutuando e sendo integralizado para dentro da cápsula */}
          <AnimatePresence>
            {(phase === "idle" || phase === "absorbing") && (
              <motion.div
                key="floating-csv-doc"
                aria-hidden="true"
                initial={false}
                animate={
                  phase === "absorbing"
                    ? {
                        x: -106,
                        y: 4,
                        rotate: 0,
                        scale: 0.74,
                        opacity: 1,
                      }
                    : isDragging
                      ? {
                          x: -74,
                          y: -40,
                          rotate: -2,
                          scale: 1.07,
                          opacity: 1,
                        }
                      : isHovered
                        ? {
                            x: -98,
                            y: -52,
                            rotate: -5,
                            scale: 1.04,
                            opacity: 1,
                          }
                        : {
                            x: -108,
                            y: -60,
                            rotate: -9,
                            scale: 1,
                            opacity: 0.96,
                          }
                }
                exit={{
                  opacity: 0,
                  scale: 0.65,
                  y: 12,
                  transition: { duration: 0.18 },
                }}
                transition={
                  prefersReduced
                    ? { duration: 0.15 }
                    : phase === "absorbing"
                      ? { type: "spring", stiffness: 290, damping: 24, mass: 0.85 }
                      : { type: "spring", stiffness: 240, damping: 20 }
                }
                className={cn(
                  "pointer-events-none absolute left-1/2 top-1/2 -ml-[24px] -mt-[30px]",
                  phase === "absorbing" ? "z-30" : "z-20"
                )}
              >
                <CsvDocumentMiniCard />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Container com largura controlada para alinhar anel tracejado, crista superior e cápsula */}
          <motion.div
            animate={{
              width: phase === "success" ? 210 : 326,
            }}
            transition={
              prefersReduced
                ? { duration: 0.15 }
                : { type: "spring", stiffness: 280, damping: 25, mass: 0.9 }
            }
            className="relative max-w-[calc(100vw-4rem)]"
          >
            {/* Anel tracejado externo (ativa ao passar o cursor ou arrastar arquivo) */}
            <motion.div
              aria-hidden="true"
              animate={{
                opacity: isEmerald ? 0.5 : isDragging ? 1 : isHovered ? 0.9 : showCrest ? 0.72 : 0.48,
                scale: isDragging ? 1.03 : isHovered && !isBusy ? 1.015 : 1,
              }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                "pointer-events-none absolute -inset-[8px] rounded-full border-[1.5px] border-dashed transition-colors duration-300",
                isEmerald
                  ? "border-emerald-400/45"
                  : isDragging
                    ? "border-blue-400/90"
                    : showCrest
                      ? "border-amber-400/45"
                      : "border-white/20 group-hover:border-blue-400/65"
              )}
            />

            {/* Crista curva orgânica superior (acomoda o documento na entrada e exibe a % durante o envio) */}
            <AnimatePresence>
              {showCrest && (
                <motion.div
                  key="organic-crest"
                  aria-hidden="true"
                  initial={{ opacity: 0, y: 12, scaleY: 0.5, x: -72 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scaleY: 1,
                    x: phase === "absorbing" ? -72 : 0,
                  }}
                  exit={{
                    opacity: 0,
                    y: 12,
                    scaleY: 0.4,
                    transition: { duration: 0.22, ease: [0.4, 0, 1, 1] },
                  }}
                  transition={
                    prefersReduced
                      ? { duration: 0.15 }
                      : { type: "spring", stiffness: 270, damping: 24 }
                  }
                  className="pointer-events-none absolute -top-[24px] left-1/2 z-10 -ml-[74px] flex h-[28px] w-[148px] items-center justify-center origin-bottom"
                >
                  <svg
                    viewBox="0 0 148 28"
                    className="absolute inset-0 h-full w-full overflow-visible"
                    preserveAspectRatio="none"
                  >
                    <defs>
                      <linearGradient id="crestFillObsidian" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="rgba(26, 41, 70, 0.96)" />
                        <stop offset="100%" stopColor="rgba(18, 30, 52, 0.96)" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 2,28 C 26,28 32,3 54,3 L 94,3 C 116,3 122,28 146,28 Z"
                      fill="url(#crestFillObsidian)"
                    />
                    <path
                      d="M 4,27.5 C 26,27.5 32,3 54,3 L 94,3 C 116,3 122,27.5 144,27.5"
                      fill="none"
                      stroke={phase === "uploading" ? "rgba(251, 191, 36, 0.36)" : "rgba(255, 255, 255, 0.16)"}
                      strokeWidth="1.15"
                    />
                  </svg>

                  <AnimatePresence mode="wait">
                    {phase === "uploading" && (
                      <motion.span
                        key="progress-pct"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -3 }}
                        transition={{ duration: 0.18 }}
                        className="num relative z-10 mt-1 text-[12px] font-bold tracking-tight text-amber-400"
                      >
                        {clampedProgress}%
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Micro-bolhas discretas ao concluir (canto superior direito da pílula verde) */}
            <AnimatePresence>
              {phase === "success" && !prefersReduced && (
                <div aria-hidden="true" className="pointer-events-none absolute -top-2 right-4 z-30">
                  {BUBBLES.map((b) => (
                    <motion.span
                      key={b.id}
                      initial={{ opacity: 0, x: b.x, y: b.y + 8, scale: 0.25 }}
                      animate={{
                        opacity: [0, 0.85, 0.65, 0],
                        x: [b.x, b.x + b.dx * 0.55, b.x + b.dx],
                        y: [b.y + 6, b.y + b.dy * 0.55, b.y + b.dy],
                        scale: [0.3, 1.05, 0.72],
                      }}
                      transition={{
                        duration: 0.9,
                        delay: b.delay,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      style={{ width: b.size, height: b.size }}
                      className="absolute rounded-full border border-emerald-200/60 bg-emerald-400/55 shadow-[0_0_10px_rgba(16,185,129,0.5)]"
                    />
                  ))}
                </div>
              )}
            </AnimatePresence>

            {/* Cápsula principal com efeito de integralização do arquivo */}
            <motion.div
              animate={{
                scale: isDragging ? 1.02 : 1,
              }}
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
              style={{
                background: isEmerald
                  ? "linear-gradient(180deg, #16A34A 0%, #15803D 100%)"
                  : "linear-gradient(180deg, rgba(22, 35, 60, 0.94) 0%, rgba(11, 19, 35, 0.98) 100%)",
                borderColor: isEmerald
                  ? "rgba(134, 239, 172, 0.45)"
                  : isDragging
                    ? "rgba(96, 165, 250, 0.7)"
                    : "rgba(255, 255, 255, 0.14)",
                boxShadow: isEmerald
                  ? "0 18px 40px -10px rgba(22, 163, 74, 0.58), inset 0 1px 0 rgba(255, 255, 255, 0.30)"
                  : isDragging
                    ? "0 18px 40px -12px rgba(37, 99, 235, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.18)"
                    : "0 18px 38px -14px rgba(0, 0, 0, 0.88), inset 0 1px 0 rgba(255, 255, 255, 0.12)",
              }}
              className="relative z-20 flex h-[64px] w-full items-center justify-center overflow-hidden rounded-full border px-3.5 transition-[background,border-color,box-shadow] duration-300"
            >
              {/* Camada de preenchimento líquido progressivo durante o envio/integralização */}
              {phase === "uploading" && (
                <motion.div
                  aria-hidden="true"
                  initial={{ width: "0%" }}
                  animate={{ width: `${clampedProgress}%` }}
                  transition={{ ease: "linear", duration: 0.12 }}
                  className="pointer-events-none absolute inset-y-0 left-0 z-0"
                  style={{
                    background:
                      "linear-gradient(90deg, rgba(59, 130, 246, 0.22) 0%, rgba(16, 185, 129, 0.30) 78%, rgba(251, 191, 36, 0.32) 100%)",
                    boxShadow: "inset -2px 0 12px rgba(251, 191, 36, 0.28)",
                  }}
                />
              )}

              {/* Documento sendo absorvido/integralizado dentro da cápsula durante o carregamento */}
              <AnimatePresence>
                {phase === "uploading" && (
                  <motion.div
                    key="sinking-doc-inside"
                    aria-hidden="true"
                    initial={{ x: -102, y: 2, scale: 0.9, opacity: 0.92 }}
                    animate={{
                      x: 34,
                      y: 10 + (clampedProgress / 100) * 28,
                      scale: 0.85 - (clampedProgress / 100) * 0.22,
                      opacity: Math.max(0.14, 0.82 - (clampedProgress / 100) * 0.68),
                    }}
                    exit={{ opacity: 0, y: 34, scale: 0.55 }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="pointer-events-none absolute left-1/2 top-1/2 z-[1] -ml-[19px] -mt-[23px]"
                  >
                    <CsvDocumentMiniCard compact />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Conteúdo interno da cápsula por fase */}
              <AnimatePresence mode="wait">
                {phase === "idle" && (
                  <motion.div
                    key="capsule-idle"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="relative z-10 flex w-full items-center gap-3 pr-2"
                  >
                    <span
                      className={cn(
                        "grid size-11 shrink-0 place-items-center rounded-full border transition-all duration-200",
                        isDragging
                          ? "border-blue-400/50 bg-blue-500/20 text-blue-300 scale-105"
                          : "border-white/[0.10] bg-white/[0.06] text-blue-300 group-hover:border-blue-400/35 group-hover:bg-blue-500/15 group-hover:text-blue-200"
                      )}
                    >
                      <CloudUpload className="size-5" />
                    </span>
                    <span className="truncate text-sm font-semibold tracking-tight text-slate-100">
                      {isDragging ? "Solte o arquivo para integralizar" : "Arraste ou clique para enviar"}
                    </span>
                  </motion.div>
                )}

                {phase === "absorbing" && (
                  <motion.div
                    key="capsule-absorbing"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.22 }}
                    className="relative z-10 flex w-full items-center pl-[58px] pr-3"
                  >
                    <span className="truncate text-sm font-semibold tracking-tight text-white">
                      {fileName ?? "arquivo.csv"}
                    </span>
                  </motion.div>
                )}

                {phase === "uploading" && (
                  <motion.div
                    key="capsule-uploading"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.18 }}
                    className="relative z-10 flex w-full items-center gap-3 px-1.5"
                  >
                    <motion.span
                      animate={prefersReduced ? undefined : { y: [0, -2, 0] }}
                      transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-white/[0.08] text-slate-200"
                    >
                      <CloudUpload className="size-4" />
                    </motion.span>
                    <span className="min-w-0 flex-1 truncate text-left text-sm font-semibold tracking-tight text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
                      {fileName ?? "arquivo.csv"}
                    </span>
                  </motion.div>
                )}

                {phase === "complete_fill" && (
                  <motion.div
                    key="capsule-complete-fill"
                    initial={{ opacity: 0, y: 10, scale: 0.85 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.85 }}
                    transition={{ type: "spring", stiffness: 360, damping: 22 }}
                    className="relative z-10 flex items-center justify-center text-white"
                  >
                    <CloudUpload className="size-6 stroke-[2.2]" />
                  </motion.div>
                )}

                {phase === "success" && (
                  <motion.div
                    key="capsule-success"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="relative z-10 flex items-center justify-center gap-2 text-white"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-5 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <motion.path
                        d="M5 13l4.5 4.5L19 7.5"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: prefersReduced ? 0.1 : 0.34, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </svg>
                    <span className="whitespace-nowrap text-sm font-bold tracking-tight">Integrado</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        </div>
      </div>

      {/* Texto auxiliar discreto abaixo da cápsula */}
      <p className="relative z-10 mt-3 max-w-md text-xs text-slate-400">
        {helperText}
      </p>

      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        disabled={disabled || isBusy}
        className="hidden"
        data-testid="import-file-input"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          onSelectFile(picked);
        }}
      />
    </label>
  );
}
