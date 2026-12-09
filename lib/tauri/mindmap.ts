import { invoke } from "@tauri-apps/api/core";

export interface Mindmap {
  id: string;
  audit_id: string;
  template_name: string;
  created_at: string;
  updated_at: string;
}

export interface Technique {
  id: string;
  mindmap_id: string;
  template_id: string;
  name: string;
  category: string | null;
  description: string | null;
  status: string;
  severity: string | null;
  position_x: number | null;
  position_y: number | null;
  data: string; // JSON
}

export interface Relation {
  id: string;
  mindmap_id: string;
  source_technique_id: string;
  target_technique_id: string;
  label: string | null;
  animated: boolean;
  style: string | null;
}

export interface TechniquePayload {
  template_id: string;
  name: string;
  category?: string | null;
  description?: string | null;
  status: string;
  severity?: string | null;
  position_x: number;
  position_y: number;
  data: string;
}

export interface RelationPayload {
  source_template_id: string;
  target_template_id: string;
  label?: string | null;
  animated: boolean;
  style?: string | null;
}

export const getMindmap = (auditId: string, templateName: string) =>
  invoke<Mindmap | null>("get_mindmap", {
    auditId,
    templateName,
  });

export const getMindmapTechniques = (mindmapId: string) =>
  invoke<Technique[]>("get_mindmap_techniques", { mindmapId });

export const getMindmapRelations = (mindmapId: string) =>
  invoke<Relation[]>("get_mindmap_relations", { mindmapId });

export const initMindmap = (
  auditId: string,
  templateName: string,
  techniques: TechniquePayload[],
  relations: RelationPayload[]
) =>
  invoke<Mindmap>("init_mindmap", {
    req: {
      audit_id: auditId,
      template_name: templateName,
      techniques,
      relations,
    },
  });

export const updateTechniquePosition = (
  techniqueId: string,
  positionX: number,
  positionY: number
) =>
  invoke<void>("update_technique_position", {
    req: {
      technique_id: techniqueId,
      position_x: positionX,
      position_y: positionY,
    },
  });

export interface PositionUpdate {
  technique_id: string;
  position_x: number;
  position_y: number;
}

export const updateTechniquePositions = (req: PositionUpdate[]) =>
  invoke<void>("update_technique_positions", { req });

export const updateTechniqueStatus = (techniqueId: string, status: string) =>
  invoke<void>("update_technique_status", {
    req: {
      technique_id: techniqueId,
      status,
    },
  });
