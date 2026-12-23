import { memo, useEffect, useRef } from "react";
import type { Raster } from "@/engine/types";
import { cn } from "@/lib/utils";

/** One picture, drawn at its own size and scaled by CSS with hard pixels. */
export const CelView = memo(function CelView({ raster, className, style, label }: {
  raster: Raster; className?: string; style?: React.CSSProperties; label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    canvas.width = raster.width;
    canvas.height = raster.height;
    canvas.getContext("2d")!.putImageData(new ImageData(raster.data, raster.width, raster.height), 0, 0);
  }, [raster]);
  return <canvas ref={ref} className={cn("pixelated block", className)} style={style}
    {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />;
});
