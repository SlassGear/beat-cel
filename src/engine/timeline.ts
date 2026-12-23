import type { Step } from "./types";

export const MIN_MS = 10;
export const MAX_MS = 60_000;
export const MAX_STEPS = 1024;
/** Length of one frame on a 60 Hz game, the unit frame data is usually given in. */
export const GAME_FRAME = 1000 / 60;

export const clampMs = (ms: number) => Math.min(MAX_MS, Math.max(MIN_MS, Math.round(ms)));
export const total = (rows: { ms: number }[]) => rows.reduce((sum, row) => sum + row.ms, 0);

/** Whole milliseconds whose running sum stays within half a millisecond of the exact times. */
export function roundTimes(exact: number[]): number[] {
  let at = 0;
  return exact.map(ms => {
    const from = Math.round(at);
    at += ms;
    return Math.max(1, Math.round(at) - from);
  });
}

export const uniformDurations = (count: number, fps: number) => {
  if (!Number.isFinite(fps) || fps < 1 || fps > 120) throw new Error("帧率应在 1–120 之间。");
  return roundTimes(Array.from({ length: count }, () => 1000 / fps));
};

/** The row playing at `ms`, for rows that start at 0. */
export function at(rows: { ms: number }[], ms: number) {
  let left = ms;
  for (let i = 0; i < rows.length; i++) {
    if (left < rows[i].ms) return i;
    left -= rows[i].ms;
  }
  return Math.max(0, rows.length - 1);
}

/**
 * Read the clip `fps` times per second, then stretch by `speed`: the same rule as Rift Frame's cadence step.
 * A clip already that slow keeps its own frames.
 */
export function sample(durations: number[], fps: number, speed: number): { cel: number; ms: number }[] {
  const step = 1000 / fps, length = durations.reduce((a, b) => a + b, 0);
  const rows: { cel: number; ms: number }[] = [];
  // Durations are rounded to milliseconds, so a frame may start half a millisecond away from its real time.
  if (Math.min(...durations) >= step - 1) durations.forEach((ms, cel) => rows.push({ cel, ms }));
  else for (let k = 0, index = 0, end = durations[0]; k * step < length - 0.51; k++) {
    while (index < durations.length - 1 && end <= k * step + 0.51) end += durations[++index];
    const ms = Math.min(step, length - k * step), last = rows.at(-1);
    if (last?.cel === index) last.ms += ms;
    else rows.push({ cel: index, ms });
  }
  const times = roundTimes(rows.map(row => row.ms / speed));
  return rows.map((row, i) => ({ cel: row.cel, ms: clampMs(times[i]) }));
}

// ---------------------------------------------------------------- editing: every function returns a new list

export const nextId = (steps: Step[]) => steps.reduce((max, step) => Math.max(max, step.id), 0) + 1;
export const toSteps = (rows: { cel: number; ms: number }[]): Step[] => rows.map((row, i) => ({ id: i + 1, ...row }));

/** Remove steps. `keep` gives their time to the step before, so the clip keeps its length. */
export function remove(steps: Step[], ids: ReadonlySet<number>, keep: boolean): Step[] {
  const rest = steps.filter(step => !ids.has(step.id)).map(step => ({ ...step }));
  if (!rest.length) return steps;
  if (keep) {
    const byId = new Map(rest.map(step => [step.id, step]));
    let before = rest[rest.length - 1];  // time removed from the very start goes to the end of the loop
    for (const step of steps) {
      const kept = byId.get(step.id);
      if (kept) before = kept;
      else before.ms = clampMs(before.ms + step.ms);
    }
  }
  return rest;
}

export function insert(steps: Step[], index: number, rows: { cel: number; ms: number }[]): Step[] {
  if (steps.length + rows.length > MAX_STEPS) throw new Error(`最多 ${MAX_STEPS} 步。`);
  const id = nextId(steps);
  return [...steps.slice(0, index), ...rows.map((row, i) => ({ id: id + i, cel: row.cel, ms: clampMs(row.ms) })), ...steps.slice(index)];
}

export function move(steps: Step[], id: number, to: number): Step[] {
  const from = steps.findIndex(step => step.id === id);
  if (from < 0) return steps;
  const rest = steps.filter(step => step.id !== id);
  rest.splice(Math.max(0, Math.min(rest.length, to > from ? to - 1 : to)), 0, steps[from]);
  return rest;
}

export const setMs = (steps: Step[], ids: ReadonlySet<number>, ms: number) =>
  steps.map(step => ids.has(step.id) ? { ...step, ms: clampMs(ms) } : step);

/** Change the speed of the whole result. */
export const stretch = (steps: Step[], speed: number) => {
  const times = roundTimes(steps.map(step => step.ms / speed));
  return steps.map((step, i) => ({ ...step, ms: clampMs(times[i]) }));
};

// ---------------------------------------------------------------- rhythm

export function letter(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : letter(Math.floor(index / 26) - 1) + String.fromCharCode(65 + index % 26);
}

export interface Beat { letter: string; ms: number; ids: number[] }

/** The result written as A → B → A: one letter per different picture, in order of appearance. A picture shown by
 * several steps in a row counts as one beat. */
export function rhythm(steps: Step[]): Beat[] {
  const names = new Map<number, string>(), out: Beat[] = [];
  let before: number | undefined;
  for (const step of steps) {
    if (!names.has(step.cel)) names.set(step.cel, letter(names.size));
    if (step.cel === before) {
      const beat = out[out.length - 1];
      beat.ms += step.ms;
      beat.ids.push(step.id);
    } else out.push({ letter: names.get(step.cel)!, ms: step.ms, ids: [step.id] });
    before = step.cel;
  }
  return out;
}
