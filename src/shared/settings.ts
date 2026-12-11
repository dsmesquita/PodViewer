import type { Person, Workspace } from "./model";

/**
 * Shareable settings: configuration a teammate on the same board can reuse. Built from an
 * allow-list, so tokens, authentication, ratings and local planning data can never be
 * included, and read back the same way, so anything else in a file is ignored.
 */
export const settingsFormat = "pod-viewer-settings";

export type SettingsSection =
  "connection" | "scope" | "fields" | "templates" | "team" | "skills";

export const settingsSections: { id: SettingsSection; label: string }[] = [
  { id: "connection", label: "Connection (board URL)" },
  { id: "scope", label: "Scope (Area Paths, Base lane, CM Pod owners)" },
  { id: "fields", label: "Field mapping" },
  { id: "templates", label: "Task templates" },
  { id: "team", label: "Team members" },
  { id: "skills", label: "Skills catalog" },
];

export interface SharedMember {
  name: string;
  account?: string;
  tfsId?: string;
}

export interface SharedSettings {
  connection?: { boardUrl: string };
  scope?: {
    areaPaths: string[];
    baseLane: string;
    owners: string[];
    ownerInitialized: boolean;
  };
  fields?: { members: string[]; planned: string };
  templates?: { name: string; prefixes: string[] }[];
  team?: SharedMember[];
  skills?: string[];
}

export interface SettingsFile {
  format: typeof settingsFormat;
  version: 1;
  exportedAt: string;
  settings: SharedSettings;
}

/** The shareable part of the workspace. Never reads anything outside this list. */
export function settingsOf(w: Workspace, at = new Date()): SettingsFile {
  return {
    format: settingsFormat,
    version: 1,
    exportedAt: at.toISOString(),
    settings: {
      connection: { boardUrl: w.boardUrl },
      scope: {
        areaPaths: [...w.areaPaths],
        baseLane: w.baseLane,
        owners: [...w.owners],
        ownerInitialized: w.ownerInitialized,
      },
      fields: { members: [...w.fields.members], planned: w.fields.planned },
      templates: w.taskTemplates.map((t) => ({
        name: t.name,
        prefixes: [...t.prefixes],
      })),
      team: w.roster.map((m) => ({
        name: m.name,
        ...(m.account ? { account: m.account } : {}),
        ...(m.tfsId ? { tfsId: m.tfsId } : {}),
      })),
      skills: [...w.skills],
    },
  };
}

const invalid = (why: string): never => {
  throw Error(`This is not a valid Pod Viewer settings file: ${why}.`);
};
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown, what: string, max = 400): string => {
  if (typeof v !== "string" || v.length > max) invalid(what);
  return (v as string).trim();
};
const optionalText = (v: unknown, what: string) =>
  v === undefined || v === null || v === ""
    ? undefined
    : text(v, what) || undefined;
const list = <T>(
  v: unknown,
  what: string,
  each: (x: unknown) => T,
  max = 500,
): T[] => {
  if (!Array.isArray(v) || v.length > max) invalid(what);
  return (v as unknown[]).map(each);
};
const texts = (v: unknown, what: string) =>
  list(v, what, (x) => text(x, what)).filter(Boolean);

/** Copies only known, well-formed settings; throws a readable message otherwise. */
export function validateSettings(value: unknown): SettingsFile {
  if (!record(value) || value.format !== settingsFormat)
    invalid("it was not exported by Pod Viewer");
  const file = value as Record<string, unknown>;
  if (file.version !== 1) invalid("it uses an unsupported version");
  if (!record(file.settings)) invalid("it has no settings");
  const raw = file.settings as Record<string, unknown>;
  const settings: SharedSettings = {};
  if (raw.connection !== undefined) {
    if (!record(raw.connection)) invalid("the connection section is malformed");
    const url = text(
      (raw.connection as Record<string, unknown>).boardUrl,
      "the board URL",
      2000,
    );
    if (url) {
      let protocol = "";
      try {
        protocol = new URL(url).protocol;
      } catch {
        invalid("the board URL");
      }
      if (!["http:", "https:"].includes(protocol)) invalid("the board URL");
    }
    settings.connection = { boardUrl: url };
  }
  if (raw.scope !== undefined) {
    if (!record(raw.scope)) invalid("the scope section is malformed");
    const s = raw.scope as Record<string, unknown>;
    if (typeof s.ownerInitialized !== "boolean") invalid("the owner filter");
    settings.scope = {
      areaPaths: texts(s.areaPaths, "the Area Paths"),
      baseLane: text(s.baseLane, "the Base lane"),
      owners: texts(s.owners, "the CM Pod owners"),
      ownerInitialized: s.ownerInitialized as boolean,
    };
  }
  if (raw.fields !== undefined) {
    if (!record(raw.fields)) invalid("the field mapping is malformed");
    const f = raw.fields as Record<string, unknown>;
    settings.fields = {
      members: texts(f.members, "the member fields"),
      planned: text(f.planned, "the planned date field"),
    };
  }
  if (raw.templates !== undefined)
    settings.templates = list(raw.templates, "the task templates", (t) => {
      if (!record(t)) invalid("a task template");
      const template = t as Record<string, unknown>;
      const name = text(template.name, "a task template name");
      if (!name) invalid("a task template name");
      return { name, prefixes: texts(template.prefixes, "a template prefix") };
    });
  if (raw.team !== undefined)
    settings.team = list(
      raw.team,
      "the team members",
      (m) => {
        if (!record(m)) invalid("a team member");
        const member = m as Record<string, unknown>;
        const name = text(member.name, "a team member name");
        if (!name) invalid("a team member name");
        return {
          name,
          account: optionalText(member.account, "a TFS account"),
          tfsId: optionalText(member.tfsId, "a TFS identity"),
        };
      },
      2000,
    );
  if (raw.skills !== undefined) settings.skills = texts(raw.skills, "a skill");
  if (!Object.keys(settings).length) invalid("it contains no settings");
  return {
    format: settingsFormat,
    version: 1,
    exportedAt: typeof file.exportedAt === "string" ? file.exportedAt : "",
    settings,
  };
}

const same = (a?: string, b?: string) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** The roster entry an imported member updates: same TFS identity or account, else same name when neither has one. */
function matchMember(roster: Person[], m: SharedMember, taken: Set<string>) {
  const free = roster.filter((r) => !taken.has(r.id));
  return (
    free.find(
      (r) =>
        same(r.tfsId, m.tfsId) ||
        same(r.account, m.account) ||
        same(r.id, m.tfsId),
    ) ??
    (!m.account && !m.tfsId
      ? free.find((r) => !r.account && !r.tfsId && same(r.name, m.name))
      : undefined)
  );
}

export interface SectionPreview {
  id: SettingsSection;
  label: string;
  /** False when the file does not contain this section. */
  available: boolean;
  summary: string;
}

export interface SettingsPreview {
  sections: SectionPreview[];
  boardChanged: boolean;
  areasChanged: boolean;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const sameList = (a: string[], b: string[]) =>
  a.length === b.length &&
  a.every((x) => b.some((y) => same(x, y) || (!x && !y)));

/** What importing each section would do, for the preview dialog. */
export function previewSettings(
  w: Workspace,
  file: SettingsFile,
): SettingsPreview {
  const s = file.settings;
  const boardChanged =
    !!s.connection && s.connection.boardUrl.trim() !== w.boardUrl.trim();
  const areasChanged = !!s.scope && !sameList(s.scope.areaPaths, w.areaPaths);
  const summary = (id: SettingsSection): string => {
    switch (id) {
      case "connection":
        return boardChanged
          ? `Board: ${s.connection!.boardUrl || "none"}`
          : "Same board as this PC";
      case "scope":
        return `${plural(s.scope!.areaPaths.length, "Area Path")} · Base lane ${s.scope!.baseLane ? "set" : "auto-detected"} · ${s.scope!.owners.length ? plural(s.scope!.owners.length, "CM Pod owner") : "all CM Pod owners"}`;
      case "fields":
        return `${plural(s.fields!.members.length, "member field")} · planned date ${s.fields!.planned ? "mapped" : "auto-detected"}`;
      case "templates": {
        const updated = s.templates!.filter((t) =>
          w.taskTemplates.some((x) => same(x.name, t.name)),
        ).length;
        return `${s.templates!.length - updated} new, ${updated} updated`;
      }
      case "team": {
        const taken = new Set<string>();
        let matched = 0;
        for (const m of s.team!) {
          const found = matchMember(w.roster, m, taken);
          if (found) {
            taken.add(found.id);
            matched++;
          }
        }
        return `${s.team!.length - matched} new, ${matched} matched to existing members`;
      }
      case "skills": {
        const known = s.skills!.filter((x) =>
          w.skills.some((y) => same(x, y)),
        ).length;
        return `${s.skills!.length - known} new, ${known} already in the catalog`;
      }
    }
  };
  return {
    boardChanged,
    areasChanged,
    sections: settingsSections.map(({ id, label }) => {
      const available = s[id] !== undefined;
      return {
        id,
        label,
        available,
        summary: available ? summary(id) : "Not in this file",
      };
    }),
  };
}

/**
 * Applies the chosen sections. Values replace local ones; lists merge and never delete:
 * matched team members keep their local ID (so ratings and pod changes stay attached).
 */
export function applySettings(
  w: Workspace,
  file: SettingsFile,
  sections: SettingsSection[],
  newId: () => string = () => globalThis.crypto.randomUUID(),
): Workspace {
  const s = file.settings;
  const pick = (id: SettingsSection) => sections.includes(id) && !!s[id];
  let next = { ...w };
  if (pick("connection")) next.boardUrl = s.connection!.boardUrl;
  if (pick("scope"))
    next = {
      ...next,
      areaPaths: [...s.scope!.areaPaths],
      areasInitialized: s.scope!.areaPaths.length
        ? true
        : next.areasInitialized,
      baseLane: s.scope!.baseLane,
      owners: [...s.scope!.owners],
      ownerInitialized: s.scope!.ownerInitialized,
    };
  if (pick("fields"))
    next.fields = {
      members: [...s.fields!.members],
      planned: s.fields!.planned,
    };
  if (pick("templates")) {
    const templates = [...next.taskTemplates];
    for (const t of s.templates!) {
      const index = templates.findIndex((x) => same(x.name, t.name));
      const copy = { name: t.name, prefixes: [...t.prefixes] };
      if (index >= 0) templates[index] = copy;
      else templates.push(copy);
    }
    next.taskTemplates = templates;
  }
  if (pick("team")) {
    const roster = [...next.roster];
    const taken = new Set<string>();
    for (const m of s.team!) {
      const found = matchMember(roster, m, taken);
      if (found) {
        taken.add(found.id);
        roster[roster.indexOf(found)] = {
          ...found,
          name: m.name,
          account: m.account ?? found.account,
          tfsId: m.tfsId ?? found.tfsId,
        };
      } else {
        const id = newId();
        taken.add(id);
        roster.push({ id, name: m.name, account: m.account, tfsId: m.tfsId });
      }
    }
    next.roster = roster;
  }
  if (pick("skills"))
    next.skills = [
      ...next.skills,
      ...s.skills!.filter(
        (skill, i, all) =>
          !next.skills.some((x) => same(x, skill)) &&
          all.findIndex((x) => same(x, skill)) === i,
      ),
    ];
  return next;
}
