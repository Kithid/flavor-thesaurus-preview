"use client";

import { useEffect } from "react";

export function PlainCanvas() {
  useEffect(() => {
    document.body.dataset.plainCanvas = "true";
    return () => {
      delete document.body.dataset.plainCanvas;
    };
  }, []);
  return null;
}
