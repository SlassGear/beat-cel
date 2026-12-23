import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { difference, figureArea } from "../../src/engine/score";
import { insert, letter, move, remove, rhythm, roundTimes, sample, setMs, stretch, total, toSteps } from "../../src/engine/timeline";
import { boxOf, colorAt, copyBox, line, moveBox, stroke } from "../../src/engine/paint";
import { emptyRaster } from "../../src/engine/raster";
import type { Raster } from "../../src/engine/types";

const cases = JSON.parse(readFileSync(new URL("../fixtures/cadence-cases.json", import.meta.url), "utf8")) as {
  scores: { name: string; width: number; height: number; loop: boolean; frames: string[]; expect: { change: number | null; without: number | null }[] }[];
  timing: { name: string; durations: string[]; fps: number; speed: number; expect: [number, number][] }[];
};

describe("same results as Rift Frame", () => {
  for (const row of cases.scores) test(`scores: ${row.name}, loop ${row.loop}`, () => {
    const frames = row.frames.map((text): Raster => ({ width: row.width, height: row.height, data: new Uint8ClampedArray(Buffer.from(text, "base64")) }));
    const area = figureArea(frames), n = frames.length;
    row.expect.forEach(({ change, without }, i) => {
      const before = i || row.loop ? frames[(i - 1 + n) % n] : null, after = i + 1 < n || row.loop ? frames[(i + 1) % n] : null;
      expect(before && difference(before, frames[i], area)).toBe(change);
      expect(before && after && difference(before, after, area)).toBe(without);
    });
  });
  for (const row of cases.timing) test(`sampling: ${row.name}`, () => {
    const exact = row.durations.map(text => { const [n, d = "1"] = text.split("/"); return Number(n) / Number(d) * 1000; });
    const got = sample(roundTimes(exact), row.fps, row.speed);
    expect(got.map(step => step.cel)).toEqual(row.expect.map(([index]) => index));
    // The clip's own times are whole milliseconds here, so a step may differ by the last one.
    got.forEach((step, i) => expect(Math.abs(step.ms - row.expect[i][1])).toBeLessThanOrEqual(1));
    expect(Math.abs(total(got) - row.expect.reduce((sum, [, ms]) => sum + ms, 0))).toBeLessThanOrEqual(1);
  });
});

describe("timeline", () => {
  const steps = toSteps([{ cel: 0, ms: 100 }, { cel: 1, ms: 50 }, { cel: 2, ms: 80 }, { cel: 1, ms: 50 }]);
  test("removing can keep or shorten the length", () => {
    expect(remove(steps, new Set([2, 3]), true).map(step => step.ms)).toEqual([230, 50]);
    expect(total(remove(steps, new Set([2, 3]), false))).toBe(150);
    expect(remove(steps, new Set([1]), true).map(step => step.ms)).toEqual([50, 80, 150]);
    expect(remove(steps, new Set([1, 2, 3, 4]), true)).toBe(steps);
  });
  test("insert, move, times and speed leave the input alone", () => {
    const before = structuredClone(steps);
    expect(insert(steps, 1, [{ cel: 9, ms: 5 }]).map(step => [step.id, step.cel, step.ms])[1]).toEqual([5, 9, 10]);
    expect(move(steps, 1, 3).map(step => step.id)).toEqual([2, 3, 1, 4]);
    expect(move(steps, 4, 0).map(step => step.id)).toEqual([4, 1, 2, 3]);
    expect(move(steps, 2, 2).map(step => step.id)).toEqual([1, 2, 3, 4]);
    expect(setMs(steps, new Set([1, 4]), 33.4).map(step => step.ms)).toEqual([33, 50, 80, 33]);
    expect(total(stretch(steps, 0.5))).toBe(560);
    expect(steps).toEqual(before);
  });
  test("rhythm names pictures in order and joins repeats", () => {
    expect(rhythm(steps).map(beat => beat.letter + beat.ms)).toEqual(["A100", "B50", "C80", "B50"]);
    expect(rhythm(toSteps([{ cel: 4, ms: 40 }, { cel: 4, ms: 60 }, { cel: 0, ms: 10 }]))).toEqual([{ letter: "A", ms: 100, ids: [1, 2] }, { letter: "B", ms: 10, ids: [3] }]);
    expect([0, 25, 26, 51, 52].map(letter)).toEqual(["A", "Z", "AA", "AZ", "BA"]);
  });
});

describe("pixel repair", () => {
  test("strokes have no gaps and stay on the canvas", () => {
    const raster = emptyRaster(8, 8);
    stroke(raster, line({ x: -2, y: 0 }, { x: 7, y: 7 }), 1, [1, 2, 3, 255]);
    expect(colorAt(raster, { x: 7, y: 7 })).toEqual([1, 2, 3, 255]);
    expect(line({ x: 0, y: 0 }, { x: 5, y: 2 })).toHaveLength(6);
    stroke(raster, [{ x: 7, y: 7 }], 3, [9, 9, 9, 0]);
    expect(colorAt(raster, { x: 6, y: 6 })).toEqual([0, 0, 0, 0]);
  });
  test("moving a box keeps what is under its empty pixels; copying does not", () => {
    const raster = emptyRaster(6, 1);
    raster.data.set([10, 0, 0, 255], 0);
    raster.data.set([20, 0, 0, 255], 4 * 4);
    const box = boxOf({ x: 1, y: 0 }, { x: 0, y: 0 }, raster);
    expect(box).toEqual({ x: 0, y: 0, width: 2, height: 1 });
    const moved = moveBox(raster, box, 3, 0);
    expect([0, 3, 4].map(x => colorAt(moved, { x, y: 0 })[0])).toEqual([0, 10, 20]);
    expect(colorAt(copyBox(raster, emptyRaster(6, 1), { x: 4, y: 0, width: 2, height: 1 }), { x: 4, y: 0 })[3]).toBe(0);
    expect(colorAt(raster, { x: 0, y: 0 })[0]).toBe(10);
  });
});
