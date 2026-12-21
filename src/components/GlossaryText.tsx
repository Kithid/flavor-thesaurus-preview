"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/components/LocaleContext";
import { segmentGlossaryText } from "@/lib/glossary";

function GlossaryChip({
  label,
  definition,
}: {
  label: string;
  definition: string;
}) {
  const [hoverOpen, setHoverOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);

  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const popRef = useRef<HTMLSpanElement | null>(null);
  const tooltipId = useId();

  const isOpen = pinned || hoverOpen || focusOpen;

  // Dismiss on Escape or outside pointer click/tap
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPinned(false);
        setHoverOpen(false);
        setFocusOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPinned(false);
        setHoverOpen(false);
        setFocusOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [isOpen]);

  // Position fixed popover clamped strictly inside documentElement.clientWidth so it can never cause horizontal overflow
  useLayoutEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return;
    }
    const updatePosition = () => {
      if (!popRef.current || !wrapRef.current) return;
      const trigger = wrapRef.current.getBoundingClientRect();
      const pop = popRef.current.getBoundingClientRect();
      const margin = 12;
      const cw = document.documentElement.clientWidth || window.innerWidth;
      const maxLeft = Math.max(margin, cw - margin - pop.width);
      const idealLeft = trigger.left + trigger.width / 2 - pop.width / 2;
      const left = Math.round(Math.max(margin, Math.min(idealLeft, maxLeft)));
      const gap = 8;
      const placeBelow = trigger.top < pop.height + gap + 12;
      const top = Math.round(placeBelow ? trigger.bottom + gap : trigger.top - pop.height - gap);
      setCoords({ left, top });
    };
    updatePosition();
    window.addEventListener("scroll", updatePosition, { passive: true, capture: true });
    window.addEventListener("resize", updatePosition, { passive: true });
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isOpen]);

  return (
    <span
      ref={wrapRef}
      className="glossary-term-wrap"
      onMouseEnter={() => setHoverOpen(true)}
      onMouseLeave={() => setHoverOpen(false)}
    >
      <button
        type="button"
        className="glossary-term"
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        onFocus={() => setFocusOpen(true)}
        onBlur={(e) => {
          if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) {
            setFocusOpen(false);
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => !prev);
        }}
      >
        {label}
      </button>
      {isOpen ? (
        <span
          ref={popRef}
          id={tooltipId}
          role="tooltip"
          className="glossary-popover"
          style={
            coords
              ? { left: `${coords.left}px`, top: `${coords.top}px` }
              : { left: "12px", top: "0px", visibility: "hidden" }
          }
        >
          <span className="glossary-popover-title">{label}</span>
          <span className="glossary-popover-body">{definition}</span>
        </span>
      ) : null}
    </span>
  );
}

export function GlossaryText({ text }: { text: string }) {
  const t = useT();
  const segments = segmentGlossaryText(text);
  if (segments.length === 1 && segments[0].kind === "text") {
    return <>{text}</>;
  }
  return (
    <>
      {segments.map((seg, i) =>
        seg.kind === "text" ? (
          <span key={i}>{seg.text}</span>
        ) : (
          <GlossaryChip
            key={`${seg.key}-${i}`}
            label={seg.text}
            definition={t(`glossary.${seg.key}`)}
          />
        ),
      )}
    </>
  );
}
