import { useEffect, useRef, useState } from "react";
import { rupees } from "./format";

const VISIT_KEY = "coconut-motion-visit";

export function beginMotionVisit() {
  const id = crypto.randomUUID();
  try {
    sessionStorage.setItem(VISIT_KEY, id);
  } catch {
    /* ignore */
  }
  return id;
}

export function motionVisitId() {
  try {
    return sessionStorage.getItem(VISIT_KEY) || "";
  } catch {
    return "";
  }
}

export function motionOnce(visit: string, key: string) {
  if (!visit) return false;
  const store = `coconut-motion:${visit}:${key}`;
  try {
    if (sessionStorage.getItem(store)) return false;
    sessionStorage.setItem(store, "1");
    return true;
  } catch {
    return false;
  }
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      setReduced(mq.matches);
      document.documentElement.classList.toggle("reduced-motion", mq.matches);
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return reduced;
}

function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3;
}

/** Year profit figure: counts once per play epoch; reduced motion shows final rupees immediately. */
export function ProfitCount({ paise, play, reduced }: { paise: number; play: boolean; reduced: boolean }) {
  const [shown, setShown] = useState(paise);
  const run = useRef(0);

  useEffect(() => {
    if (reduced || !play) {
      setShown(paise);
      return;
    }
    const token = ++run.current;
    const start = performance.now();
    const duration = 650;
    const from = 0;
    const tick = (now: number) => {
      if (token !== run.current) return;
      const t = Math.min(1, (now - start) / duration);
      const v = Math.round(from + (paise - from) * easeOutCubic(t));
      setShown(v);
      if (t < 1) requestAnimationFrame(tick);
    };
    setShown(0);
    requestAnimationFrame(tick);
  }, [paise, play, reduced]);

  return <span className="big-inner" style={{ fontVariantNumeric: "tabular-nums" }}>{rupees(shown)}</span>;
}