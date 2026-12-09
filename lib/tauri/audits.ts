import { invoke } from "@tauri-apps/api/core";

export interface Audit {
  id: string;
  name: string;
  client: string | null;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface NewAudit {
  name: string;
  client?: string | null;
  description?: string | null;
}

export const isTauri = () =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const listAudits = () => invoke<Audit[]>("list_audits");
export const getAudit = (id: string) => invoke<Audit | null>("get_audit", { id });
export const createAudit = (payload: NewAudit) =>
  invoke<Audit>("create_audit", { payload });
export const deleteAudit = (id: string) => invoke<void>("delete_audit", { id });