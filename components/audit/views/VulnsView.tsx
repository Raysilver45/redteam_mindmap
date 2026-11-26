import { Audit } from "@/lib/tauri/audits";
import { ShieldAlert } from "lucide-react";

export function VulnsView({ audit }: { audit: Audit }) {
  return (
    <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-3 p-8">
      <ShieldAlert className="h-10 w-10 opacity-40" />
      <p className="text-sm font-medium text-foreground">Scope</p>
      <p className="max-w-md text-center text-xs">
        Canvas React Flow interactif pour l&apos;audit « {audit.name} » —
        implémenté à l&apos;étape 4.
      </p>
    </div>
  );
}