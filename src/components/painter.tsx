import { useEffect, useRef, useState, type PointerEvent } from "react";
import { EraserIcon, PencilIcon, PipetteIcon, SquareDashedIcon, Undo2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { boxOf, colorAt, copy, copyBox, fromHex, line, moveBox, same, stroke, toHex, type Box, type Point } from "@/engine/paint";
import type { Raster } from "@/engine/types";
import { CelView } from "./cel-view";

const tools = [["pencil", "铅笔", PencilIcon], ["eraser", "橡皮", EraserIcon], ["pick", "取色", PipetteIcon], ["select", "框选", SquareDashedIcon]] as const;
type Tool = typeof tools[number][0];

/** Basic repair of one picture. Nothing reaches the clip until "完成". */
export function Painter({ raster, before, after, shared, onDone, onCancel }: {
  raster: Raster; before: Raster; after: Raster; shared: number; onDone: (raster: Raster, everywhere: boolean) => void; onCancel: () => void;
}) {
  const [image, setImage] = useState(raster);
  const [past, setPast] = useState<Raster[]>([]);
  const [tool, setTool] = useState<Tool>("pencil");
  const [color, setColor] = useState("#000000");
  const [size, setSize] = useState(1);
  const [onion, setOnion] = useState(false);
  const [everywhere, setEverywhere] = useState(true);
  const [box, setBox] = useState<Box>();
  const [zoom, setZoom] = useState(() => Math.max(1, Math.min(8, Math.floor(480 / Math.max(raster.width, raster.height)))));
  const work = useRef<{ image: Raster; last: Point; start: Point; moving?: Box } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);

  const commit = (next: Raster, base = image) => {
    if (same(next, base)) return;
    setPast(rows => [...rows.slice(-49), base]);
    setImage(next);
  };
  const undo = () => { if (past.length) { setImage(past[past.length - 1]); setPast(past.slice(0, -1)); } };
  const point = (event: PointerEvent): Point => {
    const area = event.currentTarget.getBoundingClientRect();
    return { x: Math.floor((event.clientX - area.left) / zoom), y: Math.floor((event.clientY - area.top) / zoom) };
  };
  const paint = (target: Raster, points: Point[]) => stroke(target, points, size, tool === "eraser" ? [0, 0, 0, 0] : fromHex(color));
  const inBox = (at: Point) => !!box && at.x >= box.x && at.y >= box.y && at.x < box.x + box.width && at.y < box.y + box.height;

  const down = (event: PointerEvent) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = point(event);
    if (tool === "pick") {
      const found = colorAt(image, at);
      if (found[3]) { setColor(toHex(found)); setTool("pencil"); }
      return;
    }
    const next = tool === "select" ? image : copy(image);
    work.current = { image: next, last: at, start: at, moving: tool === "select" && inBox(at) ? box : undefined };
    if (tool === "select") { if (!work.current.moving) setBox(boxOf(at, at, image)); return; }
    paint(next, [at]);
    setPast(rows => [...rows.slice(-49), image]);
    setImage({ ...next });
  };
  const move = (event: PointerEvent) => {
    const now = work.current;
    if (!now) return;
    const at = point(event);
    if (tool === "select") {
      if (now.moving) {
        const dx = at.x - now.start.x, dy = at.y - now.start.y;
        setImage(moveBox(now.image, now.moving, dx, dy));
        setBox({ ...now.moving, x: now.moving.x + dx, y: now.moving.y + dy });
      } else setBox(boxOf(now.start, at, image));
    } else {
      paint(now.image, line(now.last, at));
      setImage({ ...now.image });
    }
    now.last = at;
  };
  const up = () => {
    const now = work.current;
    work.current = null;
    if (now?.moving && !same(now.image, image)) setPast(rows => [...rows.slice(-49), now.image]);
  };
  const clipped = box && box.x >= 0 && box.y >= 0 && box.x + box.width <= image.width && box.y + box.height <= image.height ? box : undefined;
  const style = { width: image.width * zoom, height: image.height * zoom };

  return <div ref={root} tabIndex={-1} className="flex min-h-0 flex-1 flex-col gap-2 outline-none" role="region" aria-label="修补像素"
    onKeyDown={event => {
      event.stopPropagation();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); undo(); }
      if (event.key === "Escape") onCancel();
    }}>
    <div className="flex flex-wrap items-center gap-2">
      {tools.map(([id, name, Icon]) => <Button key={id} size="sm" variant={tool === id ? "default" : "outline"} aria-pressed={tool === id} onClick={() => setTool(id)}><Icon />{name}</Button>)}
      <Label className="gap-1 text-xs">颜色<input type="color" aria-label="颜色" value={color} onChange={event => setColor(event.target.value)} className="h-8 w-10" /></Label>
      <Label className="gap-1 text-xs">笔刷<select aria-label="笔刷大小" value={size} onChange={event => setSize(Number(event.target.value))} className="bg-background h-8 rounded border px-1">
        {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n} px</option>)}</select></Label>
      <Label className="gap-1 text-xs">放大<select aria-label="放大倍数" value={zoom} onChange={event => setZoom(Number(event.target.value))} className="bg-background h-8 rounded border px-1">
        {[1, 2, 3, 4, 5, 6, 7, 8, 12, 16].map(n => <option key={n} value={n}>{n}×</option>)}</select></Label>
      <Label className="gap-1 text-xs"><Switch checked={onion} onCheckedChange={setOnion} aria-label="显示前后帧" />前后帧</Label>
      <Button size="sm" variant="ghost" disabled={!past.length} onClick={undo}><Undo2Icon />撤销</Button>
      {tool === "select" && clipped && <>
        <Button size="sm" variant="outline" onClick={() => commit(copyBox(image, before, clipped))}>框内换成上一帧</Button>
        <Button size="sm" variant="outline" onClick={() => commit(copyBox(image, after, clipped))}>框内换成下一帧</Button>
      </>}
    </div>
    <div className="stage-checker min-h-0 flex-1 overflow-auto rounded-md border p-4">
      <div className="relative m-auto cursor-crosshair touch-none" style={style} data-testid="paint-area" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {onion && <><CelView raster={before} className="absolute inset-0 opacity-30" style={style} /><CelView raster={after} className="absolute inset-0 opacity-30" style={style} /></>}
        <CelView raster={image} className={onion ? "absolute inset-0 opacity-75" : "absolute inset-0"} style={style} label="正在修补的画面" />
        {box && tool === "select" && <span className="pointer-events-none absolute border border-dashed border-cyan-400 outline outline-black/60"
          style={{ left: box.x * zoom, top: box.y * zoom, width: box.width * zoom, height: box.height * zoom }} />}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      {shared > 1 && <Label className="text-xs"><Switch checked={everywhere} onCheckedChange={setEverywhere} aria-label="改到所有用到这张图的步" />改到所有用到这张图的 {shared} 步</Label>}
      <span className="text-muted-foreground text-xs">原帧不会改动，修补保存为新的一张。</span>
      <span className="ml-auto flex gap-2"><Button size="sm" variant="ghost" onClick={onCancel}>取消</Button>
        <Button size="sm" disabled={same(image, raster)} onClick={() => onDone(image, everywhere)}>完成</Button></span>
    </div>
  </div>;
}
