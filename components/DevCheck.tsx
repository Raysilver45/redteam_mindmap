"use client";

import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export function DevCheck() {
  const [status, setStatus] = useState<string>("⏳ Vérification...");

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) {
      setStatus("🌐 Mode navigateur (hors Tauri)");
      return;
    }

    Promise.all([
      invoke<string>("ping"),
      invoke<string>("get_data_dir"),
    ])
      .then(([pong, dir]) => {
        setStatus(`✅ Tauri OK — ${pong} | data: ${dir}`);
      })
      .catch((err) => {
        setStatus(`❌ Erreur IPC: ${err}`);
      });
  }, []);

  return (
    <div className="fixed bottom-2 right-2 z-50 rounded-lg bg-muted px-3 py-2 font-mono text-xs text-muted-foreground shadow-lg border border-border">
      {status}
    </div>
  );
}