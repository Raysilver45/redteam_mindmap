"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { FileText, Globe, Network, ShieldAlert } from "lucide-react";
import Link from "next/link";

import { Audit, getAudit, isTauri } from "@/lib/tauri/audits";
import { MindmapView } from "./views/MindmapView";
import { ScopeView } from "./views/ScopeView";
import { VulnsView } from "./views/VulnsView";
import { ReportView } from "./views/ReportView";

const VIEWS = [
  { id: "mindmap", label: "Mindmap", icon: Network },
  { id: "scope", label: "Périmètre", icon: Globe },
  { id: "vulns", label: "Vulnérabilités", icon: ShieldAlert },
  { id: "report", label: "Rapport", icon: FileText },
] as const;

type ViewId = (typeof VIEWS)[number]["id"];

export function AuditWorkspace() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const id = params.get("id");
  const view = (params.get("view") as ViewId | null) ?? "mindmap";

  const [audit, setAudit] = useState<Audit | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isTauri() || !id) {
      setAudit(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    getAudit(id)
      .then(setAudit)
      .finally(() => setLoading(false));
  }, [id]);

  if (!id) {
    return (
      <p className="text-muted-foreground p-8 text-sm">
        Aucun audit sélectionné.{" "}
        <Link href="/audits" className="text-primary underline">
          Choisir un audit
        </Link>
      </p>
    );
  }

  if (loading) {
    return <p className="text-muted-foreground p-8 text-sm">Chargement…</p>;
  }

  if (!audit) {
    return (
      <p className="text-muted-foreground p-8 text-sm">
        Audit introuvable (id: {id}).
      </p>
    );
  }

  const switchView = (v: ViewId) =>
    router.push(`${pathname}?id=${audit.id}&view=${v}`);

  return (
    <div className="flex h-full flex-col">
      {/* Header de l'audit */}
      <header className="border-border flex h-14 items-center justify-between border-b px-6">
        <div>
          <h1 className="text-sm font-semibold">{audit.name}</h1>
          <p className="text-muted-foreground text-[11px]">
            {audit.client ?? "Sans client"} · {audit.status}
          </p>
        </div>
      </header>

      {/* Onglets de vues */}
      <div className="border-border flex gap-1 border-b px-6">
        {VIEWS.map(({ id: vid, label, icon: Icon }) => (
          <button
            key={vid}
            onClick={() => switchView(vid)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition-colors ${
              view === vid
                ? "border-primary text-primary font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Contenu de la vue */}
      <div className="flex-1 overflow-auto">
        {view === "mindmap" && <MindmapView audit={audit} />}
        {view === "scope" && <ScopeView audit={audit} />}
        {view === "vulns" && <VulnsView audit={audit} />}
        {view === "report" && <ReportView audit={audit} />}
      </div>
    </div>
  );
}