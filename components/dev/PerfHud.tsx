"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Masquage limité à la session courante : une relance de l'app réaffiche le HUD.
const HIDE_KEY = "rtm-perf-hidden";

export function PerfHud() {
  const [hidden, setHidden] = useState(false);
  const [stats, setStats] = useState({ fps: 0, worst: 0, jank: 0, renders: 0 });
  const jankRef = useRef(0);
  const worstRef = useRef(0);
  const rendersAtResetRef = useRef(0);

  // Purge l'ancien flag persistant (v1) qui masquait le HUD au-delà du restart,
  // puis restaure l'état de masquage de la session courante.
  useEffect(() => {
    localStorage.removeItem("rtm-perf");
    setHidden(sessionStorage.getItem(HIDE_KEY) === "1");
  }, []);

  const toggle = useCallback(() => {
    setHidden((h) => {
      const next = !h;
      sessionStorage.setItem(HIDE_KEY, next ? "1" : "0");
      return next;
    });
  }, []);

  // Bascule visible/masqué à tout moment, même HUD masqué.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "P" || e.key === "p")) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  // Boucle de mesure : deltas rAF (WebKitGTK n'expose pas longtask).
  useEffect(() => {
    if (hidden) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let frames = 0;

    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      // ignore les spikes de suspension / changement d'onglet
      if (dt > 0 && dt < 250) {
        acc += dt;
        frames += 1;
        if (dt > worstRef.current) worstRef.current = dt;
        if (dt > 33) jankRef.current += 1; // frame ≥ 2× le budget 60 Hz
      }
      if (acc >= 500 && frames > 0) {
        const w = (window as any).__rtmRenders || {};
        setStats({
          fps: Math.round(1000 / (acc / frames)),
          worst: Math.round(worstRef.current),
          jank: jankRef.current,
          renders: (w.FlowsintNode || 0) - rendersAtResetRef.current,
        });
        acc = 0;
        frames = 0;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hidden]);

  const reset = () => {
    jankRef.current = 0;
    worstRef.current = 0;
    rendersAtResetRef.current =
      ((window as any).__rtmRenders || {}).FlowsintNode || 0;
    setStats((s) => ({ ...s, worst: 0, jank: 0, renders: 0 }));
  };

  // État masqué : une puce minimale reste visible pour rouvrir sans console.
  if (hidden) {
    return (
      <button
        onClick={toggle}
        title="Réafficher le HUD perf (Ctrl+Shift+P)"
        className="fixed bottom-2 left-2 z-[9999] rounded-md border border-border bg-black/70 px-2 py-1 font-mono text-[10px] text-white/50 shadow-lg transition-colors hover:text-white"
      >
        ⏱ perf
      </button>
    );
  }

  return (
    <div className="fixed bottom-2 left-2 z-[9999] flex items-center gap-3 rounded-md border border-border bg-black/80 px-3 py-1.5 font-mono text-[10px] text-white shadow-lg">
      <span
        className={
          stats.fps >= 50
            ? "text-emerald-400"
            : stats.fps >= 30
              ? "text-amber-400"
              : "text-red-400"
        }
      >
        {stats.fps} fps
      </span>
      <span>worst {stats.worst} ms</span>
      <span>jank {stats.jank}</span>
      <span>renders {stats.renders}</span>
      <button onClick={reset} className="text-white/60 hover:text-white">
        reset
      </button>
      <button
        onClick={toggle}
        title="Masquer pour la session (Ctrl+Shift+P)"
        className="text-white/60 hover:text-white"
      >
        ×
      </button>
    </div>
  );
}