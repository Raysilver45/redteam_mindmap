import { Suspense } from "react";
import { AuditWorkspace } from "@/components/audit/AuditWorkspace";

export default function AuditPage() {
  return (
    <Suspense
      fallback={
        <p className="text-muted-foreground p-8 text-sm">Chargement…</p>
      }
    >
      <AuditWorkspace />
    </Suspense>
  );
}