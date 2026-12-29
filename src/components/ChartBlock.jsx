import React, { useMemo, useRef, useState } from 'react';
import { BarChart2, Code2, Download } from 'lucide-react';

const CHART_COLORS = [
  '#ff8247',
  '#38bdf8',
  '#34d399',
  '#a78bfa',
  '#fbbf24',
  '#f472b6',
  '#60a5fa',
  '#fb7185',
];

function parseChartSpec(code) {
  try {
    const parsed = JSON.parse(code.trim());
    if (!parsed || typeof parsed !== 'object') return null;
    const rawLabels = Array.isArray(parsed.labels) ? parsed.labels : [];
    const rawValues = Array.isArray(parsed.values) ? parsed.values : [];
    if (!rawLabels.length || !rawValues.length) return null;
    const count = Math.min(rawLabels.length, rawValues.length, 16);
    const items = [];
    for (let i = 0; i < count; i += 1) {
      const val = Number(rawValues[i]);
      if (Number.isNaN(val)) continue;
      items.push({
        label: String(rawLabels[i]).slice(0, 22),
        value: val,
      });
    }
    if (!items.length) return null;
    const type = ['bar', 'line', 'pie'].includes(String(parsed.type).toLowerCase())
      ? String(parsed.type).toLowerCase()
      : 'bar';
    return {
      type,
      title: typeof parsed.title === 'string' ? parsed.title.slice(0, 80) : 'Chart',
      items,
    };
  } catch {
    return null;
  }
}

export default function ChartBlock({ code }) {
  const [showSource, setShowSource] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const svgRef = useRef(null);

  const spec = useMemo(() => parseChartSpec(code), [code]);

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serialized = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'harsha-ai-chart.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!spec || showSource) {
    return (
      <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
          <span className="flex items-center gap-1.5 font-medium uppercase tracking-wide">
            <BarChart2 size={12} /> {spec?.title || 'Chart Data'}
          </span>
          {spec && (
            <button
              type="button"
              onClick={() => setShowSource(false)}
              className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <BarChart2 size={12} /> View Chart
            </button>
          )}
        </div>
        <pre className="overflow-x-auto p-3 text-xs">
          <code>{code}</code>
        </pre>
      </div>
    );
  }

  const maxVal = Math.max(1, ...spec.items.map((item) => Math.max(0, item.value)));
  const totalVal = spec.items.reduce((acc, item) => acc + Math.max(0, item.value), 0) || 1;
  const width = Math.max(420, spec.items.length * 64 + 60);
  const height = 240;

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5 font-medium">
          <BarChart2 size={12} /> {spec.title}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSource(true)}
            className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Code2 size={12} /> Data
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Download size={12} /> SVG
          </button>
        </div>
      </div>

      <div className="overflow-x-auto p-3">
        {spec.type === 'pie' ? (
          <div className="flex flex-wrap items-center justify-center gap-6 py-2">
            <svg ref={svgRef} width="200" height="200" viewBox="0 0 200 200">
              {(() => {
                let startAngle = -Math.PI / 2;
                return spec.items.map((item, idx) => {
                  const val = Math.max(0, item.value);
                  const sliceAngle = (val / totalVal) * Math.PI * 2;
                  const endAngle = startAngle + sliceAngle;
                  const largeArc = sliceAngle > Math.PI ? 1 : 0;
                  const x1 = 100 + 82 * Math.cos(startAngle);
                  const y1 = 100 + 82 * Math.sin(startAngle);
                  const x2 = 100 + 82 * Math.cos(endAngle);
                  const y2 = 100 + 82 * Math.sin(endAngle);
                  const pathD =
                    spec.items.length === 1
                      ? 'M 100,18 A 82,82 0 1,1 99.9,18 Z'
                      : `M 100 100 L ${x1} ${y1} A 82 82 0 ${largeArc} 1 ${x2} ${y2} Z`;
                  startAngle = endAngle;
                  return (
                    <path
                      key={idx}
                      d={pathD}
                      fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      opacity={hoveredIdx === null || hoveredIdx === idx ? 0.92 : 0.45}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      <title>{`${item.label}: ${item.value} (${Math.round((val / totalVal) * 100)}%)`}</title>
                    </path>
                  );
                });
              })()}
              <circle cx="100" cy="100" r="36" fill="var(--bg-code)" />
            </svg>
            <div className="space-y-1.5 text-xs">
              {spec.items.map((item, idx) => (
                <div
                  key={idx}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="flex items-center gap-2"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="text-[var(--text-secondary)]">{item.label}:</span>
                  <span className="font-semibold">
                    {item.value} ({Math.round((Math.max(0, item.value) / totalVal) * 100)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <svg
            ref={svgRef}
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            className="mx-auto block"
          >
            {[0.25, 0.5, 0.75, 1].map((ratio) => {
              const gy = 185 - ratio * 150;
              return (
                <line
                  key={ratio}
                  x1="36"
                  y1={gy}
                  x2={width - 16}
                  y2={gy}
                  stroke="currentColor"
                  strokeOpacity="0.1"
                />
              );
            })}
            <line x1="36" y1="185" x2={width - 16} y2="185" stroke="currentColor" strokeOpacity="0.3" />
            {spec.type === 'line' && (
              <polyline
                fill="none"
                stroke="#ff8247"
                strokeWidth="2.5"
                points={spec.items
                  .map((item, idx) => {
                    const stepW = (width - 68) / Math.max(1, spec.items.length - 1 || 1);
                    const x = spec.items.length === 1 ? width / 2 : 48 + idx * stepW;
                    const y = 185 - (Math.max(0, item.value) / maxVal) * 145;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
            )}
            {spec.items.map((item, idx) => {
              const slotW = (width - 56) / spec.items.length;
              const cx = 42 + idx * slotW + slotW / 2;
              const barH = Math.max(4, (Math.max(0, item.value) / maxVal) * 145);
              const barY = 185 - barH;
              const lineStepW = (width - 68) / Math.max(1, spec.items.length - 1 || 1);
              const lx = spec.items.length === 1 ? width / 2 : 48 + idx * lineStepW;
              const activeX = spec.type === 'line' ? lx : cx;

              return (
                <g
                  key={idx}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {spec.type === 'bar' ? (
                    <rect
                      x={cx - Math.min(22, slotW * 0.34)}
                      y={barY}
                      width={Math.min(44, slotW * 0.68)}
                      height={barH}
                      rx="5"
                      fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      opacity={hoveredIdx === null || hoveredIdx === idx ? 0.92 : 0.5}
                    />
                  ) : (
                    <circle
                      cx={lx}
                      cy={barY}
                      r={hoveredIdx === idx ? 6 : 4.5}
                      fill={CHART_COLORS[idx % CHART_COLORS.length]}
                    />
                  )}
                  <text
                    x={activeX}
                    y={barY - 6}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="600"
                    fill="currentColor"
                    opacity="0.9"
                  >
                    {item.value}
                  </text>
                  <text
                    x={activeX}
                    y="206"
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="currentColor"
                    opacity="0.7"
                  >
                    {item.label.length > 10 ? `${item.label.slice(0, 9)}…` : item.label}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
