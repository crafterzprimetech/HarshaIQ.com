import React, { useMemo, useRef, useState } from 'react';
import { Code2, Download, GitBranch } from 'lucide-react';

function parseNodeToken(token) {
  const cleaned = token.trim();
  const match = cleaned.match(/^([A-Za-z0-9_]+)\s*(?:\[([^\]]+)\]|\(([^)]+)\)|\{([^}]+)\})?$/);
  if (!match) return { id: cleaned, label: cleaned };
  const id = match[1];
  const label = (match[2] || match[3] || match[4] || id).replace(/^["']|["']$/g, '');
  return { id, label };
}

function parseFlowchart(code) {
  const lines = code
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('%%'));
  if (!lines.length) return null;

  const header = lines[0];
  const isHorizontal = /\b(LR|RL)\b/i.test(header);
  const nodesMap = new Map();
  const edges = [];

  for (const line of lines.slice(1)) {
    if (/^(subgraph|end|style|classDef|class)\b/i.test(line)) continue;
    const edgeMatch = line.match(
      /^(.+?)\s*(?:--+>?\|([^|]+)\||==+>?\|([^|]+)\||--+>?|==+>?|-\.->)\s*(.+)$/
    );
    if (edgeMatch) {
      const from = parseNodeToken(edgeMatch[1]);
      const label = (edgeMatch[2] || edgeMatch[3] || '').trim();
      const to = parseNodeToken(edgeMatch[4]);
      if (!nodesMap.has(from.id)) nodesMap.set(from.id, from.label);
      else if (from.label !== from.id) nodesMap.set(from.id, from.label);
      if (!nodesMap.has(to.id)) nodesMap.set(to.id, to.label);
      else if (to.label !== to.id) nodesMap.set(to.id, to.label);
      edges.push({ from: from.id, to: to.id, label });
    } else {
      const single = parseNodeToken(line);
      if (single.id && !nodesMap.has(single.id)) {
        nodesMap.set(single.id, single.label);
      }
    }
  }

  if (nodesMap.size === 0) return null;
  const ids = Array.from(nodesMap.keys());
  const inDegree = new Map(ids.map((id) => [id, 0]));
  edges.forEach((e) => inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1));

  // Simple topological layer assignment for clean layout.
  const layer = new Map();
  const queue = ids.filter((id) => inDegree.get(id) === 0);
  if (queue.length === 0) queue.push(ids[0]);
  queue.forEach((id) => layer.set(id, 0));

  for (let i = 0; i < queue.length; i += 1) {
    const curr = queue[i];
    const currLayer = layer.get(curr) || 0;
    for (const edge of edges) {
      if (edge.from === curr && !layer.has(edge.to)) {
        layer.set(edge.to, currLayer + 1);
        queue.push(edge.to);
      }
    }
  }
  ids.forEach((id) => {
    if (!layer.has(id)) layer.set(id, 0);
  });

  const layers = new Map();
  ids.forEach((id) => {
    const l = layer.get(id);
    if (!layers.has(l)) layers.set(l, []);
    layers.get(l).push(id);
  });

  const nodeW = 148;
  const nodeH = 44;
  const gapX = 56;
  const gapY = 68;
  const positions = new Map();

  const sortedLayers = Array.from(layers.keys()).sort((a, b) => a - b);
  let maxX = 340;
  let maxY = 180;

  sortedLayers.forEach((lIdx) => {
    const items = layers.get(lIdx);
    items.forEach((id, posIdx) => {
      const x = isHorizontal
        ? 64 + lIdx * (nodeW + gapX)
        : 84 + posIdx * (nodeW + gapX);
      const y = isHorizontal
        ? 44 + posIdx * (nodeH + gapY)
        : 30 + lIdx * (nodeH + gapY);
      positions.set(id, { x, y, label: nodesMap.get(id) });
      maxX = Math.max(maxX, x + nodeW + 104);
      maxY = Math.max(maxY, y + nodeH + 56);
    });
  });

  return { type: 'flowchart', isHorizontal, nodeW, nodeH, positions, edges, width: maxX, height: maxY };
}

function parseSequence(code) {
  const lines = code
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('%%') && !line.startsWith('sequenceDiagram'));
  const participants = [];
  const messages = [];

  const ensureParticipant = (name) => {
    const clean = name.trim();
    if (clean && !participants.includes(clean)) participants.push(clean);
  };

  for (const line of lines) {
    const partMatch = line.match(/^participant\s+(.+?)(?:\s+as\s+(.+))?$/i);
    if (partMatch) {
      ensureParticipant(partMatch[2] || partMatch[1]);
      continue;
    }
    const msgMatch = line.match(/^([^:-]+)\s*(?:->>|-->>|->|-->)\s*([^:]+):\s*(.+)$/);
    if (msgMatch) {
      ensureParticipant(msgMatch[1]);
      ensureParticipant(msgMatch[2]);
      messages.push({
        from: msgMatch[1].trim(),
        to: msgMatch[2].trim(),
        text: msgMatch[3].trim(),
        dashed: line.includes('--'),
      });
    }
  }

  if (participants.length === 0 || messages.length === 0) return null;
  const colW = 165;
  const width = Math.max(360, participants.length * colW + 40);
  const height = 95 + messages.length * 46;
  return { type: 'sequence', participants, messages, colW, width, height };
}

export default function MermaidDiagram({ code }) {
  const [showSource, setShowSource] = useState(false);
  const svgRef = useRef(null);

  const diagram = useMemo(() => {
    const trimmed = code.trim();
    if (/^sequenceDiagram\b/i.test(trimmed)) return parseSequence(trimmed);
    if (/^(flowchart|graph)\b/i.test(trimmed)) return parseFlowchart(trimmed);
    return null;
  }, [code]);

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serialized = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'harsha-ai-diagram.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5 font-medium uppercase tracking-wide">
          <GitBranch size={12} /> Diagram
        </span>
        <div className="flex items-center gap-2">
          {diagram && (
            <button
              type="button"
              onClick={() => setShowSource((v) => !v)}
              className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Code2 size={12} /> {showSource ? 'View Diagram' : 'Source'}
            </button>
          )}
          {diagram && !showSource && (
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Download size={12} /> SVG
            </button>
          )}
        </div>
      </div>

      {!diagram || showSource ? (
        <pre className="overflow-x-auto p-3 text-xs">
          <code>{code}</code>
        </pre>
      ) : diagram.type === 'flowchart' ? (
        <div className="overflow-x-auto p-3">
          <svg
            ref={svgRef}
            width={diagram.width}
            height={diagram.height}
            viewBox={`0 0 ${diagram.width} ${diagram.height}`}
            className="mx-auto block"
          >
            <defs>
              <marker
                id="mermaid-arrow"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L0,6 L7,3 z" fill="currentColor" opacity="0.7" />
              </marker>
            </defs>
            {diagram.edges.map((edge, idx) => {
              const fromPos = diagram.positions.get(edge.from);
              const toPos = diagram.positions.get(edge.to);
              if (!fromPos || !toPos) return null;
              const reverseExists = diagram.edges.some(
                (other, oIdx) => oIdx !== idx && other.from === edge.to && other.to === edge.from
              );
              const samePairIdx = diagram.edges
                .slice(0, idx)
                .filter((other) => other.from === edge.from && other.to === edge.to).length;

              const isBackEdge = diagram.isHorizontal
                ? fromPos.x > toPos.x
                : fromPos.y > toPos.y;

              let x1;
              let y1;
              let x2;
              let y2;
              if (diagram.isHorizontal) {
                x1 = isBackEdge ? fromPos.x : fromPos.x + diagram.nodeW;
                y1 = fromPos.y + diagram.nodeH / 2;
                x2 = isBackEdge ? toPos.x + diagram.nodeW : toPos.x;
                y2 = toPos.y + diagram.nodeH / 2;
              } else {
                x1 = fromPos.x + diagram.nodeW / 2;
                y1 = isBackEdge ? fromPos.y : fromPos.y + diagram.nodeH;
                x2 = toPos.x + diagram.nodeW / 2;
                y2 = isBackEdge ? toPos.y + diagram.nodeH : toPos.y;
              }

              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy) || 1;
              const curveDist = reverseExists || samePairIdx > 0
                ? (100 + samePairIdx * 32)
                : 0;
              const nx = -dy / len;
              const ny = dx / len;
              const cx = (x1 + x2) / 2 + nx * curveDist;
              const cy = (y1 + y2) / 2 + ny * curveDist;
              const t = reverseExists ? 0.34 : 0.5;
              const oneMinusT = 1 - t;
              const lx = oneMinusT * oneMinusT * x1 + 2 * oneMinusT * t * cx + t * t * x2;
              const ly = oneMinusT * oneMinusT * y1 + 2 * oneMinusT * t * cy + t * t * y2;
              const labelWidth = edge.label ? Math.max(36, edge.label.length * 6.5 + 14) : 0;

              return (
                <g key={idx}>
                  <path
                    d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                    markerEnd="url(#mermaid-arrow)"
                  />
                  {edge.label && (
                    <g>
                      <rect
                        x={lx - labelWidth / 2}
                        y={ly - 9}
                        width={labelWidth}
                        height={16}
                        rx="4"
                        fill="var(--bg-code)"
                      />
                      <text
                        x={lx}
                        y={ly + 3}
                        textAnchor="middle"
                        fontSize="11"
                        fill="currentColor"
                        opacity="0.85"
                      >
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
            {Array.from(diagram.positions.entries()).map(([id, pos]) => (
              <g key={id}>
                <rect
                  x={pos.x}
                  y={pos.y}
                  width={diagram.nodeW}
                  height={diagram.nodeH}
                  rx="10"
                  fill="var(--bg-elevated)"
                  stroke="currentColor"
                  strokeOpacity="0.3"
                  strokeWidth="1.2"
                />
                <text
                  x={pos.x + diagram.nodeW / 2}
                  y={pos.y + diagram.nodeH / 2 + 4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="500"
                  fill="currentColor"
                >
                  {pos.label.length > 20 ? `${pos.label.slice(0, 18)}…` : pos.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      ) : (
        <div className="overflow-x-auto p-3">
          <svg
            ref={svgRef}
            width={diagram.width}
            height={diagram.height}
            viewBox={`0 0 ${diagram.width} ${diagram.height}`}
            className="mx-auto block"
          >
            <defs>
              <marker id="seq-arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
                <path d="M0,0 L0,6 L7,3 z" fill="currentColor" opacity="0.7" />
              </marker>
            </defs>
            {diagram.participants.map((name, idx) => {
              const cx = 95 + idx * diagram.colW;
              return (
                <g key={name}>
                  <rect
                    x={cx - 60}
                    y={16}
                    width={120}
                    height={32}
                    rx="8"
                    fill="var(--bg-elevated)"
                    stroke="currentColor"
                    strokeOpacity="0.3"
                  />
                  <text x={cx} y={36} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
                    {name.slice(0, 16)}
                  </text>
                  <line
                    x1={cx}
                    y1={48}
                    x2={cx}
                    y2={diagram.height - 20}
                    stroke="currentColor"
                    strokeOpacity="0.2"
                    strokeDasharray="4 4"
                  />
                </g>
              );
            })}
            {diagram.messages.map((msg, idx) => {
              const x1 = 95 + diagram.participants.indexOf(msg.from) * diagram.colW;
              const x2 = 95 + diagram.participants.indexOf(msg.to) * diagram.colW;
              const y = 84 + idx * 46;
              return (
                <g key={idx}>
                  <line
                    x1={x1}
                    y1={y}
                    x2={x2}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity="0.6"
                    strokeWidth="1.4"
                    strokeDasharray={msg.dashed ? '5 3' : undefined}
                    markerEnd="url(#seq-arrow)"
                  />
                  <text
                    x={(x1 + x2) / 2}
                    y={y - 7}
                    textAnchor="middle"
                    fontSize="11"
                    fill="currentColor"
                  >
                    {msg.text.slice(0, 28)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
