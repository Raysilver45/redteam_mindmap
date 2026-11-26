"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderKanban, Radar, Settings, ShieldHalf } from "lucide-react";

const ITEMS = [
  { href: "/audits", label: "Audits", icon: FolderKanban },
  { href: "/veille", label: "Veille", icon: Radar },
  { href: "/settings", label: "Paramètres", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="border-border bg-muted/30 flex w-56 shrink-0 flex-col border-r">
      <div className="border-border flex h-14 items-center gap-2 border-b px-4">
        <ShieldHalf className="text-primary h-5 w-5" />
        <span className="text-sm font-semibold tracking-tight">
          RedTeam Mindmap
        </span>
      </div>

      <nav className="flex flex-1 flex-col gap-1 p-3">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                active
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="border-border text-muted-foreground border-t p-3 text-[11px]">
        v0.3.0 — desktop
      </div>
    </aside>
  );
}