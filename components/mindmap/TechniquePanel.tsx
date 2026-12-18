"use client";
import { useState, useEffect, useRef } from "react";
import { ChevronDown, RotateCcw, ShieldAlert } from "lucide-react";
import { SidePanelCodeBlock } from "@/components/mindmap/SidePanelCodeBlock";
import { SEVERITY_LEVELS } from "@/lib/constants";

interface Command { tool: string; label?: string; code: string; note?: string; lang?: string }
type TabId = "overview" | "exploitation" | "remediation";
const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "exploitation", label: "Exploitation" },
  { id: "remediation", label: "Remédiation" },
];

export default function TechniquePanel({
  node,
  collapsed,
  parentTitle,
  isSubjectRoot,
  onClose,
  onStatusChange,
  relations,
  onNavigate,
  onOpenSubject,
}: {
  node: any;
  collapsed?: boolean;
  parentTitle?: string;
  isSubjectRoot?: boolean;
  onClose: () => void;
  onStatusChange: (nodeId: string, newStatus: string) => void;
  relations?: { prerequisites: { id: string; title: string }[]; next: { id: string; title: string }[] };
  onNavigate?: (id: string) => void;
  onOpenSubject?: () => void;
}) {
  const [selectedTool, setSelectedTool] = useState<string | null>(null);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [tab, setTab] = useState<TabId>("overview");
  const toolsRef = useRef<HTMLDivElement | null>(null);
  const isOpen = !!node;

  useEffect(() => {
    setSelectedTool(node?.data?.tools?.[0]?.name ?? null);
    setIsToolsOpen(false);
  }, [node?.id]);

  useEffect(() => {
    if (!isToolsOpen) return;
    const onDown = (e: PointerEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) setIsToolsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setIsToolsOpen(false); };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [isToolsOpen]);

  const parseReferences = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(\[\d+\])/g);
    const references = node?.data?.references || [];
    return (
      <>
        {parts.map((part, i) => {
          const match = part.match(/\[(\d+)\]/);
          if (match) {
            const numStr = match[1];
            const refData = references.find((r: any) => r.id === parseInt(numStr) || r.id === numStr);
            if (refData?.url && /^https?:\/\//.test(refData.url)) {
              return (
                <a key={i} href={refData.url} target="_blank" rel="noopener noreferrer"
                  title={refData.title || "Voir la source"}
                  className="inline-flex items-center justify-center cursor-pointer pointer-events-auto text-primary font-bold mx-0.5 relative -top-1 text-[10px] min-w-[12px] min-h-[12px] z-[100] transition-colors"
                  onClick={(e) => e.stopPropagation()}>
                  [{numStr}]
                </a>
              );
            }
            return <sup key={i} className="text-primary/40">{numStr}</sup>;
          }
          return part;
        })}
      </>
    );
  };

  const renderTextWithBullets = (text: string, colorClass: string = "text-primary") => {
    if (!text) return null;
    return (
      <div className="space-y-2">
        {text.split("\n").map((line, idx) => {
          const trimmedLine = line.trim();
          if (trimmedLine.startsWith("-")) {
            return (
              <div key={idx} className="flex gap-3 pl-2 leading-relaxed">
                <span className={`${colorClass} font-bold shrink-0`}>•</span>
                <span className="flex-1">{parseReferences(trimmedLine.substring(1).trim())}</span>
              </div>
            );
          }
          return <p key={idx} className="leading-relaxed">{parseReferences(line)}</p>;
        })}
      </div>
    );
  };

  const allCommands: Command[] = node?.data?.commands || [];
  const availableTools: string[] = node?.data?.tools?.map((t: any) => t.name) || [];
  const blocks: any[] = node?.data?.contentBlocks || [];
  const overviewBlocks = blocks.filter((b) => b.type === "text");
  const exploitationBlocks = blocks.filter((b) => b.type === "tool-section" || b.type === "proof");
  const remediationBlocks = blocks.filter((b) => b.type === "remediation");

  const SectionTitle = ({ children }: { children: React.ReactNode }) => (
    <div className="flex items-center gap-4 mt-5 mb-4">
      <h4 className="text-[13px] font-black text-foreground uppercase tracking-[0.3em] whitespace-nowrap">{children}</h4>
      <div className="h-[1px] flex-1 bg-primary/30" />
    </div>
  );
  const Empty = ({ text }: { text: string }) => (
    <p className="text-foreground/40 italic text-xs">{text}</p>
  );

  const renderBlock = (block: any, bIdx: number) => {
    if (block.type === "text") {
      return (
        <div key={bIdx} className="text-sm text-foreground font-light text-justify">
          {renderTextWithBullets(block.content, "text-primary")}
        </div>
      );
    }
    if (block.type === "tool-section") {
      return (
        <div key={bIdx} className="pt-2">
          <SectionTitle>Exploitation</SectionTitle>
          {block.description && (
            <div className="text-sm text-foreground font-light mb-5 text-justify">
              {renderTextWithBullets(block.description, "text-primary")}
            </div>
          )}
          <div className="space-y-6 mb-8">
            {block.steps.map((step: any, sIdx: number) => {
              const cmd = allCommands.find((c) => c.tool === block.tool && c.label === step.label);
              return (
                <div key={sIdx} className="space-y-4">
                  {cmd && <SidePanelCodeBlock cmd={cmd} />}
                  {step.textAfter && (
                    <div className="text-sm text-foreground font-light text-justify">
                      {renderTextWithBullets(step.textAfter, "text-primary")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    if (block.type === "proof") {
      return (
        <div key={bIdx} className="pt-2">
          <SectionTitle>Evidence</SectionTitle>
          <div className="text-sm text-foreground font-light mb-5 text-justify">
            {renderTextWithBullets(block.content, "text-primary")}
          </div>
          {block.image && (
            <div className="mb-4">
              <img src={block.image} className="rounded-[0.5rem] border border-border/20 w-full object-cover shadow-sm hover:border-primary/40 transition-colors" alt="Proof" />
            </div>
          )}
        </div>
      );
    }
    if (block.type === "remediation") {
      return (
        <div key={bIdx} className="pt-2">
          <SectionTitle>Remediation</SectionTitle>
          <div className="text-sm text-foreground font-light mb-5 text-justify">
            {renderTextWithBullets(block.content, "text-primary")}
          </div>
          {block.steps && (
            <div className="space-y-6 mb-8">
              {block.steps.map((step: any, sIdx: number) => {
                const cmd = allCommands.find(
                  (c) => (c.tool === selectedTool || !c.tool) && c.label === step.label
                ) || allCommands.find((c) => c.label === step.label);
                return (
                  <div key={sIdx} className="space-y-4">
                    {cmd && <SidePanelCodeBlock cmd={cmd} />}
                    {step.textAfter && (
                      <div className="text-sm text-foreground font-light text-justify">
                        {renderTextWithBullets(step.textAfter, "text-blue-500")}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = TABS.findIndex((t) => t.id === tab);
    const n = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    setTab(TABS[n].id);
  };

  const severityKey = node?.data?.severity?.toLowerCase() || "informational";
  const sevConfig = SEVERITY_LEVELS[severityKey] || SEVERITY_LEVELS.informational;
  const sevLevels = Object.keys(SEVERITY_LEVELS);
  const sevIdx = sevLevels.indexOf(severityKey);

  return (
    <div
      aria-hidden={!isOpen || collapsed}
      className={`absolute left-0 top-0 z-40 h-full w-[360px] border-r border-border/30 bg-card transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] will-change-transform ${
        isOpen && !collapsed ? "translate-x-0" : "-translate-x-full"
      }`}
      style={{ boxShadow: "24px 0 64px -24px rgba(0,0,0,.9)" }}
    >
      <div className="flex h-full w-[360px] flex-col">
        {/* Header sticky */}
        <div className="border-b border-border/10 bg-black/10 p-5">
          <div className="flex items-center gap-3">
            <div className="border-primary/20 bg-primary/10 shrink-0 rounded-lg border p-2">
              <ShieldAlert className="text-primary" size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate pr-2 text-base font-bold uppercase tracking-tight text-foreground">
                {node?.data?.title || node?.data?.label || "Unknown"}
              </h3>
              <p className="font-mono text-[10px] uppercase italic tracking-widest text-primary">
                {parentTitle || "Analyse"}
              </p>
            </div>
            {onOpenSubject && !isSubjectRoot && (
              <button
                onClick={onOpenSubject}
                title="Ouvrir la vue sujet autour de ce nœud (Entrée)"
                className="shrink-0 rounded-md border border-border/20 bg-background/40 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
              >
                Vue sujet
              </button>
            )}
          </div>

          {/* Onglets segmentés */}
          <div
            role="tablist"
            aria-label="Sections de la technique"
            onKeyDown={onTabKey}
            className="mt-4 grid grid-cols-3 gap-1 rounded-[10px] bg-background/40 border border-border/10 p-1"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-2 py-1.5 text-[12px] transition-colors ${
                  tab === t.id
                    ? "bg-card text-foreground font-semibold shadow-sm"
                    : "text-muted-foreground font-medium hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Contenu scrollable */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5">
          {tab === "overview" && (
            <div role="tabpanel" id="panel-overview" aria-labelledby="tab-overview" className="space-y-5">
              <section className="flex gap-4 items-start">
                <div className="flex-1 flex flex-col">
                  <h4 className="text-[10px] font-black text-foreground/60 uppercase tracking-[0.3em] flex items-baseline gap-1 mb-2">
                    Severity
                    <span className="text-[10px] font-light lowercase tracking-normal text-foreground/40 italic">(to be weighted)</span>
                  </h4>
                  <div className={`flex items-center gap-3 px-3 py-2 rounded-[0.5rem] border border-border/20 ${sevConfig.bg} w-full transition-all duration-300`}>
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${sevConfig.dot} animate-pulse shadow-[0_0_8px_rgba(0,0,0,0.3)]`} />
                    <span className={`text-[10px] font-black uppercase tracking-[0.2em] italic ${sevConfig.text}`}>{sevConfig.label}</span>
                    <div className="ml-auto flex gap-1">
                      {sevLevels.slice(1).map((lvl, idx) => (
                        <div key={lvl} className={`w-3 h-1 rounded-full transition-all duration-500 ${(idx + 1) <= sevIdx ? sevConfig.bar : "bg-white/10"}`} />
                      ))}
                    </div>
                  </div>
                </div>
                <div className="w-32 shrink-0">
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="text-[10px] font-black text-foreground/60 uppercase tracking-[0.3em]">Status</h4>
                    <button onClick={() => onStatusChange(node.id, "not-tested")} className="text-foreground/40 hover:text-primary transition-colors cursor-pointer" title="Réinitialiser le statut">
                      <RotateCcw size={12} />
                    </button>
                  </div>
                  <div className="relative flex flex-col bg-background/40 p-1 rounded-lg border border-border/10 gap-1 overflow-hidden">
                    {["not-tested", "unexploitable", "exploited"].includes(node?.data?.status) && (
                      <div className={`absolute left-1 right-1 h-8 rounded transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${node?.data?.status === "not-tested" ? "translate-y-0 bg-amber-500/20 border border-amber-500/30" : node?.data?.status === "unexploitable" ? "translate-y-[36px] bg-red-500/20 border border-red-500/30" : "translate-y-[72px] bg-emerald-500/20 border border-emerald-500/30"}`} />
                    )}
                    {[{ id: "not-tested", label: "Not Tested", hover: "hover:text-amber-500" }, { id: "unexploitable", label: "Unexploitable", hover: "hover:text-red-500" }, { id: "exploited", label: "Exploited", hover: "hover:text-emerald-500" }].map((s) => (
                      <button key={s.id} onClick={() => onStatusChange(node.id, s.id)} className={`relative z-10 h-8 flex items-center justify-center text-[9px] font-bold uppercase rounded transition-colors duration-300 cursor-pointer ${node?.data?.status === s.id ? "text-foreground" : `text-foreground/30 ${s.hover}`}`}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {relations && (relations.prerequisites.length > 0 || relations.next.length > 0) && (
                <section className="space-y-4">
                  {relations.prerequisites.length > 0 && (
                    <div>
                      <h4 className="text-[10px] font-black text-foreground/60 uppercase tracking-[0.3em] mb-2">Prérequis</h4>
                      <div className="flex flex-wrap gap-1.5">
                        {relations.prerequisites.map((r) => (
                          <button key={r.id} onClick={() => onNavigate?.(r.id)} className="border-border/20 bg-background/40 hover:border-primary/40 hover:text-primary rounded-[0.4rem] border px-2 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors">
                            {r.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {relations.next.length > 0 && (
                    <div>
                      <h4 className="text-[10px] font-black text-foreground/60 uppercase tracking-[0.3em] mb-2">Ouvre la voie vers</h4>
                      <div className="flex flex-wrap gap-1.5">
                        {relations.next.map((r) => (
                          <button key={r.id} onClick={() => onNavigate?.(r.id)} className="border-border/20 bg-background/40 hover:border-primary/40 hover:text-primary rounded-[0.4rem] border px-2 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors">
                            {r.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              <section>
                <SectionTitle>Theory</SectionTitle>
                {overviewBlocks.length > 0 ? (
                  <div className="flex flex-col space-y-5">{overviewBlocks.map(renderBlock)}</div>
                ) : node?.data?.description ? (
                  <div className="text-sm text-foreground font-light text-justify">{renderTextWithBullets(node.data.description)}</div>
                ) : (
                  <Empty text="Aucune documentation disponible." />
                )}
              </section>
            </div>
          )}

          {tab === "exploitation" && (
            <div role="tabpanel" id="panel-exploitation" aria-labelledby="tab-exploitation" className="space-y-5">
              <section>
                <h4 className="text-[10px] font-black text-foreground/60 uppercase tracking-[0.3em] mb-3">Exploitation tools</h4>
                <div className="relative w-full" ref={toolsRef}>
                  <button
                    onClick={() => setIsToolsOpen(!isToolsOpen)}
                    className="w-full h-10 flex items-center gap-3 bg-background/40 border border-border/20 rounded-[0.5rem] text-[11px] text-foreground hover:border-primary/40 transition-all group px-3 cursor-pointer"
                  >
                    <div className="flex items-center justify-center shrink-0 w-4 h-4">
                      {selectedTool && (
                        <img key={selectedTool} src={node?.data?.tools?.find((t: any) => t.name === selectedTool)?.logo} className="w-full h-full object-contain group-hover:scale-110 transition-transform" alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                      )}
                    </div>
                    <span className="font-bold uppercase tracking-widest italic truncate">{selectedTool || "No tool selected"}</span>
                    <ChevronDown size={12} className={`text-primary ml-auto transition-transform duration-300 ${isToolsOpen ? "rotate-180" : ""}`} />
                  </button>
                  {isToolsOpen && (
                    <div className="absolute top-full left-0 w-full mt-1 bg-popover border border-border/20 rounded-[0.5rem] shadow-2xl z-50 overflow-hidden">
                      {availableTools.map((t: string) => (
                        <button key={t} className="w-full flex items-center gap-3 px-3 py-2.5 text-[11px] text-foreground/70 hover:bg-primary/10 hover:text-foreground transition-colors border-b border-border/10 last:border-none text-left cursor-pointer" onClick={() => { setSelectedTool(t); setIsToolsOpen(false); }}>
                          <div className="w-4 h-4 flex items-center justify-center shrink-0">
                            <img src={node?.data?.tools?.find((tool: any) => tool.name === t)?.logo} className="w-full h-full object-contain" alt="" onError={(e) => (e.currentTarget.style.display = "none")} />
                          </div>
                          <span className="font-bold uppercase tracking-widest italic truncate">{t}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
              <section>
                {exploitationBlocks.length > 0 ? (
                  <div className="flex flex-col space-y-5">{exploitationBlocks.map(renderBlock)}</div>
                ) : (
                  <Empty text="Aucun bloc d'exploitation pour cette technique." />
                )}
              </section>
            </div>
          )}

          {tab === "remediation" && (
            <div role="tabpanel" id="panel-remediation" aria-labelledby="tab-remediation" className="space-y-5">
              <section>
                {remediationBlocks.length > 0 ? (
                  <div className="flex flex-col space-y-5">{remediationBlocks.map(renderBlock)}</div>
                ) : (
                  <Empty text="Aucune remédiation documentée pour cette technique." />
                )}
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-5 mt-auto border-t border-border/10 bg-black/20">
          <button onClick={onClose} className="w-full py-3 bg-foreground/5 hover:bg-primary/20 text-foreground/60 hover:text-foreground border border-border/10 hover:border-primary/50 rounded-lg text-[11px] font-bold transition-all uppercase tracking-widest cursor-pointer">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}