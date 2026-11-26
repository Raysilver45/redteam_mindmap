"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Audit,
  createAudit,
  deleteAudit,
  isTauri,
  listAudits,
} from "@/lib/tauri/audits";
import Link from "next/link";

export default function AuditsPage() {
  const [audits, setAudits] = useState<Audit[]>([]);
  const [name, setName] = useState("");
  const [client, setClient] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    if (!isTauri()) return;
    setAudits(await listAudits());
  }, []);

  useEffect(() => {
    refresh().finally(() => setReady(true));
  }, [refresh]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createAudit({ name, client: client || null });
      setName("");
      setClient("");
      await refresh();
    } catch (err) {
      setError(String(err));
    }
  };

  if (!isTauri()) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-muted-foreground">
          Mode navigateur : la gestion des audits nécessite l&apos;application
          desktop (lance <code>npm run tauri dev</code>).
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">Audits</h1>

      <form onSubmit={onSubmit} className="mb-8 flex gap-2">
        <input
          className="border-border bg-background rounded-md border px-3 py-2 text-sm"
          placeholder="Nom de l'audit *"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="border-border bg-background rounded-md border px-3 py-2 text-sm"
          placeholder="Client"
          value={client}
          onChange={(e) => setClient(e.target.value)}
        />
        <button
          type="submit"
          className="bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium"
        >
          Créer
        </button>
      </form>

      {error && <p className="mb-4 text-sm text-red-500">{error}</p>}

            {!ready ? (
        <p className="text-muted-foreground text-sm">Chargement…</p>
      ) : audits.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Aucun audit. Crée le premier ci-dessus.
        </p>
      ) : (
        <ul className="space-y-2">
          {audits.map((a) => (
            <li
              key={a.id}
              className="border-border hover:bg-muted/50 flex items-center justify-between rounded-lg border px-4 py-3 transition-colors"
            >
              <Link
                href={`/audit?id=${a.id}`}
                className="flex flex-1 items-center justify-between gap-4"
              >
                <div>
                  <p className="font-medium">{a.name}</p>
                  <p className="text-muted-foreground text-xs">
                    {a.client ?? "—"} · {a.status} · créé le{" "}
                    {new Date(a.created_at + "Z").toLocaleDateString("fr-FR")}
                  </p>
                </div>
                <span className="text-muted-foreground shrink-0 text-xs">
                  Ouvrir →
                </span>
              </Link>

              <button
                className="text-muted-foreground hover:text-red-500 ml-4 shrink-0 text-xs"
                onClick={async () => {
                  await deleteAudit(a.id);
                  await refresh();
                }}
              >
                Supprimer
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}