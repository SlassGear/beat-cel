import { memo, useRef, useState, type PointerEvent } from "react";
import type { Clip, Step } from "@/engine/types";
import { cn } from "@/lib/utils";
import { CelView } from "./cel-view";

export type Picked = { kind: "step"; ids: ReadonlySet<number> } | { kind: "frame"; index: number };
export const scoreText = (value: number) => (value / 100).toFixed(value < 1000 ? 1 : 0);

interface Props {
  clip: Clip; steps: Step[]; scale: number; picked: Picked; frameScores: number[]; stepScores: number[];
  onPick: (picked: Picked, time: number) => void;
  onResize: (id: number, ms: number, done: boolean) => void;
  onMove: (id: number, to: number) => void;
  onInsert: (frame: number, to: number) => void;
}
type Drag = { kind: "step" | "frame"; value: number; from: number; to: number | null };

/** The clip's own frames above, the result below, both on one time scale. */
export const Track = memo(function Track({ clip, steps, scale, picked, frameScores, stepScores, onPick, onResize, onMove, onInsert }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag>();
  const resizing = useRef<{ id: number; x: number; ms: number } | null>(null);
  const used = new Set(steps.map(step => clip.cels[step.cel].origin));
  const highest = Math.max(1, ...frameScores, ...stepScores);
  const starts = (rows: number[]) => rows.reduce<number[]>((out, ms) => [...out, out[out.length - 1] + ms], [0]);
  const frameStarts = starts(clip.durations), stepStarts = starts(steps.map(step => step.ms));

  const place = (event: PointerEvent) => {
    const box = row.current!.getBoundingClientRect();
    if (event.clientY < box.top - 24 || event.clientY > box.bottom + 24) return null;
    const ms = (event.clientX - box.left) / scale;
    const index = steps.findIndex((step, i) => ms < stepStarts[i] + step.ms / 2);
    return index < 0 ? steps.length : index;
  };
  const grab = (kind: Drag["kind"], value: number) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({ kind, value, from: event.clientX, to: null });
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (drag && (drag.to !== null || Math.abs(event.clientX - drag.from) > 5 || kind === "frame")) setDrag({ ...drag, to: place(event) });
    },
    onPointerUp: () => {
      if (drag?.to != null) (kind === "step" ? onMove : onInsert)(value, drag.to);
      setDrag(undefined);
    },
    onPointerCancel: () => setDrag(undefined),
  });
  const bar = (value: number) => <span className="absolute bottom-0 left-0 w-full bg-amber-500/50" style={{ height: `${value / highest * 100}%` }} />;

  return <div className="relative select-none" style={{ width: Math.max(frameStarts.at(-1)!, stepStarts.at(-1)!) * scale }}>
    <div className="text-muted-foreground sticky left-0 mb-1 w-fit text-xs">原帧 · {clip.durations.length} 帧（亮的正在使用，可拖到下面）</div>
    <div className="flex h-16" role="listbox" aria-label="原帧">
      {clip.durations.map((ms, i) => {
        const width = ms * scale, active = picked.kind === "frame" && picked.index === i;
        return <button key={i} type="button" role="option" aria-selected={active} aria-label={`原帧 ${i + 1}`} style={{ width }}
          title={`原帧 ${i + 1} · ${ms} ms · 和上一帧差异 ${scoreText(frameScores[i])}`}
          className={cn("relative h-full shrink-0 touch-none overflow-hidden border-r border-r-black/20 bg-muted", used.has(i) ? "" : "opacity-35", active && "ring-primary z-10 opacity-100 ring-2 ring-inset")}
          onClick={() => onPick({ kind: "frame", index: i }, frameStarts[i])} {...grab("frame", i)}>
          {width >= 9 && <CelView raster={clip.cels[i].raster} className="h-full w-full object-cover" />}
        </button>;
      })}
    </div>
    <div className="flex h-5 border-b" aria-hidden>{frameScores.map((value, i) =>
      <span key={i} className="relative h-full shrink-0" style={{ width: clip.durations[i] * scale }}>{bar(value)}</span>)}</div>

    <div className="text-muted-foreground sticky left-0 mt-3 mb-1 w-fit text-xs">结果 · {steps.length} 步（拖动排序，拖右边改停留时间）</div>
    <div ref={row} className="relative flex h-24" role="listbox" aria-label="结果" aria-multiselectable>
      {steps.map((step, i) => {
        const width = step.ms * scale, active = picked.kind === "step" && picked.ids.has(step.id), cel = clip.cels[step.cel];
        return <div key={step.id} className="relative h-full shrink-0" style={{ width }}>
          <button type="button" role="option" aria-selected={active} aria-label={`第 ${i + 1} 步，原帧 ${cel.origin + 1}，${step.ms} 毫秒`}
            title={`第 ${i + 1} 步 · 原帧 ${cel.origin + 1}${cel.edited ? "（已修补）" : ""} · ${step.ms} ms`}
            className={cn("bg-muted relative h-full w-full touch-none overflow-hidden border-r border-r-black/40", active && "ring-primary z-10 ring-2 ring-inset",
              drag?.kind === "step" && drag.value === step.id && drag.to !== null && "opacity-40")}
            onClick={event => {
              const ids = new Set([step.id]);
              if (picked.kind === "step" && event.shiftKey) {
                const anchor = steps.findIndex(row => picked.ids.has(row.id));
                for (let k = Math.min(anchor, i); k <= Math.max(anchor, i); k++) ids.add(steps[k].id);
              } else if (picked.kind === "step" && (event.ctrlKey || event.metaKey)) for (const id of picked.ids) ids.add(id);
              onPick({ kind: "step", ids }, stepStarts[i]);
            }} {...grab("step", step.id)}>
            {width >= 9 && <CelView raster={cel.raster} className="h-full w-full object-contain" />}
            {width >= 26 && <span className="absolute top-0 left-0 bg-black/60 px-1 font-mono text-[10px] text-white">{cel.origin + 1}{cel.edited && "*"}</span>}
            {width >= 34 && <span className="absolute right-0 bottom-0 bg-black/60 px-1 font-mono text-[10px] text-white">{step.ms}</span>}
          </button>
          <span className="absolute top-0 -right-1 z-20 h-full w-2 cursor-ew-resize touch-none hover:bg-primary/40" data-testid={`resize-${i}`}
            onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); resizing.current = { id: step.id, x: event.clientX, ms: step.ms }; }}
            onPointerMove={event => { const r = resizing.current; if (r) onResize(r.id, r.ms + (event.clientX - r.x) / scale, false); }}
            onPointerUp={event => { const r = resizing.current; resizing.current = null; if (r) onResize(r.id, r.ms + (event.clientX - r.x) / scale, true); }} />
        </div>;
      })}
      {drag?.to != null && <span className="bg-primary absolute top-0 z-30 h-full w-1" style={{ left: stepStarts[drag.to] * scale - 2 }} />}
    </div>
    <div className="flex h-5 border-b" aria-hidden>{stepScores.map((value, i) =>
      <span key={steps[i].id} className="relative h-full shrink-0 text-center font-mono text-[10px] leading-5" style={{ width: steps[i].ms * scale }}>
        {bar(value)}{steps[i].ms * scale >= 26 && <span className="relative">{scoreText(value)}</span>}</span>)}</div>
  </div>;
});
