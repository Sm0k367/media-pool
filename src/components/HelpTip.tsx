"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

type Side = "top" | "bottom" | "left" | "right";

const GAP = 10;
const VIEW_PAD = 12;
const MAX_W = 320;

type Pos = { top: number; left: number; side: Side };

function placeTooltip(
  anchor: DOMRect,
  tip: DOMRect,
  preferred: Side,
): Pos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const order: Side[] = [preferred, "bottom", "top", "right", "left"].filter(
    (s, i, a) => a.indexOf(s) === i,
  ) as Side[];

  const trySide = (side: Side): Pos => {
    let top = 0;
    let left = 0;
    if (side === "bottom") {
      top = anchor.bottom + GAP;
      left = anchor.left + anchor.width / 2 - tip.width / 2;
    } else if (side === "top") {
      top = anchor.top - tip.height - GAP;
      left = anchor.left + anchor.width / 2 - tip.width / 2;
    } else if (side === "right") {
      top = anchor.top + anchor.height / 2 - tip.height / 2;
      left = anchor.right + GAP;
    } else {
      top = anchor.top + anchor.height / 2 - tip.height / 2;
      left = anchor.left - tip.width - GAP;
    }
    // Clamp into viewport
    left = Math.min(Math.max(VIEW_PAD, left), vw - tip.width - VIEW_PAD);
    top = Math.min(Math.max(VIEW_PAD, top), vh - tip.height - VIEW_PAD);
    return { top, left, side };
  };

  // Pick first side that mostly fits without heavy clamping
  for (const side of order) {
    let top = 0;
    let left = 0;
    if (side === "bottom") {
      top = anchor.bottom + GAP;
      left = anchor.left + anchor.width / 2 - tip.width / 2;
      if (top + tip.height <= vh - VIEW_PAD) return trySide(side);
    } else if (side === "top") {
      top = anchor.top - tip.height - GAP;
      left = anchor.left + anchor.width / 2 - tip.width / 2;
      if (top >= VIEW_PAD) return trySide(side);
    } else if (side === "right") {
      top = anchor.top + anchor.height / 2 - tip.height / 2;
      left = anchor.right + GAP;
      if (left + tip.width <= vw - VIEW_PAD) return trySide(side);
    } else {
      top = anchor.top + anchor.height / 2 - tip.height / 2;
      left = anchor.left - tip.width - GAP;
      if (left >= VIEW_PAD) return trySide(side);
    }
  }
  return trySide("bottom");
}

/**
 * Professional tooltip — portals to document.body so parent overflow
 * never clips the text. Smart flip so it stays fully on-screen.
 */
export function HelpTip({
  text,
  children,
  side = "top",
  className = "",
}: {
  text: string;
  children: React.ReactNode;
  side?: Side;
  className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => setMounted(true), []);

  const clearClose = () => {
    if (closeTimer.current != null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    clearClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), 120);
  };

  const show = () => {
    clearClose();
    setOpen(true);
  };

  const measure = useCallback(() => {
    const anchorEl = rootRef.current;
    const tipEl = tipRef.current;
    if (!anchorEl || !tipEl) return;
    const a = anchorEl.getBoundingClientRect();
    const t = tipEl.getBoundingClientRect();
    setPos(placeTooltip(a, t, side));
  }, [side]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    measure();
    const onMove = () => measure();
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, measure, text]);

  // Outside tap closes (touch)
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: Event) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || tipRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc, true);
    return () => document.removeEventListener("pointerdown", onDoc, true);
  }, [open]);

  useEffect(() => () => clearClose(), []);

  const tooltip =
    mounted &&
    open &&
    createPortal(
      <div
        ref={tipRef}
        role="tooltip"
        id={id}
        onMouseEnter={show}
        onMouseLeave={scheduleClose}
        className="pointer-events-auto fixed z-[10000] max-w-[min(320px,calc(100vw-1.5rem))] rounded-xl border border-orange-400/40 bg-[#140c12]/98 px-3.5 py-3 text-left text-[13px] font-medium leading-relaxed text-[#f5f0e8] shadow-[0_12px_40px_rgba(0,0,0,0.65),0_0_0_1px_rgba(255,107,44,0.12)] backdrop-blur-md"
        style={{
          top: pos ? pos.top : -9999,
          left: pos ? pos.left : -9999,
          width: "max-content",
          maxWidth: `min(${MAX_W}px, calc(100vw - 1.5rem))`,
          visibility: pos ? "visible" : "hidden",
        }}
      >
        <p className="m-0 whitespace-normal break-words">{text}</p>
      </div>,
      document.body,
    );

  return (
    <span
      ref={rootRef}
      className={`relative inline-flex max-w-full ${className}`}
      onMouseEnter={show}
      onMouseLeave={scheduleClose}
      onFocus={show}
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node)) {
          scheduleClose();
        }
      }}
      onClick={(e) => {
        const isTouch =
          typeof window !== "undefined" &&
          window.matchMedia("(hover: none), (pointer: coarse)").matches;
        if (isTouch) {
          e.stopPropagation();
          clearClose();
          setOpen((v) => !v);
        }
      }}
    >
      {children}
      {tooltip}
    </span>
  );
}

/** Small ? badge next to labels — safe inside buttons (not a button itself) */
export function HelpDot({ text }: { text: string }) {
  return (
    <HelpTip text={text} side="bottom">
      <span
        role="img"
        tabIndex={0}
        aria-label={`Help: ${text}`}
        className="ml-1.5 inline-flex h-7 w-7 shrink-0 cursor-help items-center justify-center rounded-full border border-orange-400/50 bg-orange-500/20 text-[11px] font-black text-orange-100 hover:bg-orange-500/40 focus:outline-none focus:ring-2 focus:ring-orange-400/50 sm:h-6 sm:w-6"
      >
        ?
      </span>
    </HelpTip>
  );
}

/**
 * Step strip — tip text always visible (no hover required).
 * Numbers 1–4 stay readable for everyone.
 */
export function EasySteps({
  steps,
}: {
  steps: { n: string; title: string; tip: string }[];
}) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((s) => (
        <div
          key={s.n}
          className="flex items-start gap-2.5 rounded-xl border border-orange-500/20 bg-orange-500/5 px-3 py-3"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ffc14a] to-[#ff6b2c] text-xs font-black text-black shadow-[0_0_12px_rgba(255,107,44,0.35)]">
            {s.n}
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-sm font-bold leading-snug text-zinc-100">
              {s.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              {s.tip}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
