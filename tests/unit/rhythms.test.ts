import { expect, it } from "vitest";
import rows from "../../src/data/rhythms.json";

it("每条参考节奏都完整且标明来源", () => {
  expect(rows.length).toBeGreaterThan(0);
  expect(new Set(rows.map(row => row.name)).size).toBe(rows.length);
  for (const row of rows) {
    expect(row.steps_ms, row.name).toHaveLength(row.pattern.length);
    expect(Math.min(...row.steps_ms), row.name).toBeGreaterThan(0);
    expect(["高", "中", "低"]).toContain(row.confidence);
    expect(row.note, row.name).toBeTruthy();
    expect(row.sources.length && row.sources.every(url => url.startsWith("https://")), row.name).toBe(true);
  }
});
