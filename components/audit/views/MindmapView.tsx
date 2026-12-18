"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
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
  ReactFlowInstance,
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
  updateTechniquePositions,
} from "@/lib/tauri/mindmap";
import { computeScope, ScopeExpand } from "@/lib/mindmap/scope";

import { dataAD } from "@/lib/mindmap/dataAD";
import { dataAS400 } from "@/lib/mindmap/dataAS400";
import { dataRedTeam } from "@/lib/mindmap/dataRedTeam";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { bumpRender } from "@/lib/dev/perf";

const nodeTypes = { flowsintNode: FlowsintNode };

const MAP_TEMPLATES: Record<string, { nodes: Node[]; edges: Edge[] }> = {
  AD: dataAD,
  AS400: dataAS400,
  REDTEAM: dataRedTeam,
};

const NO_EXPAND: ScopeExpand = { children: false, ancestors: false };

export function MindmapView({ audit }: { audit: Audit }) {
  bumpRender("MindmapView");
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  // Lu une seule fois au montage : le deep-link ne doit pas réagir aux navigations
  const initialNodeRef = useRef<string | null>(
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("node")
      : null
  );
  const pathname = usePathname();

  const [selectedTemplate, setSelectedTemplate] = useState("AD");
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [scopeStack, setScopeStack] = useState<string[]>([]);

  const [nodes, setNodes] = useNodesState([]);
  const [edges, setEdges] = useEdgesState([]);

  const mindmapIdRef = useRef<string | null>(null);
  const graphRef = useRef<{ nodes: Node[]; edges: Edge[] } | null>(null);
  const nodesRef = useRef<Node[]>([]);
  const scopeRef = useRef<string[]>([]);
  const expandRef = useRef<ScopeExpand>(NO_EXPAND);
  const didInitRef = useRef(false);
  const pendingSavesRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const lodRef = useRef<"high" | "mid" | "low">("high");
  const [lod, setLod] = useState<"high" | "mid" | "low">("high");
  const [miniPref, setMiniPref] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(localStorage.getItem("ui.sidepanel.collapsed") === "1");
  }, []);
  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      const n = !c;
      localStorage.setItem("ui.sidepanel.collapsed", n ? "1" : "0");
      return n;
    });
  }, []);
  const rfRef = useRef<ReactFlowInstance | null>(null);
  const panelVisible = !!selectedNode && !collapsed;

  // Panneau à GAUCHE : la zone libre est à droite, décalage de signe opposé
  useEffect(() => {
    const rf = rfRef.current;
    if (!rf || loading) return;
    const ns = rf.getNodes();
    if (!ns.length) return;
    const b = getNodesBounds(ns);
    const zoom = rf.getZoom();
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    const shift = panelVisible ? -180 / zoom : 0;
    rf.setCenter(cx + shift, cy, { zoom, duration: 450 });
  }, [panelVisible, scopeStack, loading]);

  

  useEffect(() => { nodesRef.current = nodes; }, [nodes]);

  const toAbsolute = (id: string, list: Node[]): { x: number; y: number } => {
    const n = list.find((nn) => nn.id === id);
    if (!n) return { x: 0, y: 0 };
    if (!n.parentNode) return { ...n.position };
    const p = toAbsolute(n.parentNode as string, list);
    return { x: n.position.x + p.x, y: n.position.y + p.y };
  };

  // Projette une vue : complète (stack vide) ou sujet (dernier id du stack)
  const applyScope = useCallback(
    (stack: string[], exp: ScopeExpand = NO_EXPAND) => {
      flushPositions();
      const g = graphRef.current;
      if (!g) return;
      const rootId = stack[stack.length - 1];
      scopeRef.current = stack;
      expandRef.current = exp;
      setScopeStack(stack);

      if (!rootId) {
        setNodes(g.nodes.map((n) => ({ ...n, className: "anim-move" })));
        setEdges(
          g.edges.map((e) => ({
            ...e,
            className: "is-lit",
            animated: false,
            style: { ...e.style, opacity: 1, pointerEvents: "none", transition: "opacity .3s ease" },
          }))
        );
        setSelectedNode(null);
      } else {
        const res = computeScope(g, rootId, exp);
        if (!res) return;
        setNodes(res.nodes);
        setEdges(res.edges);
        setSelectedNode(res.nodes.find((n) => n.id === rootId) ?? null);
      }
      routerRef.current.replace(
        `${pathname}?id=${audit.id}&view=mindmap${rootId ? `&node=${rootId}` : ""}`,
        { scroll: false }
      );
    },
    [pathname, audit.id, setNodes, setEdges]
  );

    // Chargement : dépendances primitives uniquement, garde de séquence anti-concurrence
  const loadSeqRef = useRef(0);
  useEffect(() => {
    const seq = ++loadSeqRef.current;
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        let mindmap = await getMindmap(audit.id, selectedTemplate);

        if (!mindmap) {
          const template = MAP_TEMPLATES[selectedTemplate];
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
            label: typeof e.label === "string" ? e.label : null,
            animated: e.animated || false,
            style: JSON.stringify(e.style || {}),
          }));
          mindmap = await initMindmap(audit.id, selectedTemplate, techniques, relations);
        }

        if (cancelled || seq !== loadSeqRef.current) return;
        mindmapIdRef.current = mindmap.id;

        const [techs, rels] = await Promise.all([
          getMindmapTechniques(mindmap.id),
          getMindmapRelations(mindmap.id),
        ]);
        if (cancelled || seq !== loadSeqRef.current) return;

        const templateIdToDbId = new Map(techs.map((t) => [t.template_id, t.id]));
        const absPosById = new Map(
          techs.map((t) => [t.id, { x: t.position_x ?? 0, y: t.position_y ?? 0 }])
        );

        const loadedNodes: Node[] = techs.map((t) => {
          const original = JSON.parse(t.data) as Node;
          const parentDbId = original.parentNode
            ? templateIdToDbId.get(original.parentNode as string)
            : undefined;
          let position = { x: t.position_x ?? 0, y: t.position_y ?? 0 };
          if (parentDbId) {
            const p = absPosById.get(parentDbId)!;
            position = { x: position.x - p.x, y: position.y - p.y };
          }
          return {
            ...original,
            id: t.id,
            position,
            parentNode: parentDbId,
            className: "anim-move",
            data: { ...(original.data ?? {}), status: t.status, db_id: t.id },
          } as Node;
        });

        const loadedEdges: Edge[] = rels
          .map((r) => ({
            id: r.id,
            source: r.source_technique_id,
            target: r.target_technique_id,
            label: r.label || undefined,
            animated: false,
            className: "is-lit",
            style: {
              ...(r.style ? JSON.parse(r.style) : {}),
              opacity: 1,
              pointerEvents: "none",
              transition: "opacity .3s ease",
            },
            focusable: false,
            interactionWidth: 0,
          }))
          .filter((e) => e.source && e.target);

        graphRef.current = { nodes: loadedNodes, edges: loadedEdges };
        scopeRef.current = [];
        setScopeStack([]);
        setNodes(loadedNodes);
        setEdges(loadedEdges);
      } catch (err) {
        console.error("Erreur chargement mindmap:", err);
      } finally {
        if (!cancelled && seq === loadSeqRef.current) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [audit.id, selectedTemplate, setNodes, setEdges]);

    useEffect(() => {
    if (loading || !graphRef.current || didInitRef.current) return;
    
    didInitRef.current = true;
    const wanted = initialNodeRef.current;
    if (wanted && graphRef.current.nodes.some((n) => n.id === wanted)) applyScope([wanted]);
  }, [loading, applyScope]);


  const handleSwitchTemplate = (id: string) => {
    flushPositions();
    setSelectedTemplate(id);
    setSelectedNode(null);
  };

  const handleMove = useCallback((_: unknown, viewport: { zoom: number }) => {
    const band = viewport.zoom < 0.35 ? "low" : viewport.zoom < 0.7 ? "mid" : "high";
    canvasRef.current?.setAttribute("data-lod", band);
    if (band !== lodRef.current) {
      lodRef.current = band;
      setLod(band);
    }
  }, []);

  // 1. flushPositions EN PREMIER
const flushPositions = useCallback(() => {
  if (flushTimerRef.current) {
    clearTimeout(flushTimerRef.current);
    flushTimerRef.current = null;
  }
  const pending = pendingSavesRef.current;
  if (pending.size === 0) return;
  const batch = [...pending.entries()].map(([technique_id, p]) => ({
    technique_id,
    position_x: p.x,
    position_y: p.y,
  }));
  pending.clear();
  updateTechniquePositions(batch).catch(console.error);
}, []);

// 2. handleNodesChange APRÈS
const handleNodesChange: OnNodesChange = useCallback(
  (changes) => {
    setNodes((nds) => applyNodeChanges(changes, nds));
    if (scopeRef.current.length) return;
    changes.forEach((change) => {
      if (change.type === "position" && change.position && !change.dragging) {
        const list = nodesRef.current.map((n) =>
          n.id === change.id ? { ...n, position: change.position! } : n
        );
        const node = list.find((n) => n.id === change.id);
        if (!node?.data?.db_id) return;
        const abs = toAbsolute(change.id, list);
        const g = graphRef.current;
        if (g) g.nodes = g.nodes.map((n) => (n.id === node.id ? { ...n, position: abs } : n));
        pendingSavesRef.current.set(node.data.db_id, abs);
        if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
        flushTimerRef.current = setTimeout(flushPositions, 400);  // maintenant accessible
      }
    });
  },
  [setNodes, flushPositions]  // dépendance OK maintenant
);

    // SELECT : mise en avant des liens, zéro navigation (pattern svg.dim / .hl de Floorplan)
  const applyHighlight = useCallback(
    (nodeId: string | null) => {
      if (!nodeId) {
        setNodes((nds) => nds.map((n) => ({ ...n, className: "anim-move", data: n.data })));
        setEdges((eds) => eds.map((e) => ({ ...e, className: "is-lit", animated: false })));
        return;
      }
      const neigh = new Set<string>([nodeId]);
      edges.forEach((e) => {
        if (e.source === nodeId) neigh.add(e.target);
        if (e.target === nodeId) neigh.add(e.source);
      });
      setNodes((nds) =>
        nds.map((n) => ({
          ...n,
          className: `anim-move ${n.id === nodeId ? "is-focus" : neigh.has(n.id) ? "is-hl" : "is-dim"}`,
          data: n.data,
        }))
      );
      setEdges((eds) =>
        eds.map((e) => {
          const on = e.source === nodeId || e.target === nodeId;
          return { ...e, className: on ? "is-active" : "is-dim", animated: on };
        })
      );
    },
    [edges, setNodes, setEdges]
  );

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.data?.connector) {
        const kind = node.data.kind as keyof ScopeExpand;
        applyScope(scopeRef.current, { ...expandRef.current, [kind]: true });
        return;
      }
      if (selectedNode?.id === node.id) {
        setSelectedNode(null);
        applyHighlight(null);
        return;
      }
      setSelectedNode(node);
      applyHighlight(node.id);
    },
    [applyScope, applyHighlight, selectedNode]
  );

  // OPEN : double-clic = vue sujet (pattern open/Enter de Floorplan)
  const onNodeDoubleClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.data?.connector) return;
      applyScope(scopeRef.current.length ? [...scopeRef.current, node.id] : [node.id]);
    },
    [applyScope]
  );

    const onPaneClick = useCallback(() => {
    setSelectedNode(null);
    applyHighlight(null);
  }, [applyHighlight]);

  const up = useCallback(() => {
    applyScope(scopeRef.current.slice(0, -1));
  }, [applyScope]);

  // Esc : ferme le panel puis remonte ; Backspace : remonte
    useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
            if ((e.ctrlKey || e.metaKey) && (e.key === "b" || e.key === "B")) {
        e.preventDefault();
        toggleCollapsed();
        return;
      }
      if (e.key === "[") {
        toggleCollapsed();
        return;
      }
      if (e.key === "Escape") {
        if (selectedNode) {
          setSelectedNode(null);
          applyHighlight(null);
        } else up();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        up();
      } else if (e.key === "Enter" && selectedNode) {
        applyScope(
          scopeRef.current.length ? [...scopeRef.current, selectedNode.id] : [selectedNode.id]
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedNode, up, applyScope, applyHighlight]);

  const handleStatusChange = useCallback(
    async (nodeId: string, newStatus: string) => {
      const g = graphRef.current;
      const node = g?.nodes.find((n) => n.id === nodeId);
      if (!node?.data?.db_id) return;
      if (g)
        g.nodes = g.nodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, status: newStatus } } : n
        );
      setNodes((nds) =>
        nds.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, status: newStatus } } : n))
      );
      setSelectedNode((prev) =>
        prev?.id === nodeId ? { ...prev, data: { ...prev.data, status: newStatus } } : prev
      );
      try {
        await updateTechniqueStatus(node.data.db_id, newStatus);
      } catch (err) {
        console.error("Erreur sauvegarde statut:", err);
      }
    },
    [setNodes]
  );

  const exportSvg = useCallback(() => {
    setIsExporting(true);
    setTimeout(() => {
      const bounds = getNodesBounds(nodes);
      const el = document.querySelector(".react-flow__viewport") as HTMLElement;
      if (!el || nodes.length === 0) { setIsExporting(false); return; }
      const padding = 200;
      const width = bounds.width + padding * 2;
      const height = bounds.height + padding * 2;
      toSvg(el, {
        backgroundColor: getComputedStyle(document.body).getPropertyValue("--background"),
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

  // Relations du panel = entrées de navigation (pattern refChip de Floorplan)
  const g = graphRef.current;
  const relations =
    selectedNode && g
      ? {
          prerequisites: g.edges
            .filter((e) => e.target === selectedNode.id)
            .map((e) => ({
              id: e.source,
              title: g.nodes.find((n) => n.id === e.source)?.data?.title ?? e.source,
            })),
          next: g.edges
            .filter((e) => e.source === selectedNode.id)
            .map((e) => ({
              id: e.target,
              title: g.nodes.find((n) => n.id === e.target)?.data?.title ?? e.target,
            })),
        }
      : undefined;

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-muted-foreground text-sm">Chargement du mindmap...</p>
      </div>
    );
  }

  const inScope = scopeStack.length > 0;

    return (
    <div className="relative h-full w-full overflow-hidden">
            <div
        ref={canvasRef}
        data-lod="high"
        className="absolute inset-0"
        style={{ backgroundColor: "var(--background)" }}
      >
        <ReactFlow
          key={scopeStack.join("|") || "full"}
          nodes={nodes}
          edges={edges}
          onNodesChange={handleNodesChange}
          onNodeClick={onNodeClick}
          onNodeDoubleClick={onNodeDoubleClick}
          onPaneClick={onPaneClick}
          onMove={handleMove}
          onlyRenderVisibleElements={!isExporting}
          onInit={(instance) => { rfRef.current = instance; }}
          nodeTypes={nodeTypes}
          nodesDraggable={!inScope}
          nodesConnectable={false}
          minZoom={0.01}
          maxZoom={1.5}
          fitView
          fitViewOptions={{ padding: 0.2 }}
        >
          <Panel position="top-left">
            <div className="border-border bg-card flex items-center gap-1 rounded-lg border p-1 shadow-lg">
              <button
                onClick={() => applyScope([])}
                className={`rounded-md px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                  !inScope ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                }`}
              >
                Carte complète
              </button>
              {scopeStack.map((id, i) => (
                <span key={id} className="flex items-center gap-1">
                  <span className="text-muted-foreground text-xs">/</span>
                  <button
                    onClick={() => applyScope(scopeStack.slice(0, i + 1))}
                    className={`max-w-[160px] truncate rounded-md px-2 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                      i === scopeStack.length - 1 ? "text-primary" : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {g?.nodes.find((n) => n.id === id)?.data?.title ?? id}
                  </button>
                </span>
              ))}
            </div>
          </Panel>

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

          <Panel position="bottom-left" style={{ marginLeft: "170px", marginBottom: "20px" }}>
            <button
              onClick={exportSvg}
              disabled={isExporting}
              className={`border-border flex items-center gap-2.5 rounded p-2.5 border shadow-xl transition-all ${
                isExporting
                  ? "bg-muted cursor-not-allowed opacity-50"
                  : "bg-card text-muted-foreground hover:border-primary/50"
              }`}
            >
              <div className="text-primary">
                {isExporting ? (
                  <div className="border-primary h-[18px] w-[18px] animate-spin rounded-full border-2 border-t-transparent" />
                ) : (
                  <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                )}
              </div>
              <span className="whitespace-nowrap px-1 text-[11px] font-bold tracking-wide">
                {isExporting ? "GÉNÉRATION..." : "EXPORT SVG"}
              </span>
            </button>
          </Panel>

          <Background color="#4A4840" variant={BackgroundVariant.Dots} gap={40} size={2} style={{ backgroundColor: "#1A1816" }} />
          <MindmapControls
            miniVisible={miniPref && lod !== "low"}
            onToggleMini={() => setMiniPref((v) => !v)}
          />
          {lod !== "low" && miniPref && (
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
          )}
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

            {/* Languette de bascule, toujours accessible même panneau replié */}
      <button
        onClick={toggleCollapsed}
        title={collapsed ? "Déplier le panneau (Ctrl+B)" : "Replier le panneau (Ctrl+B)"}
        aria-label={collapsed ? "Déplier le panneau" : "Replier le panneau"}
        className={`absolute left-0 top-1/2 z-50 flex h-12 w-7 -translate-y-1/2 items-center justify-center rounded-r-full border border-border bg-card text-muted-foreground shadow-lg transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] hover:text-primary ${
          collapsed ? "translate-x-0" : "translate-x-[360px]"
        }`}
      >
        {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
      </button>

      <TechniquePanel
        node={selectedNode}
        collapsed={collapsed}
        parentTitle={
          selectedNode?.parentNode
            ? g?.nodes.find((n) => n.id === selectedNode.parentNode)?.data?.title
            : undefined
        }
        isSubjectRoot={scopeStack[scopeStack.length - 1] === selectedNode?.id}
        onClose={() => {
          setSelectedNode(null);
          applyHighlight(null);
        }}
        onStatusChange={handleStatusChange}
        onOpenSubject={() =>
          selectedNode &&
          applyScope(scopeRef.current.length ? [...scopeRef.current, selectedNode.id] : [selectedNode.id])
        }
        relations={relations}
        onNavigate={(id) => applyScope(scopeRef.current.length ? [...scopeRef.current, id] : [id])}
      />
    </div>
  );
}