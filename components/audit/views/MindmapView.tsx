"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  useNodesState,
  useEdgesState,
  Node,
  Edge,
  OnNodesChange,
  applyNodeChanges,
} from "reactflow";
import "reactflow/dist/style.css";

import { toSvg } from "html-to-image";
import { getNodesBounds } from "reactflow";

import FlowsintNode from "@/components/mindmap/FlowsintNode";
import MindmapControls from "@/components/mindmap/MindmapControls";
import TechniquePanel from "@/components/mindmap/TechniquePanel";

import { Audit } from "@/lib/tauri/audits";
import {
  getMindmap,
  getMindmapTechniques,
  getMindmapRelations,
  initMindmap,
  updateTechniquePosition,
  updateTechniqueStatus,
} from "@/lib/tauri/mindmap";

import { dataAD } from "@/lib/mindmap/dataAD";
import { dataAS400 } from "@/lib/mindmap/dataAS400";
import { dataRedTeam } from "@/lib/mindmap/dataRedTeam";

const nodeTypes = { flowsintNode: FlowsintNode };

const MAP_TEMPLATES: Record<string, { nodes: Node[]; edges: Edge[] }> = {
  AD: dataAD,
  AS400: dataAS400,
  REDTEAM: dataRedTeam,
};

export function MindmapView({ audit }: { audit: Audit }) {
  const [selectedTemplate, setSelectedTemplate] = useState("AD");
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [loading, setLoading] = useState(true);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const mindmapIdRef = useRef<string | null>(null);

  // Charge ou initialise le mindmap depuis SQLite
  const loadMindmap = useCallback(
    async (templateName: string) => {
      setLoading(true);
      try {
        let mindmap = await getMindmap(audit.id, templateName);

                if (!mindmap) {
          // Premier accès : initialise depuis le template
          const template = MAP_TEMPLATES[templateName];

          // ⬇️ Résout la chaîne de parentNode → coordonnées ABSOLUES
          const byId = new Map(template.nodes.map((n) => [n.id, n]));
          const absPos = (n: Node) => {
            let x = n.position.x;
            let y = n.position.y;
            let pid = (n as any).parentNode as string | undefined;
            let guard = 0;
            while (pid && guard++ < 10) {
              const p = byId.get(pid);
              if (!p) break;
              x += p.position.x;
              y += p.position.y;
              pid = (p as any).parentNode as string | undefined;
            }
            return { x, y };
          };

            const techniques = template.nodes.map((n) => {
            const pos = absPos(n);
            return {
              template_id: n.id,
              name: n.data?.title || n.data?.label || "Unknown",
              category: n.data?.category || null,
              description: n.data?.description || null,
              status: n.data?.status || "not-tested",
              severity: n.data?.severity || null,
              position_x: pos.x,
              position_y: pos.y,
              data: JSON.stringify(n),
            };
          });

          const relations = template.edges.map((e) => ({
            source_template_id: e.source,
            target_template_id: e.target,
            label: typeof e.label === "string" ? e.label : null, // ⬅️ narrowing
            animated: e.animated || false,
            style: JSON.stringify(e.style || {}),
          }));

          mindmap = await initMindmap(
            audit.id,
            templateName,
            techniques,
            relations
          );
        }

        mindmapIdRef.current = mindmap.id;

        // Charge techniques et relations
        const [techs, rels] = await Promise.all([
          getMindmapTechniques(mindmap.id),
          getMindmapRelations(mindmap.id),
        ]);

                // Maps de reconstruction : template_id -> db_id, et positions absolues
        const templateIdToDbId = new Map(techs.map((t) => [t.template_id, t.id]));
        const absPosById = new Map(
          techs.map((t) => [t.id, { x: t.position_x ?? 0, y: t.position_y ?? 0 }])
        );

        const loadedNodes: Node[] = techs.map((t) => {
          const original = JSON.parse(t.data) as Node;
          const parentDbId = original.parentNode
            ? templateIdToDbId.get(original.parentNode as string)
            : undefined;

          // Position stockée = ABSOLUE ; React Flow attend du RELATIF sous parentNode
          let position = { x: t.position_x ?? 0, y: t.position_y ?? 0 };
          if (parentDbId) {
            const p = absPosById.get(parentDbId)!;
            position = { x: position.x - p.x, y: position.y - p.y };
          }

          return {
            ...original, // ⬅️ restaure style (dimensions du groupe), type, extent, zIndex…
            id: t.id,
            position,
            parentNode: parentDbId,
            data: { ...(original.data ?? {}), status: t.status, db_id: t.id },
          } as Node;
        });

        // Map template_id -> db_id pour les edges
        const idMap = new Map(techs.map((t) => [t.template_id, t.id]));

        const loadedEdges: Edge[] = rels
          .map((r) => ({
            id: r.id,
            source: idMap.get(
              techs.find((t) => t.id === r.source_technique_id)?.template_id ||
                ""
            )!,
            target: idMap.get(
              techs.find((t) => t.id === r.target_technique_id)?.template_id ||
                ""
            )!,
            label: r.label || undefined,
            animated: r.animated,
            style: {
              ...(r.style ? JSON.parse(r.style) : {}),
              opacity: 0,
              transition: "opacity 0.4s ease",
              pointerEvents: "none",
            },
            focusable: false,
            interactionWidth: 0,
          }))
          .filter((e) => e.source && e.target);

        setNodes(loadedNodes);
        setEdges(loadedEdges);
      } catch (err) {
        console.error("Erreur chargement mindmap:", err);
      } finally {
        setLoading(false);
      }
    },
    [audit.id]
  );

  useEffect(() => {
    loadMindmap(selectedTemplate);
  }, [selectedTemplate, loadMindmap]);

  const handleSwitchTemplate = (id: string) => {
    setSelectedTemplate(id);
    setSelectedNode(null);
  };

    // Résout la position absolue d'un nœud dans la hiérarchie actuelle
  const toAbsolute = (id: string, list: Node[]): { x: number; y: number } => {
    const n = list.find((nn) => nn.id === id);
    if (!n) return { x: 0, y: 0 };
    if (!n.parentNode) return { ...n.position };
    const p = toAbsolute(n.parentNode as string, list);
    return { x: n.position.x + p.x, y: n.position.y + p.y };
  };

  const handleNodesChange: OnNodesChange = useCallback(
    (changes) => {
      setNodes((nds) => applyNodeChanges(changes, nds));

      changes.forEach((change) => {
        if (change.type === "position" && change.position && !change.dragging) {
          // État courant + le changement appliqué, pour résoudre la chaîne parent
          const list = nodes.map((n) =>
            n.id === change.id ? { ...n, position: change.position! } : n
          );
          const node = list.find((n) => n.id === change.id);
          if (!node?.data?.db_id) return;
          const abs = toAbsolute(change.id, list);
          updateTechniquePosition(node.data.db_id, abs.x, abs.y).catch(
            console.error
          );
        }
      });
    },
    [nodes, setNodes]
  );

    const onNodeClick = useCallback(
    (_: React.MouseEvent, clickedNode: Node) => {
      setSelectedNode(clickedNode);
      const nodeId = clickedNode.id;

      const getAncestors = (
        id: string,
        allEdges: Edge[],
        depth = 1
      ): Record<string, number> => {
        let map: Record<string, number> = {};
        allEdges
          .filter((e) => e.target === id)
          .forEach((e) => {
            map[e.source] = depth;
            map = { ...map, ...getAncestors(e.source, allEdges, depth + 1) };
          });
        return map;
      };

      const ancestorsMap = getAncestors(nodeId, edges);
      const targetNodeIds = edges
        .filter((e) => e.source === nodeId)
        .map((e) => e.target);

      const clickX = clickedNode.positionAbsolute?.x ?? clickedNode.position.x;
      const clickY = clickedNode.positionAbsolute?.y ?? clickedNode.position.y;

      setNodes((nds: Node[]) => {
        const directParents = Object.entries(ancestorsMap)
          .filter(([_, depth]) => depth === 1)
          .sort((a, b) => {
            const nodeA = nds.find((n) => n.id === a[0]);
            const nodeB = nds.find((n) => n.id === b[0]);
            return (nodeA?.position.y ?? 0) - (nodeB?.position.y ?? 0);
          });

        const numParents = directParents.length;
        const slotHeight = 150;
        const totalStackHeight = (numParents - 1) * slotHeight;
        const startY = clickY - totalStackHeight / 2;

        let currentChildYOffset = 0;

        return nds.map((node: Node) => {
          const isClicked = node.id === nodeId;
          const isTarget = targetNodeIds.includes(node.id);
          const ancestorDepth = ancestorsMap[node.id];

          const commonData = {
            ...node.data,
            originalParent: node.parentNode || node.data.originalParent,
            originalPos: node.data.originalPos || { ...node.position },
          };

          if (isTarget) {
            const hasDesc =
              node.data.description && node.data.description.trim() !== "";
            const targetY = clickY + currentChildYOffset;
            currentChildYOffset += hasDesc ? 160 : 70;
            return {
              ...node,
              data: commonData,
              parentNode: undefined,
              position: { x: clickX + 450, y: targetY },
              style: {
                ...node.style,
                opacity: 1,
                zIndex: 1000,
                boxShadow: "none",
                transition: "all 0.5s ease-out",
              },
            };
          }

          if (ancestorDepth) {
            const targetX = clickX - 450 * ancestorDepth;
            let targetY = node.position.y;

            if (ancestorDepth === 1) {
              const parentIndex = directParents.findIndex(
                (p) => p[0] === node.id
              );
              targetY = startY + parentIndex * slotHeight;
            } else {
              const edgeToChild = edges.find(
                (e) => e.source === node.id && ancestorsMap[e.target] === 1
              );
              if (edgeToChild) {
                const parentIndex = directParents.findIndex(
                  (p) => p[0] === edgeToChild.target
                );
                targetY = startY + parentIndex * slotHeight;
              }
            }

            return {
              ...node,
              data: commonData,
              parentNode: undefined,
              position: { x: targetX, y: targetY },
              style: {
                ...node.style,
                opacity: 1,
                zIndex: 10,
                boxShadow: "none",
                transition: "all 0.5s ease-out",
              },
            };
          }

          if (isClicked) {
            return {
              ...node,
              data: commonData,
              style: {
                ...node.style,
                opacity: 1,
                zIndex: 10,
                boxShadow: "0 0 30px var(--edge-background)",
              },
            };
          }

          const resetStyle = {
            ...node.style,
            opacity: 0.05,
            zIndex: 1,
            boxShadow: "none",
          };
          if (node.data?.originalPos) {
            return {
              ...node,
              parentNode: node.data.originalParent,
              position: node.data.originalPos,
              data: {
                ...node.data,
                originalPos: undefined,
                originalParent: undefined,
              },
              style: { ...resetStyle, transition: "all 0.5s ease-in-out" },
            };
          }
          return { ...node, data: commonData, style: resetStyle };
        });
      });

      const activeIds = [nodeId, ...Object.keys(ancestorsMap), ...targetNodeIds];
      setEdges((eds: Edge[]) =>
        eds.map((edge: Edge) => {
          const isActive =
            activeIds.includes(edge.source) && activeIds.includes(edge.target);
          return {
            ...edge,
            animated: isActive,
            focusable: false,
            interactionWidth: 0,
            style: {
              stroke: isActive ? "var(--edge-background)" : "var(--border)",
              strokeWidth: isActive ? 3 : 1,
              opacity: isActive ? 1 : 0,
              transition: "opacity 0.4s ease",
              pointerEvents: "none",
            },
          };
        })
      );
    },
    [setEdges, setNodes, edges]
  );

  const onPaneClick = useCallback(() => {
    setSelectedNode(null);
    setNodes((nds: Node[]) =>
      nds.map((node) => {
        if (node.data && node.data.originalPos) {
          return {
            ...node,
            parentNode: node.data.originalParent,
            position: node.data.originalPos,
            data: {
              ...node.data,
              originalPos: undefined,
              originalParent: undefined,
            },
            style: {
              ...node.style,
              opacity: 1,
              zIndex: 1,
              boxShadow: "none",
              transition: "all 0.5s ease-in-out",
            },
          };
        }
        return { ...node, style: { ...node.style, opacity: 1, boxShadow: "none" } };
      })
    );
    setEdges((eds: Edge[]) =>
      eds.map((edge) => ({
        ...edge,
        animated: false,
        style: {
          stroke: "var(--muted-foreground)",
          strokeWidth: 1,
          opacity: 0,
          strokeDasharray: "none",
          transition: "opacity 0.4s ease",
          pointerEvents: "none",
        },
      }))
    );
  }, [setNodes, setEdges]);

  const handleStatusChange = useCallback(
    async (nodeId: string, newStatus: string) => {
      const node = nodes.find((n) => n.id === nodeId);
      if (!node?.data?.db_id) return;

      // Update local
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, status: newStatus } } : n
        )
      );
      setSelectedNode((prev) =>
        prev?.id === nodeId
          ? { ...prev, data: { ...prev.data, status: newStatus } }
          : prev
      );

      // Save to DB
      try {
        await updateTechniqueStatus(node.data.db_id, newStatus);
      } catch (err) {
        console.error("Erreur sauvegarde statut:", err);
      }
    },
    [nodes, setNodes]
  );

  const exportSvg = useCallback(() => {
    setIsExporting(true);
    setTimeout(() => {
      const bounds = getNodesBounds(nodes);
      const el = document.querySelector(".react-flow__viewport") as HTMLElement;
      if (!el || nodes.length === 0) {
        setIsExporting(false);
        return;
      }
      const padding = 200;
      const width = bounds.width + padding * 2;
      const height = bounds.height + padding * 2;

      toSvg(el, {
        backgroundColor: getComputedStyle(document.body).getPropertyValue(
          "--background"
        ),
        fontEmbedCSS: "",
        width,
        height,
        style: {
          width: `${width}px`,
          height: `${height}px`,
          transform: `translate(${-bounds.x + padding}px, ${-bounds.y + padding}px) scale(1)`,
        },
      })
        .then((url) => {
          const a = document.createElement("a");
          a.download = `mindmap-${audit.name}-${selectedTemplate}.svg`;
          a.href = url;
          a.click();
        })
        .catch(console.error)
        .finally(() => setIsExporting(false));
    }, 50);
  }, [nodes, audit.name, selectedTemplate]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-muted-foreground text-sm">
          Chargement du mindmap...
        </p>
      </div>
    );
  }

    return (
    <div className="flex h-full w-full">
      {/* Canvas : prend tout l'espace disponible */}
      <div
        className="relative h-full flex-1"
        style={{ backgroundColor: "var(--background)" }}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={handleNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          nodeTypes={nodeTypes}
          minZoom={0.01}
          maxZoom={1.5}
          fitView
          fitViewOptions={{ padding: 0.2 }}
        >
          {/* Template selector */}
          <Panel position="top-center">
            <div className="border-border bg-card flex gap-1 rounded-lg border p-1 shadow-lg">
              {Object.keys(MAP_TEMPLATES).map((tpl) => (
                <button
                  key={tpl}
                  onClick={() => handleSwitchTemplate(tpl)}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                    selectedTemplate === tpl
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {tpl}
                </button>
              ))}
            </div>
          </Panel>

          {/* Export SVG */}
          <Panel
            position="bottom-left"
            style={{ marginLeft: "170px", marginBottom: "20px" }}
          >
            <button
              onClick={exportSvg}
              disabled={isExporting}
              className={`border-border flex items-center gap-2.5 rounded p-2.5 border shadow-xl backdrop-blur-sm transition-all ${
                isExporting
                  ? "bg-muted cursor-not-allowed opacity-50"
                  : "bg-card text-muted-foreground hover:border-primary/50"
              }`}
            >
              <div className="text-primary">
                {isExporting ? (
                  <div className="border-primary h-[18px] w-[18px] animate-spin rounded-full border-2 border-t-transparent" />
                ) : (
                  <svg
                    className="h-[18px] w-[18px]"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                    />
                  </svg>
                )}
              </div>
              <span className="whitespace-nowrap px-1 text-[11px] font-bold tracking-wide">
                {isExporting ? "GÉNÉRATION..." : "EXPORT SVG"}
              </span>
            </button>
          </Panel>

          <Background
            color="#4A4840"
            variant={BackgroundVariant.Dots}
            gap={40}
            size={2}
            style={{ backgroundColor: "#1A1816" }}
          />

          <MindmapControls />

          <MiniMap
            nodeColor="var(--primary)"
            maskColor="var(--map-overlay)"
            position="bottom-left"
            className="!m-4 !mb-20"
            style={{
              backgroundColor: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              width: 150,
              height: 100,
            }}
          />
        </ReactFlow>
      </div>

      {/* Panel : glisse depuis la droite */}
      <TechniquePanel
        node={selectedNode}
        onClose={() => setSelectedNode(null)}
        onStatusChange={handleStatusChange}
      />
    </div>
  );
}
