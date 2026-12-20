"use client";

import { useLayoutEffect } from "react";
import { spotlightDateFor, spotlightSetForDate } from "@/lib/spotlightRotation";

/** Keeps the day's spotlight set correct after client-side navigation (the inline script covers full page loads). */
export function SpotlightDaySync({ sets }: { sets: number }) {
  useLayoutEffect(() => {
    const k = spotlightSetForDate(spotlightDateFor(window.location.search), sets);
    document.documentElement.setAttribute("data-spotlight", String(k));
  }, [sets]);
  return null;
}
