import type { Raster } from "./types";

export type Rgba = [number, number, number, number];
export interface Point { x: number; y: number }
export interface Box { x: number; y: number; width: number; height: number }

export const copy = (raster: Raster): Raster => ({ ...raster, data: new Uint8ClampedArray(raster.data) });
const inside = (raster: Raster, x: number, y: number) => x >= 0 && y >= 0 && x < raster.width && y < raster.height;

export function colorAt(raster: Raster, { x, y }: Point): Rgba {
  if (!inside(raster, x, y)) return [0, 0, 0, 0];
  const i = (y * raster.width + x) * 4;
  return [...raster.data.subarray(i, i + 4)] as Rgba;
}

/** Every pixel of a straight stroke, so a fast mouse leaves no gaps. */
export function line(a: Point, b: Point): Point[] {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: Math.round(a.x + (b.x - a.x) * i / (steps || 1)), y: Math.round(a.y + (b.y - a.y) * i / (steps || 1)),
  }));
}

/** Draw in place with a square brush; transparent colour erases. */
export function stroke(raster: Raster, points: Point[], size: number, color: Rgba) {
  const from = -Math.floor((size - 1) / 2);
  const value: Rgba = color[3] ? color : [0, 0, 0, 0];
  for (const point of points) for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
    const x = point.x + from + dx, y = point.y + from + dy;
    if (inside(raster, x, y)) raster.data.set(value, (y * raster.width + x) * 4);
  }
}

export function boxOf(a: Point, b: Point, raster: Raster): Box {
  const x = Math.max(0, Math.min(a.x, b.x)), y = Math.max(0, Math.min(a.y, b.y));
  return { x, y, width: Math.min(raster.width - 1, Math.max(a.x, b.x)) - x + 1, height: Math.min(raster.height - 1, Math.max(a.y, b.y)) - y + 1 };
}

/** Move the pixels of a box; what leaves the canvas is lost, and empty pixels do not cover what they land on. */
export function moveBox(input: Raster, box: Box, dx: number, dy: number): Raster {
  const out = copy(input);
  for (let y = box.y; y < box.y + box.height; y++) out.data.fill(0, (y * input.width + box.x) * 4, (y * input.width + box.x + box.width) * 4);
  for (let y = box.y; y < box.y + box.height; y++) for (let x = box.x; x < box.x + box.width; x++) {
    const from = (y * input.width + x) * 4;
    if (input.data[from + 3] && inside(input, x + dx, y + dy))
      out.data.set(input.data.subarray(from, from + 4), ((y + dy) * input.width + x + dx) * 4);
  }
  return out;
}

/** Replace a box with the same place of another frame, including its empty pixels. */
export function copyBox(input: Raster, from: Raster, box: Box): Raster {
  const out = copy(input);
  for (let y = box.y; y < box.y + box.height; y++) {
    const start = (y * input.width + box.x) * 4;
    out.data.set(from.data.subarray(start, start + box.width * 4), start);
  }
  return out;
}

export const same = (a: Raster, b: Raster) => a.data.length === b.data.length && a.data.every((value, i) => value === b.data[i]);
export const toHex = (color: Rgba) => "#" + color.slice(0, 3).map(value => value.toString(16).padStart(2, "0")).join("");
export const fromHex = (hex: string): Rgba => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).concat(255) as Rgba;
