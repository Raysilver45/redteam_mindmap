"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LayoutDashboard, Network, Monitor, Radar, Settings } from "lucide-react";

type Item = {
  key: string;
  label: string;
  icon: typeof LayoutDashboard;
  href: string;
  active: boolean;
};

export function IconRail() {
  const pathname = usePathname();
  const params = useSearchParams();
  const auditId = params.get("id");
  const view = params.get("view") ?? "mindmap";
  const auditHref = (v: string) => (auditId ? `/audit?id=${auditId}&view=${v}` : "/audits");

  const top: Item[] = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/audits", active: pathname.startsWith("/audits") },
    { key: "map", label: "Carte", icon: Network, href: auditHref("mindmap"), active: pathname.startsWith("/audit") && view === "mindmap" },
    { key: "hosts", label: "Périmètre", icon: Monitor, href: auditHref("scope"), active: pathname.startsWith("/audit") && view === "scope" },
    { key: "veille", label: "Veille", icon: Radar, href: "/veille", active: pathname.startsWith("/veille") },
  ];
  const bottom: Item = { key: "settings", label: "Paramètres", icon: Settings, href: "/settings", active: pathname.startsWith("/settings") };

  const render = (it: Item) => (
    <Link
      key={it.key}
      href={it.href}
      aria-label={it.label}
      aria-current={it.active ? "page" : undefined}
      className={`group relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
        it.active ? "bg-primary/10" : "hover:bg-muted"
      }`}
    >
      {it.active && (
        <span className="absolute -left-[10px] h-6 w-[3px] rounded-r-full bg-primary" />
      )}
      <it.icon
        size={20}
        strokeWidth={1.75}
        className={it.active ? "text-primary" : "text-muted-foreground group-hover:text-foreground"}
      />
      <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground opacity-0 shadow-lg transition-opacity delay-150 duration-150 group-hover:opacity-100">
        {it.label}
      </span>
    </Link>
  );

  return (
    <aside className="flex w-[60px] shrink-0 flex-col items-center justify-between border-r border-border bg-card py-3">
      <nav className="flex flex-col items-center gap-2" aria-label="Navigation principale">
        {top.map(render)}
      </nav>
      <div className="flex flex-col items-center gap-2">
        <div className="h-px w-8 bg-border" />
        {render(bottom)}
      </div>
    </aside>
  );
}