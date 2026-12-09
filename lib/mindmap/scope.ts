import { Node, Edge } from "reactflow";

export const MAX_DEPTH = 6;
export const MAX_CHILDREN = 12;

export interface ScopeExpand {
  children: boolean;
  ancestors: boolean;
}

export interface ScopeResult {
  nodes: Node[];
  edges: Edge[];
}

const COL_X = 450;
const SLOT_Y = 150;

/**
 * Lot borné façon Floorplan : root + chaîne d'ancêtres (≤ MAX_DEPTH)
 * + enfants directs (≤ MAX_CHILDREN), connecteurs "+N" si dépassement.
 * Les références `data` sont conservées telles quelles (memo skip).
 */
export function computeScope(
  all: { nodes: Node[]; edges: Edge[] },
  rootId: string,
  expand: ScopeExpand
): ScopeResult | null {
  const byId = new Map(all.nodes.map((n) => [n.id, n]));
  const root = byId.get(rootId);
  if (!root) return null;

  // --- ancêtres : BFS incoming, profondeur non bornée pour compter le caché ---
  const depthOf = new Map<string, number>();
  let frontier = [rootId];
  let depth = 0;
  while (frontier.length) {
    depth++;
    const next: string[] = [];
    for (const id of frontier) {
      for (const e of all.edges) {
        if (e.target === id && e.source !== rootId && !depthOf.has(e.source)) {
          depthOf.set(e.source, depth);
          next.push(e.source);
        }
      }
    }
    frontier = next;
  }
  const maxDepth = expand.ancestors ? Infinity : MAX_DEPTH;
  const ancestorIds = [...depthOf.entries()].filter(([, d]) => d <= maxDepth);
  const hiddenAncestors = [...depthOf.values()].filter((d) => d > maxDepth).length;

  // --- enfants directs ---
  const childIds = [...new Set(all.edges.filter((e) => e.source === rootId).map((e) => e.target))];
  const shownChildren = expand.children ? childIds : childIds.slice(0, MAX_CHILDREN);
  const hiddenChildren = childIds.length - shownChildren.length;

  // --- layout 3 colonnes ---
  const placed: Node[] = [];
  const push = (n: Node, x: number, y: number, extraClass = "") => {
    placed.push({
      ...n,
      position: { x, y },
      parentNode: undefined, // aplati : pas de groupes en vue sujet
      className: `anim-move scope-in ${extraClass}`.trim(),
      style: { ...n.style, animationDelay: `${placed.length * 25}ms` },
      data: n.data, // référence inchangée
    });
  };

  // ancêtres groupés par profondeur
  const byDepth = new Map<number, string[]>();
  for (const [id, d] of ancestorIds) {
    if (!byDepth.has(d)) byDepth.set(d, []);
    byDepth.get(d)!.push(id);
  }
  for (const [d, ids] of byDepth) {
    ids.forEach((id, i) => {
      const n = byId.get(id);
      if (n) push(n, -d * COL_X, (i - (ids.length - 1) / 2) * SLOT_Y);
    });
  }

  push(root, 0, 0, "is-focus");

  let childY = 0;
  const childStart = -((shownChildren.length - 1) * 80) / 2;
  shownChildren.forEach((id, i) => {
    const n = byId.get(id);
    if (!n) return;
    const hasDesc = n.data?.description && n.data.description.trim() !== "";
    push(n, COL_X, childStart + childY);
    childY += hasDesc ? 160 : 70;
    void i;
  });

  // --- connecteurs "+N" ---
  const lotIds = new Set<string>([rootId, ...ancestorIds.map(([id]) => id), ...shownChildren]);
  const connectors: Node[] = [];
  if (hiddenChildren > 0) {
    connectors.push({
      id: "__more_children__",
      type: "flowsintNode",
      position: { x: COL_X, y: childStart + childY + 40 },
      className: "anim-move scope-in",
      data: { title: `+${hiddenChildren} suites`, labels: ["voir"], connector: true, kind: "children" },
    } as Node);
  }
  if (hiddenAncestors > 0) {
    const deepest = Math.max(...ancestorIds.map(([, d]) => d), 0);
    connectors.push({
      id: "__more_ancestors__",
      type: "flowsintNode",
      position: { x: -(deepest + 1) * COL_X, y: 0 },
      className: "anim-move scope-in",
      data: { title: `+${hiddenAncestors} prérequis`, labels: ["voir"], connector: true, kind: "ancestors" },
    } as Node);
  }
  
  const edges: Edge[] = all.edges
    .filter((e) => lotIds.has(e.source) && lotIds.has(e.target))
    .map((e) => ({
      ...e,
      className: "is-lit",
      animated: false,
      style: { ...e.style, opacity: 1, pointerEvents: "none", transition: "opacity .3s ease" },
    }));
  if (hiddenChildren > 0)
    edges.push({
      id: "__e_more_children__",
      source: rootId,
      target: "__more_children__",
      className: "is-lit",
      style: { opacity: 1, pointerEvents: "none" },
    } as Edge);
  if (hiddenAncestors > 0)
    edges.push({
      id: "__e_more_ancestors__",
      source: "__more_ancestors__",
      target: rootId,
      className: "is-lit",
      style: { opacity: 1, pointerEvents: "none" },
    } as Edge);

  return { nodes: [...placed, ...connectors], edges };
}