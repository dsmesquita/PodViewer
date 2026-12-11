import { describe, expect, it } from "vitest";
import { edit } from "./model";
import { sample } from "./sample";
import {
  applySettings,
  previewSettings,
  settingsOf,
  settingsSections,
  validateSettings,
  type SettingsFile,
} from "./settings";

const local = () => {
  const w = sample();
  w.boardUrl =
    "https://tfs.example/Products/Product/_boards/board/t/Team/Features";
  w.roster[0].account = "DOMAIN\\ana";
  w.manualIds = [42];
  return edit(w, "0", { name: "Local", tags: ["TypeScript"] });
};
const all = settingsSections.map((s) => s.id);
let ids = 0;
const newId = () => "new-" + ++ids;

describe("settings export", () => {
  it("contains only shareable settings", () => {
    const text = JSON.stringify(settingsOf(local()));
    for (const key of [
      "cipher",
      "pat",
      "token",
      "levels",
      "pods",
      "overrides",
      "history",
      "manualIds",
      "baseItems",
      "inProgress",
      "diagnostics",
    ])
      expect(text).not.toContain(`"${key}"`);
    const file = settingsOf(local());
    expect(file.settings.team?.[0]).toEqual({
      name: "Ana Martins",
      account: "DOMAIN\\ana",
    });
    expect(file.settings.skills).toEqual(local().skills);
  });
  it("round-trips through validation", () => {
    const file = settingsOf(local());
    expect(validateSettings(JSON.parse(JSON.stringify(file)))).toEqual(file);
  });
});

describe("settings validation", () => {
  const valid = () => JSON.parse(JSON.stringify(settingsOf(local())));
  it("drops anything that is not a known setting", () => {
    const file = valid();
    file.pat = "secret-token";
    file.settings.cipher = "abc";
    file.settings.connection.token = "secret-token";
    file.settings.team[0].levels = { SQL: 4 };
    const read = validateSettings(file);
    expect(JSON.stringify(read)).not.toMatch(/secret-token|abc|levels/);
  });
  it("rejects files that are not Pod Viewer settings", () => {
    for (const bad of [
      null,
      [],
      { format: "other", version: 1, settings: {} },
      { ...valid(), version: 2 },
      { ...valid(), settings: {} },
      {
        ...valid(),
        settings: { connection: { boardUrl: "javascript:alert(1)" } },
      },
      { ...valid(), settings: { team: [{ name: 3 }] } },
      { ...valid(), settings: { skills: "SQL" } },
      { ...valid(), settings: { skills: ["x".repeat(500)] } },
    ])
      expect(() => validateSettings(bad)).toThrow(/settings file/);
  });
});

describe("settings import", () => {
  const incoming = (): SettingsFile => ({
    ...settingsOf(local()),
    settings: {
      connection: {
        boardUrl: "https://tfs.example/other/_boards/board/t/X/Features",
      },
      scope: {
        areaPaths: ["Product\\MES"],
        baseLane: "lane-base",
        owners: ["leader"],
        ownerInitialized: true,
      },
      fields: { members: ["Custom.M1"], planned: "Custom.Planned" },
      templates: [
        { name: "build + val", prefixes: ["BUILD", "VAL", "DOC"] },
        { name: "REVIEW", prefixes: ["REVIEW"] },
      ],
      team: [
        { name: "Ana M.", account: "domain\\ANA" },
        { name: "Miguel Costa" },
        { name: "Carla Dias", account: "DOMAIN\\carla" },
      ],
      skills: ["SQL", "typescript", "SQL"],
    },
  });
  it("applies only the chosen sections", () => {
    const before = local();
    const next = applySettings(before, incoming(), ["fields"], newId);
    expect(next.fields).toEqual({
      members: ["Custom.M1"],
      planned: "Custom.Planned",
    });
    expect(next.boardUrl).toBe(before.boardUrl);
    expect(next.roster).toEqual(before.roster);
    expect(next.areaPaths).toEqual(before.areaPaths);
  });
  it("replaces values and merges lists without deleting anything", () => {
    const before = local();
    const next = applySettings(before, incoming(), all, newId);
    expect(next.boardUrl).toContain("/other/");
    expect(next.areaPaths).toEqual(["Product\\MES"]);
    expect(next.owners).toEqual(["leader"]);
    expect(next.taskTemplates).toEqual([
      { name: "build + val", prefixes: ["BUILD", "VAL", "DOC"] },
      { name: "REVIEW", prefixes: ["REVIEW"] },
    ]);
    expect(next.skills).toEqual([...before.skills, "SQL"]);
    // Ana matched by account and Miguel by name keep their IDs; Carla is new.
    expect(next.roster[0]).toMatchObject({
      id: "0",
      name: "Ana M.",
      account: "domain\\ANA",
    });
    expect(next.roster[1]).toMatchObject({ id: "1", name: "Miguel Costa" });
    expect(next.roster).toHaveLength(before.roster.length + 1);
    expect(next.roster.at(-1)).toMatchObject({
      name: "Carla Dias",
      account: "DOMAIN\\carla",
    });
    expect(next.roster.at(-1)?.id).toMatch(/^new-/);
  });
  it("leaves ratings, pods and local planning untouched", () => {
    const before = local();
    const next = applySettings(before, incoming(), all, newId);
    expect(next.levels).toEqual(before.levels);
    expect(next.pods).toEqual(before.pods);
    expect(next.overrides).toEqual(before.overrides);
    expect(next.history).toEqual(before.history);
    expect(next.manualIds).toEqual(before.manualIds);
  });
  it("previews what each section would change", () => {
    const preview = previewSettings(local(), incoming());
    expect(preview.boardChanged).toBe(true);
    expect(preview.areasChanged).toBe(true);
    const summary = Object.fromEntries(
      preview.sections.map((s) => [s.id, s.summary]),
    );
    expect(summary.team).toBe("1 new, 2 matched to existing members");
    expect(summary.templates).toBe("1 new, 1 updated");
    expect(summary.skills).toBe("2 new, 1 already in the catalog");
    const partial = { ...incoming(), settings: { skills: ["SQL"] } };
    expect(
      previewSettings(local(), partial).sections.filter((s) => s.available),
    ).toHaveLength(1);
    const same = settingsOf(local());
    expect(previewSettings(local(), same).boardChanged).toBe(false);
    expect(previewSettings(local(), same).areasChanged).toBe(false);
  });
});
