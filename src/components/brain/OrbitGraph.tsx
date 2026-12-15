"use client";

import cytoscape, { type Core, type ElementDefinition, type StylesheetJson } from "cytoscape";
import { Maximize2, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { OrbitGraph as Graph } from "@/lib/orbit-layout";

const FONT =
  '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Segoe UI", sans-serif';

const COLORS = {
  theme: "#8975AA",
  principle: "#B19A68",
  lesson: "#558D78",
  record: "#6584A8",
  edge: "#8c8c8c",
  conflict: "#CF7777",
  done: "#A2D4AD",
  bg: "#1D1D1D",
};

const STYLE: StylesheetJson = [
  {
    selector: "node",
    style: {
      width: "data(size)",
      height: "data(size)",
      "background-color": "data(color)",
      "border-width": 0,
      label: "",
      color: "#E8E8E8",
      "font-family": FONT,
      "font-size": 13,
      "text-wrap": "ellipsis",
      "text-max-width": "150px",
      "text-valign": "bottom",
      "text-margin-y": 6,
      "text-outline-color": COLORS.bg,
      "text-outline-width": 3,
      "text-outline-opacity": 0.9,
      "overlay-opacity": 0,
      "transition-property": "opacity, outline-width",
      "transition-duration": 150,
    },
  },
  {
    selector: "node[type = 'theme']",
    style: {
      label: "data(label)",
      "text-valign": "center",
      "text-margin-y": 0,
      "font-size": 17,
      "font-weight": 600,
      "text-max-width": "90px",
      "text-wrap": "wrap",
      "text-outline-width": 0,
    },
  },
  { selector: "node[type = 'principle']", style: { label: "data(label)", "font-size": 14, "text-max-width": "220px" } },
  { selector: "node[?candidate]", style: { "background-opacity": 0.72 } },
  {
    selector: "node.practiced",
    style: { "outline-width": 2.5, "outline-color": COLORS.done, "outline-offset": 4, "outline-style": "solid" },
  },
  {
    selector: "node.planned",
    style: {
      "outline-width": 1.5,
      "outline-color": "data(color)",
      "outline-offset": 6,
      "outline-style": "dashed",
    },
  },
  { selector: "node.show-label, node:selected", style: { label: "data(label)" } },
  { selector: "node:selected", style: { "border-width": 2, "border-color": "#E8E8E8" } },
  { selector: "node[type = 'theme']:selected", style: { "border-width": 0 } },
  {
    selector: "edge",
    style: {
      width: 1.2,
      "line-color": COLORS.edge,
      "curve-style": "straight",
      opacity: 0.75,
      "overlay-opacity": 0,
      "transition-property": "opacity",
      "transition-duration": 150,
    },
  },
  { selector: "edge[type = 'related']", style: { "line-style": "dotted", opacity: 0.55 } },
  {
    selector: "edge[type = 'contradicts']",
    style: {
      "line-color": COLORS.conflict,
      "line-style": "dashed",
      "line-dash-pattern": [6, 4],
      width: 1.6,
      opacity: 0.95,
      "curve-style": "unbundled-bezier",
      "control-point-distances": [90],
      "control-point-weights": [0.5],
    },
  },
  { selector: ".faded", style: { opacity: 0.18 } },
  { selector: "edge.hl", style: { opacity: 1, width: 1.8, "line-color": "#cfcfcf" } },
  { selector: "edge.hl[type = 'contradicts']", style: { "line-color": COLORS.conflict } },
];

/** Fit the whole outer orbit (not just the nodes) into the viewport, centred on the theme. */
function orbitViewport(cy: Core, outerRadius: number) {
  const R = outerRadius + 36;
  const w = cy.width();
  const h = cy.height();
  const zoom = Math.max(cy.minZoom(), Math.min(1.4, Math.min(w, h - 28) / (2 * R)));
  return { zoom, pan: { x: w / 2, y: (h - 20) / 2 } };
}

function toElements(g: Graph): ElementDefinition[] {
  return [
    ...g.nodes.map((n) => ({
      group: "nodes" as const,
      data: {
        id: n.id,
        type: n.type,
        label: n.type === "theme" || n.type === "principle" ? n.label : n.label.length > 18 ? n.label.slice(0, 17) + "…" : n.label,
        size: n.size,
        color: COLORS[n.type],
        candidate: n.candidate,
      },
      position: { x: n.x, y: n.y },
      classes: n.practice === "practiced" ? "practiced" : n.practice === "planned" ? "planned" : "",
    })),
    ...g.edges.map((e) => ({
      group: "edges" as const,
      data: { id: e.id, source: e.source, target: e.target, type: e.type },
    })),
  ];
}

export function OrbitGraph({
  graph,
  layoutKey,
  selectedId,
  onSelect,
}: {
  graph: Graph;
  /** changes when the theme changes → re-fit with a short animation */
  layoutKey: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const lastKey = useRef<string>("");
  const onSelectRef = useRef(onSelect);
  const radiusRef = useRef(graph.radii[2]);
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);



  // init
  useEffect(() => {
    if (!containerRef.current) return;
    const cy = cytoscape({
      container: containerRef.current,
      style: STYLE,
      elements: [],
      minZoom: 0.25,
      maxZoom: 3,
      wheelSensitivity: 0.25,
      boxSelectionEnabled: false,
      autoungrabify: true,
      selectionType: "single",
    });
    cyRef.current = cy;
    const sync = () => setView({ x: cy.pan().x, y: cy.pan().y, zoom: cy.zoom() });
    cy.on("viewport", sync);
    cy.on("tap", "node", (e) => onSelectRef.current(e.target.id()));
    cy.on("tap", (e) => {
      if (e.target === cy) onSelectRef.current(null);
    });
    cy.on("mouseover", "node", (e) => {
      e.target.addClass("show-label");
      containerRef.current!.style.cursor = "pointer";
    });
    cy.on("mouseout", "node", (e) => {
      if (!e.target.selected()) e.target.removeClass("show-label");
      containerRef.current!.style.cursor = "";
    });
    const ro = new ResizeObserver(() => {
      cy.resize();
      sync();
    });
    ro.observe(containerRef.current);
    return () => {
      ro.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, []);

  // sync elements
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    radiusRef.current = graph.radii[2];
    const els = toElements(graph);
    const themeChanged = lastKey.current !== layoutKey;
    lastKey.current = layoutKey;
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    cy.batch(() => {
      const ids = new Set(els.map((e) => e.data.id));
      cy.elements().forEach((el) => {
        if (!ids.has(el.id())) el.remove();
      });
      for (const e of els) {
        const existing = cy.getElementById(e.data.id!);
        if (existing.nonempty()) {
          existing.data(e.data);
          if (e.group === "nodes") {
            existing.classes(e.classes as string);
            const p = e.position!;
            const cur = existing.position();
            if (reduce || themeChanged) existing.position(p);
            else if (Math.abs(cur.x - p.x) > 0.5 || Math.abs(cur.y - p.y) > 0.5)
              existing.animate({ position: p }, { duration: 320, easing: "ease-out-cubic" });
          }
        } else {
          const added = cy.add(e);
          if (e.group === "nodes" && !themeChanged && !reduce) {
            added.style("opacity", 0);
            added.animate({ style: { opacity: 1 } }, { duration: 260 });
          }
        }
      }
    });

    if (themeChanged) {
      const fitTo = () => {
        cy.resize();
        cy.viewport(orbitViewport(cy, radiusRef.current));
        setView({ x: cy.pan().x, y: cy.pan().y, zoom: cy.zoom() });
      };
      if (reduce) fitTo();
      else {
        cy.nodes().style("opacity", 0);
        fitTo();
        cy.nodes().animate({ style: { opacity: 1 } }, { duration: 280 });
      }
    }
  }, [graph, layoutKey]);

  // selection + neighbourhood highlight
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().removeClass("faded hl");
      cy.nodes().unselect().removeClass("show-label");
      if (!selectedId) return;
      const n = cy.getElementById(selectedId);
      if (n.empty()) return;
      n.select();
      const hood = n.closedNeighborhood();
      cy.elements().not(hood).addClass("faded");
      hood.edges().addClass("hl");
      hood.nodes().addClass("show-label");
    });
  }, [selectedId, graph]);

  const zoomBy = (f: number) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.animate(
      { zoom: { level: cy.zoom() * f, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } } },
      { duration: 160 },
    );
  };

  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* orbits, drawn in graph coordinates and synced with pan/zoom */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        {graph.radii.map((r, i) => (
          <circle
            key={i}
            cx={view.x}
            cy={view.y}
            r={r * view.zoom}
            fill="none"
            stroke="#E8E8E8"
            strokeOpacity={0.28 - i * 0.04}
            strokeWidth={1}
          />
        ))}
      </svg>
      <div
        ref={containerRef}
        style={{ width: "100%", height: "100%" }}
        role="img"
        aria-label="衛星軌道型グラフ。中心がテーマ、外側ほど具体的な記録です。ノーツ一覧はKnowledge画面でも確認できます。"
      />
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <button className="icon-btn bg-bg/60" onClick={() => zoomBy(1.25)} aria-label="ズームイン">
          <Plus size={15} />
        </button>
        <button className="icon-btn bg-bg/60" onClick={() => zoomBy(0.8)} aria-label="ズームアウト">
          <Minus size={15} />
        </button>
        <button
          className="icon-btn bg-bg/60"
          onClick={() => {
            const cy = cyRef.current;
            if (cy) cy.animate(orbitViewport(cy, radiusRef.current), { duration: 220 });
          }}
          aria-label="全体を表示"
        >
          <Maximize2 size={14} />
        </button>
      </div>
    </div>
  );
}
