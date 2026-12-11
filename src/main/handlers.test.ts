import { describe, expect, it } from "vitest";
import { sample } from "../shared/sample";
import { settingsOf } from "../shared/settings";
import type { Backend } from "./backend";
import { createHandlers, type SettingsFiles } from "./handlers";
import type { JsonStore } from "./storage";

const store: JsonStore = { read: async () => undefined, write: async () => {} };
const backend = { kind: "tfs" } as Backend;
const setup = (files?: SettingsFiles) => {
  const saved: string[] = [];
  const state = {
    workspace: sample(),
    connection: {
      mode: "pat" as const,
      cipher: "ENCRYPTED-PAT",
      version: "7.0",
    },
  };
  const handlers = createHandlers({
    state,
    store,
    backend,
    encryptPat: () => "x",
    files: files ?? {
      save: async (_, text) => {
        saved.push(text);
        return "C:\\settings.json";
      },
      open: async () => null,
    },
  });
  return { handlers, saved };
};

describe("settings files", () => {
  it("exports settings without the token or authentication", async () => {
    const { handlers, saved } = setup();
    expect(await handlers.exportSettings()).toEqual({
      ok: true,
      value: "C:\\settings.json",
    });
    expect(saved[0]).not.toMatch(/ENCRYPTED-PAT|cipher|"mode"|"pat"/);
    expect(JSON.parse(saved[0]).settings.team).toHaveLength(6);
  });
  it("passes cancellation through as null", async () => {
    const { handlers } = setup({
      save: async () => null,
      open: async () => null,
    });
    expect(await handlers.exportSettings()).toEqual({ ok: true, value: null });
    expect(await handlers.readSettings()).toEqual({ ok: true, value: null });
  });
  it("validates what it reads", async () => {
    const read = (text: string) =>
      setup({
        save: async () => null,
        open: async () => text,
      }).handlers.readSettings();
    const good = { ...settingsOf(sample()), pat: "injected" };
    const ok = (await read(JSON.stringify(good))) as {
      ok: true;
      value: object;
    };
    expect(ok.ok).toBe(true);
    expect(JSON.stringify(ok.value)).not.toContain("injected");
    expect(await read("not json")).toEqual({
      ok: false,
      message: "This file is not valid JSON.",
    });
    expect(await read('{"format":"other"}')).toMatchObject({ ok: false });
    expect(await read(" ".repeat(1_000_001))).toMatchObject({
      ok: false,
      message: expect.stringMatching(/too large/),
    });
  });
  it("reports that the browser preview cannot use files", async () => {
    const handlers = createHandlers({
      state: {
        workspace: sample(),
        connection: { mode: "windows", cipher: "", version: "" },
      },
      store,
      backend,
      encryptPat: () => "x",
    });
    expect(await handlers.exportSettings()).toMatchObject({
      ok: false,
      message: expect.stringMatching(/desktop app/),
    });
  });
});
