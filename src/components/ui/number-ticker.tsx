import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { fmtNum } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface NumberTickerProps {
  /** Target numeric value to animate toward. */
  value: number;
  /** Animation duration in milliseconds. @default 750 */
  duration?: number;
  /** Optional delay before starting the count-up, in milliseconds. @default 0 */
  delay?: number;
  /** When false, holds at 0 until enabled (e.g. while an intro splash is active). @default true */
  start?: boolean;
  /** Changing this key restarts the count-up cleanly from 0 (e.g. on tab switch). */
  triggerKey?: string | number;
  /** Optional prefix rendered before the formatted number (e.g. "+"). */
  prefix?: string;
  /** Optional suffix rendered after the formatted number (e.g. "%"). */
  suffix?: string;
  /** Custom formatter; defaults to pt-BR integer formatting (`fmtNum`). */
  format?: (n: number) => string;
  className?: string;
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function NumberTicker({
  value,
  duration = 750,
  delay = 0,
  start = true,
  triggerKey,
  prefix = "",
  suffix = "",
  format = fmtNum,
  className,
}: NumberTickerProps) {
  const prefersReducedMotion = useReducedMotion();
  const safeTarget = Number.isFinite(value) ? Math.round(value) : 0;

  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion ? safeTarget : 0
  );

  const displayedRef = useRef<number>(prefersReducedMotion ? safeTarget : 0);
  const lastTriggerKeyRef = useRef<string | number | undefined>(triggerKey);
  const hasAnimatedOnceRef = useRef<boolean>(false);

  useEffect(() => {
    if (prefersReducedMotion) {
      displayedRef.current = safeTarget;
      setDisplayValue(safeTarget);
      hasAnimatedOnceRef.current = true;
      lastTriggerKeyRef.current = triggerKey;
      return;
    }

    if (!start) {
      return;
    }

    const triggerChanged = lastTriggerKeyRef.current !== triggerKey;
    lastTriggerKeyRef.current = triggerKey;

    const fromValue = !hasAnimatedOnceRef.current || triggerChanged ? 0 : displayedRef.current;
    hasAnimatedOnceRef.current = true;

    if (fromValue === safeTarget) {
      displayedRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    if (fromValue === 0) {
      displayedRef.current = 0;
      setDisplayValue(0);
    }

    let rafId: number | null = null;
    let delayTimer: number | null = null;

    const begin = () => {
      const startTime = performance.now();
      const delta = safeTarget - fromValue;
      const effectiveDuration = Math.max(260, duration);

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / effectiveDuration);
        const eased = easeOutExpo(progress);
        const current = progress >= 1 ? safeTarget : Math.round(fromValue + delta * eased);

        if (current !== displayedRef.current) {
          displayedRef.current = current;
          setDisplayValue(current);
        }

        if (progress < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          rafId = null;
        }
      };

      rafId = window.requestAnimationFrame(step);
    };

    if (delay > 0 && fromValue === 0) {
      delayTimer = window.setTimeout(begin, delay);
    } else {
      begin();
    }

    return () => {
      if (delayTimer !== null) window.clearTimeout(delayTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [safeTarget, duration, delay, start, triggerKey, prefersReducedMotion]);

  return (
    <span className={cn("inline-block tabular-nums", className)}>
      {prefix}
      {format(displayValue)}
      {suffix}
    </span>
  );
}

export default NumberTicker;
