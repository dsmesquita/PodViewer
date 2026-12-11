import { expect, it } from "vitest";
import { validateWorkspace } from "./validate";
import { sample } from "./sample";
import { today } from "./model";
it("accepts a full workspace and rejects malformed IPC input", () => {
  expect(validateWorkspace(sample()).version).toBe(4);
  for (const value of [
    null,
    {},
    { ...sample(), roster: [{ id: 3 }] },
    { ...sample(), levels: { person: { skill: 9 } } },
    { ...sample(), overrides: { pod: { start: "2026-02-30" } } },
    { ...sample(), overrides: { pod: { tags: ["SQL", 4] } } },
    { ...sample(), nextFeatures: [{ id: "x" }] },
    { ...sample(), inProgress: [sample().pods[0].feature] },
  ])
    expect(() => validateWorkspace(value)).toThrow();
});
it("accepts local pod tags, Next Features and In Progress work", () => {
  const story = sample().pods[0].workItems[1];
  const w = {
    ...sample(),
    overrides: { "0": { tags: ["TypeScript"] } },
    nextFeatures: [sample().pods[0].feature],
    inProgress: [story],
  };
  const next = validateWorkspace(w);
  expect(next.overrides["0"].tags).toEqual(["TypeScript"]);
  expect(next.inProgress?.[0].children).toHaveLength(1);
});
it("migrates v1 while retaining skills and local roster IDs", () => {
  const old: any = sample();
  old.version = 1;
  delete old.areaPaths;
  delete old.baseItems;
  delete old.taskTemplates;
  delete old.manualIds;
  const next = validateWorkspace(old);
  expect(next.version).toBe(4);
  expect(next.roster[0].id).toBe(old.roster[0].id);
  expect(next.levels).toEqual(old.levels);
  expect(next.taskTemplates[0].prefixes).toEqual(["BUILD", "VAL"]);
});
it("migrates persisted v2 story collections without changing pod identity", () => {
  const old: any = sample();
  old.version = 2;
  old.pods = old.pods.map((p: any) => {
    const { workItems, ...rest } = p;
    return { ...rest, stories: workItems };
  });
  const next = validateWorkspace(old);
  expect(next.version).toBe(4);
  expect(next.pods[0].workItems.map((i) => i.id)).toEqual(
    old.pods[0].stories.map((i: any) => i.id),
  );
  expect(next.pods[0].id).toBe(old.pods[0].id);
});
it("drops v3 seeded starts that lie in the future and keeps the rest", () => {
  const later = new Date(Date.parse(today()) + 5 * 86400000)
    .toISOString()
    .slice(0, 10);
  const old: any = {
    ...sample(),
    version: 3,
    overrides: {
      seeded: { start: later, name: "Kept" },
      edited: { start: "2026-11-16" },
    },
  };
  const next = validateWorkspace(old);
  expect(next.version).toBe(4);
  expect(next.overrides.seeded).toEqual({ name: "Kept" });
  expect(next.overrides.edited.start).toBe("2026-11-16");
});
