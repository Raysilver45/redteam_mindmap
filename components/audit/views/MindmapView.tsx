"use client";

import { useState, useCallback, useMemo } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  useNodesState,
  useEdgesState,
  Node,
  Edge,
} from "reactflow";
import "reactflow/dist/style.css";

import { toSvg } from "html-to-image";
import { getNodesBounds } from "reactflow";

import FlowsintNode from "@/components/mindmap/FlowsintNode";
import MindmapControls from "@/components/mindmap/MindmapControls";
import TechniquePanel from "@/components/mindmap/TechniquePanel";

import { Audit } from "@/lib/tauri/audits";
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

  // État initial : clonage profond pour éviter les mutations du template
  const initial = MAP_TEMPLATES[selectedTemplate];
  const [nodes, setNodes, onNodesChange] = useNodesState(
    useMemo(() => JSON.parse(JSON.stringify(initial.nodes)), [selectedTemplate])
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(
    useMemo(
      () =>
        JSON.parse(JSON.stringify(initial.edges)).map((e: Edge) => ({
          ...e,
          focusable: false,
          interactionWidth: 0,
          style: { ...(e.style ?? {}), opacity: 0 },
        })),
      [selectedTemplate]
    )
  );

  const handleSwitchTemplate = (id: string) => {
    setSelectedTemplate(id);
    setSelectedNode(null);
  };

  const onNodeClick = useCallback(
    (_: React.MouseEvent, clickedNode: Node) => {
      setSelectedNode(clickedNode);
      // Pour l'instant, on ne fait pas le focus animation
      // (on le réintroduit à l'étape suivante une fois la DB en place)
    },
    []
  );

  const onPaneClick = useCallback(() => {
    setSelectedNode(null);
  }, []);

  const updateNodeStatus = useCallback(
    (nodeId: string, newStatus: string) => {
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
    },
    [setNodes]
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

  return (
    <div
      className="relative h-full w-full"
      style={{ backgroundColor: "var(--background)" }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        key={selectedTemplate}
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

        <TechniquePanel
          node={selectedNode}
          onClose={() => setSelectedNode(null)}
          onStatusChange={updateNodeStatus}
        />
      </ReactFlow>
    </div>
  );
}
