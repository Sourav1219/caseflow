"use client";

/**
 * BodyMap: an original, simple human silhouette (front and back) on which the doctor marks where it
 * hurts. Click the body to drop a numbered marker; drag a marker to move it; label it and give it a
 * pain score in the list beside, or delete it. "Add marker" places one in the middle (keyboard users).
 * The patient's right is on the viewer's left in the front view (as when facing the patient).
 * Points are stored as x/y fractions of the drawing (examination.body_map).
 */
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { BodyPoint } from "@/lib/visits/types";
import { cn } from "@/lib/utils";
import { LIST_LIMITS } from "@/lib/validation";

const W = 200;
const H = 420;

/** The silhouette as round-capped strokes and simple shapes; drawn twice (outline, then fill). */
function Figure({ grow, className }: { grow: number; className: string }) {
  const limb = (width: number) => ({
    strokeWidth: width + grow,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  });
  return (
    <g className={className}>
      <circle cx={100} cy={40} r={26 + grow / 2} />
      <rect x={89 - grow / 2} y={58} width={22 + grow} height={22} rx={8} />
      <path
        d="M64 84 Q100 72 136 84 Q148 90 146 112 L142 168 Q140 204 146 232 L54 232 Q60 204 58 168 L54 112 Q52 90 64 84 Z"
        strokeWidth={grow}
        strokeLinejoin="round"
      />
      <polyline points="64,96 46,168 38,236" fill="none" {...limb(20)} />
      <polyline points="136,96 154,168 162,236" fill="none" {...limb(20)} />
      <circle cx={37} cy={250} r={11 + grow / 2} />
      <circle cx={163} cy={250} r={11 + grow / 2} />
      <polyline points="80,226 78,320 76,396" fill="none" {...limb(30)} />
      <polyline points="120,226 122,320 124,396" fill="none" {...limb(30)} />
      <ellipse cx={72} cy={406} rx={17 + grow / 2} ry={8 + grow / 2} />
      <ellipse cx={128} cy={406} rx={17 + grow / 2} ry={8 + grow / 2} />
    </g>
  );
}

function Silhouette({ view }: { view: "front" | "back" }) {
  return (
    <>
      <Figure grow={3} className="fill-line-strong stroke-line-strong" />
      <Figure grow={0} className="fill-subtle stroke-subtle" />
      {view === "front" ? (
        <g className="fill-none stroke-line-strong [stroke-width:1.2] [stroke-linecap:round]">
          <path d="M80 92 Q90 98 98 94 M120 92 Q110 98 102 94" />
          <circle cx={100} cy={176} r={1.6} className="fill-line-strong" />
        </g>
      ) : (
        <g className="fill-none stroke-line-strong [stroke-width:1.2] [stroke-linecap:round]">
          <path d="M100 84 L100 222" strokeDasharray="3 4" />
          <path d="M76 104 Q84 124 94 116 M124 104 Q116 124 106 116" />
        </g>
      )}
      <text x={10} y={22} className="fill-ink-muted font-mono text-[11px]">
        {view === "front" ? "R" : "L"}
      </text>
      <text x={W - 18} y={22} className="fill-ink-muted font-mono text-[11px]">
        {view === "front" ? "L" : "R"}
      </text>
    </>
  );
}

function Marker({ number }: { number: number }) {
  return (
    <>
      <circle r={10} className="fill-clay stroke-card [stroke-width:2]" />
      <text
        textAnchor="middle"
        dy="0.35em"
        className="pointer-events-none fill-paper font-mono text-[10px] font-semibold"
      >
        {number}
      </text>
    </>
  );
}

/** Front and back side by side with the numbered points, for records and printing (not editable). */
export function BodyFigures({ points }: { points: BodyPoint[] }) {
  return (
    <div className="flex gap-4">
      {(["front", "back"] as const).map((view) => (
        <figure key={view} className="w-28 text-center">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Body map, ${view} view`} className="w-full">
            <Silhouette view={view} />
            {points.map((point, index) =>
              point.view === view ? (
                <g key={point.id} transform={`translate(${point.x * W} ${point.y * H})`}>
                  <Marker number={index + 1} />
                </g>
              ) : null,
            )}
          </svg>
          <figcaption className="text-[11px] text-ink-muted capitalize">{view}</figcaption>
        </figure>
      ))}
    </div>
  );
}

const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function BodyMap({
  points,
  onChange,
  readOnly = false,
}: {
  points: BodyPoint[];
  onChange?: (points: BodyPoint[]) => void;
  readOnly?: boolean;
}) {
  const [view, setView] = useState<"front" | "back">("front");
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; moved: boolean } | null>(null);

  const toFraction = (event: PointerEvent) => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM()?.inverse();
    if (!svg || !matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    return { x: clamp(point.x / W), y: clamp(point.y / H) };
  };

  const update = (id: string, patch: Partial<BodyPoint>) =>
    onChange?.(points.map((point) => (point.id === id ? { ...point, ...patch } : point)));
  const full = points.length >= LIST_LIMITS.bodyMap; // Django keeps at most 30 markers
  const add = (x: number, y: number) => {
    if (!full) onChange?.([...points, { id: newId(), view, x, y, label: "", pain: null }]);
  };

  const onBodyClick = (event: PointerEvent<SVGSVGElement>) => {
    if (readOnly || drag.current) return;
    const at = toFraction(event);
    if (at) add(at.x, at.y);
  };

  const numberOf = (id: string) => points.findIndex((point) => point.id === id) + 1;
  const visible = points.filter((point) => point.view === view);

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,12.5rem)_minmax(0,1fr)]">
      <div>
        <div
          role="group"
          aria-label="Body view"
          className="mb-3 inline-flex rounded-pill border border-line bg-card p-1"
        >
          {(["front", "back"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={cn(
                "h-8 rounded-pill px-4 text-xs font-medium capitalize transition-colors",
                view === option
                  ? "bg-subtle text-ink-heading shadow-highlight"
                  : "text-ink-muted hover:text-ink-heading",
              )}
            >
              {option}
            </button>
          ))}
        </div>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Body map, ${view} view, ${visible.length} marked ${visible.length === 1 ? "point" : "points"}`}
          onPointerUp={onBodyClick}
          className={cn("w-full max-w-[12.5rem] touch-none select-none", !readOnly && "cursor-crosshair")}
        >
          <Silhouette view={view} />
          {visible.map((point) => (
            <g
              key={point.id}
              transform={`translate(${point.x * W} ${point.y * H})`}
              className={cn(!readOnly && "cursor-grab active:cursor-grabbing")}
              onPointerDown={(event) => {
                if (readOnly) return;
                event.stopPropagation();
                (event.currentTarget as Element).setPointerCapture(event.pointerId);
                drag.current = { id: point.id, moved: false };
              }}
              onPointerMove={(event) => {
                if (!drag.current || drag.current.id !== point.id) return;
                const at = toFraction(event);
                if (!at) return;
                drag.current.moved = true;
                update(point.id, at);
              }}
              onPointerUp={(event) => {
                event.stopPropagation();
                drag.current = null;
              }}
            >
              <Marker number={numberOf(point.id)} />
            </g>
          ))}
        </svg>
      </div>

      <div className="min-w-0">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm text-ink-muted">
            {readOnly
              ? points.length
                ? "Marked in present illness:"
                : "No points were marked."
              : full
                ? `${LIST_LIMITS.bodyMap} markers is the most; remove one to add another.`
                : "Click the body to mark a point; drag to move it."}
          </p>
          {readOnly ? null : (
            <Button type="button" size="sm" variant="outline" disabled={full} onClick={() => add(0.5, 0.4)}>
              <PlusIcon /> Add marker
            </Button>
          )}
        </div>
        <ol className="space-y-2">
          {points.map((point, index) => (
            <li
              key={point.id}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 rounded-md border border-line-soft bg-card px-2.5 py-2"
            >
              <span className="grid size-6 place-items-center rounded-full bg-clay font-mono text-[11px] font-semibold text-paper">
                {index + 1}
              </span>
              {readOnly ? (
                <span className="truncate text-sm text-ink-heading">{point.label || "Unlabelled"}</span>
              ) : (
                <Input
                  aria-label={`Label for point ${index + 1}`}
                  maxLength={100}
                  placeholder="e.g. Right knee"
                  value={point.label}
                  onChange={(event) => update(point.id, { label: event.target.value })}
                  className="h-8 min-w-0"
                />
              )}
              {readOnly ? (
                <span className="font-mono text-xs text-ink-muted">
                  {point.pain === null ? "–" : `${point.pain}/10`}
                </span>
              ) : (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Delete point ${index + 1}`}
                  onClick={() => onChange?.(points.filter((item) => item.id !== point.id))}
                >
                  <Trash2Icon />
                </Button>
              )}
              <span className="col-start-2 flex items-center gap-2 text-[11px] text-ink-muted">
                {point.view === "front" ? "Front" : "Back"} view
                {readOnly ? null : (
                  <select
                    aria-label={`Pain score for point ${index + 1}`}
                    value={point.pain ?? ""}
                    onChange={(event) =>
                      update(point.id, {
                        pain: event.target.value === "" ? null : Number(event.target.value),
                      })
                    }
                    className="ml-auto h-7 rounded-sm border border-line-strong bg-subtle px-2 font-mono text-xs text-ink-body"
                  >
                    <option value="">Pain score</option>
                    {Array.from({ length: 11 }, (_, n) => (
                      <option key={n} value={n}>
                        {n}/10
                      </option>
                    ))}
                  </select>
                )}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
