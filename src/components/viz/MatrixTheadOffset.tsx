"use client";

import { useEffect } from "react";

/**
 * Keeps the Pairing Matrix column headers visible below the sticky desktop
 * header. The thead is sticky inside the .matrix-scroll container, so when the
 * page scrolls the container's top under the masthead we push the thead down
 * by the overlap (CSS var --matrix-thead-top).
 */
export function MatrixTheadOffset() {
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const header = document.querySelector<HTMLElement>(".masthead");
      const headerBottom =
        header && getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
      document.querySelectorAll<HTMLElement>(".matrix-scroll").forEach((el) => {
        const offset = Math.max(0, Math.round(headerBottom - el.getBoundingClientRect().top));
        el.style.setProperty("--matrix-thead-top", offset + "px");
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
