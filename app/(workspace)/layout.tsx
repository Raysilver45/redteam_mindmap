import { Suspense } from "react";
import { IconRail } from "@/components/layout/IconRail";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      <Suspense fallback={<div className="w-[60px] shrink-0 border-r border-border bg-card" />}>
        <IconRail />
      </Suspense>
      <main className="relative flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}