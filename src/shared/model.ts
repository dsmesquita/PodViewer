export interface Person {
  id: string;
  name: string;
  account?: string;
  tfsId?: string;
}
export interface Item {
  assigneeName?: string;
  assigneeId?: string;
  parentId?: number;
  type?: string;
  areaPath?: string;
  iterationPath?: string;
  assignedTo?: string;
  tags?: string;
  children?: Item[];
  id: number;
  title: string;
  state: string;
  url: string;
  column?: string;
}
export interface Pod {
  id: string;
  laneId: string;
  lane: string;
  feature: Item;
  cm?: Item;
  owner?: Person;
  members: Person[];
  created?: string;
  expected?: string;
  workItems: Item[];
  missing?: boolean;
}
export interface Override {
  name?: string;
  start?: string;
  expected?: string;
  members?: string[];
  closed?: string;
  dismissed?: boolean;
  /** Local skill tags from the skills catalog; never written to TFS. */
  tags?: string[];
}
export interface Workspace {
  version: 4;
  areasInitialized?: boolean;
  areaPaths: string[];
  manualIds: number[];
  /** BaseReady Features, User Stories and Bugs, plus items pinned by ID. */
  baseItems: Item[];
  /** PodReady Features: candidates for the next pods. */
  nextFeatures?: Item[];
  /** Active work items with their open child Tasks owned by roster members (read on refresh). */
  inProgress?: Item[];
  taskTemplates: { name: string; prefixes: string[] }[];
  boardUrl: string;
  baseLane: string;
  owners: string[];
  ownerInitialized: boolean;
  pods: Pod[];
  roster: Person[];
  overrides: Record<string, Override>;
  skills: string[];
  levels: Record<string, Record<string, number>>;
  history: { at: string; podId: string; members: string[] }[];
  refreshed?: string;
  diagnostics: string[];
  fields: { members: string[]; planned: string };
  availableFields: { name: string; referenceName: string }[];
  lanes: { id: string; name: string }[];
}
export const emptyWorkspace = (): Workspace => ({
  version: 4,
  areaPaths: [],
  manualIds: [],
  baseItems: [],
  taskTemplates: [{ name: "BUILD + VAL", prefixes: ["BUILD", "VAL"] }],
  boardUrl: "",
  baseLane: "",
  owners: [],
  ownerInitialized: false,
  pods: [],
  roster: [],
  overrides: {},
  skills: [],
  levels: {},
  history: [],
  diagnostics: [],
  fields: { members: [], planned: "" },
  availableFields: [],
  lanes: [],
});
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export function dateOf(value: unknown): string | undefined {
  if (typeof value !== "string" || !value) return;
  const d = new Date(value);
  if (isNaN(d.getTime())) return;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
export function same(a: Person, b: Person): boolean {
  return (
    a.id === b.id ||
    a.tfsId === b.id ||
    b.tfsId === a.id ||
    !!(
      a.account &&
      b.account &&
      a.account.toLowerCase() === b.account.toLowerCase()
    )
  );
}
export function members(w: Workspace, p: Pod): Person[] {
  const ids = w.overrides[p.id]?.members;
  return ids === undefined
    ? p.members
    : ids
        .map(
          (id) =>
            w.roster.find((m) => m.id === id) ||
            w.pods.flatMap((p) => p.members).find((m) => m.id === id),
        )
        .filter((x): x is Person => !!x);
}
/** The local start date, otherwise the CM POD creation date. */
export const podStart = (w: Workspace, p: Pod): string | undefined =>
  w.overrides[p.id]?.start || p.created;

export type PodPhase = "past" | "active" | "future";

/**
 * Past: closed locally. Future: starts after today, or its Feature is New and its
 * start is not already past. Everything else is active, including pods missing from the board.
 */
export function podPhase(w: Workspace, p: Pod, now = today()): PodPhase {
  if (w.overrides[p.id]?.closed) return "past";
  const start = podStart(w, p);
  if (start && start > now) return "future";
  if (/^new$/i.test(p.feature.state) && !(start && start < now))
    return "future";
  return "active";
}

/** Active pods the person belongs to. More than one is a conflict. */
export function assignments(w: Workspace, m: Person, now = today()): Pod[] {
  return w.pods.filter(
    (p) =>
      podPhase(w, p, now) === "active" && members(w, p).some((x) => same(x, m)),
  );
}

/** Future pods holding the person; a reservation never takes them out of Base. */
export function reservations(w: Workspace, m: Person, now = today()): Pod[] {
  return w.pods.filter(
    (p) =>
      podPhase(w, p, now) === "future" && members(w, p).some((x) => same(x, m)),
  );
}

/** Roster members in more than one active pod. */
export const conflicts = (w: Workspace, now = today()) =>
  w.roster
    .map((member) => ({ member, pods: assignments(w, member, now) }))
    .filter(({ pods }) => pods.length > 1);

/** Problems that hide an open pod from the dashboards until it is resolved or closed. */
export function podWarnings(_w: Workspace, p: Pod): string[] {
  return p.missing ? ["Missing from the current board"] : [];
}

/** True when the area path equals or descends from any selected path (case-insensitive). */
export function inAreas(paths: string[], areaPath?: string): boolean {
  const area = areaPath?.toLowerCase();
  return (
    !!area &&
    paths.some(
      (a) =>
        area === a.toLowerCase() || area.startsWith(a.toLowerCase() + "\\"),
    )
  );
}

/** Pods within the Area Path and owner filters, whatever their phase. */
function scoped(w: Workspace): Pod[] {
  if (!w.ownerInitialized) return [];
  return w.pods.filter(
    (p) =>
      (!w.areasInitialized || inAreas(w.areaPaths, p.feature.areaPath)) &&
      (!w.owners.length || (!!p.owner && w.owners.includes(p.owner.id))),
  );
}

export interface VisibleOptions {
  past?: boolean;
  future?: boolean;
}

/**
 * Dashboard pods: active ones, plus past or future ones on request. Open pods with
 * warnings are hidden (see `hiddenWithWarnings`). Filters never change assignments.
 */
export function visible(
  w: Workspace,
  { past = false, future = false }: VisibleOptions = {},
  now = today(),
): Pod[] {
  return scoped(w).filter((p) => {
    const phase = podPhase(w, p, now);
    if (phase === "past") return past;
    if (podWarnings(w, p).length) return false;
    return phase === "active" || future;
  });
}

/** Open pods hidden from the dashboards because of warnings; they keep their members. */
export const hiddenWithWarnings = (w: Workspace, now = today()): Pod[] =>
  scoped(w).filter(
    (p) => podPhase(w, p, now) !== "past" && podWarnings(w, p).length > 0,
  );

/** The pod's local skill tags that still exist in the skills catalog. */
export const podTags = (w: Workspace, p: Pod): string[] =>
  (w.overrides[p.id]?.tags ?? []).filter((tag) => w.skills.includes(tag));

/** Removes a skill from the catalog, every member rating and every pod's tags. */
export function removeSkill(w: Workspace, skill: string): Workspace {
  return {
    ...w,
    skills: w.skills.filter((entry) => entry !== skill),
    levels: Object.fromEntries(
      Object.entries(w.levels).map(([personId, ratings]) => [
        personId,
        Object.fromEntries(
          Object.entries(ratings).filter(([entry]) => entry !== skill),
        ),
      ]),
    ),
    overrides: Object.fromEntries(
      Object.entries(w.overrides).map(([id, o]) => [
        id,
        o.tags ? { ...o, tags: o.tags.filter((tag) => tag !== skill) } : o,
      ]),
    ),
  };
}
export function reconcile(w: Workspace, fresh: Pod[]): Workspace {
  fresh = fresh.map((p) => {
    const old = w.pods.find((x) => x.id === p.id);
    return !p.cm && old?.cm ? { ...p, members: old.members } : p;
  });
  const overrides = { ...w.overrides };
  const history = [...w.history];
  for (const p of fresh) {
    const old = w.pods.find((x) => x.id === p.id);
    if (
      old &&
      !/^(resolved|closed)$/i.test(old.feature.state) &&
      /^(resolved|closed)$/i.test(p.feature.state)
    )
      overrides[p.id] = { ...overrides[p.id], dismissed: false };
    if (!old || JSON.stringify(old.members) !== JSON.stringify(p.members))
      history.push({
        at: new Date().toISOString(),
        podId: p.id,
        members: p.members.map((m) => m.id),
      });
  }
  const pods = [
    ...fresh.map((p) =>
      w.overrides[p.id]?.closed
        ? w.pods.find((old) => old.id === p.id) || p
        : p,
    ),
    ...w.pods
      .filter((p) => !fresh.some((n) => n.id === p.id))
      .map((p) => ({ ...p, missing: true })),
  ];
  let owners = w.owners;
  let ownerInitialized = w.ownerInitialized;
  if (!ownerInitialized) {
    const found = [
      ...new Map(
        fresh
          .filter((p) => p.owner?.name === "Renato Ribeiro")
          .map((p) => [p.owner!.id, p.owner!]),
      ).values(),
    ];
    if (found.length === 1) {
      owners = [found[0].id];
      ownerInitialized = true;
    }
  }
  return {
    ...w,
    pods,
    overrides,
    history,
    owners,
    ownerInitialized,
    refreshed: new Date().toISOString(),
  };
}
export function edit(
  w: Workspace,
  id: string,
  patch: Partial<Override>,
): Workspace {
  return {
    ...w,
    overrides: { ...w.overrides, [id]: { ...w.overrides[id], ...patch } },
    history:
      patch.members || patch.closed
        ? [
            ...w.history,
            {
              at: new Date().toISOString(),
              podId: id,
              members: patch.closed ? [] : patch.members!,
            },
          ]
        : w.history,
  };
}
/**
 * Adds the person to the pod. Joining an active pod removes them from every other active
 * pod; joining a future pod only reserves them and leaves their current pod untouched.
 */
export function move(w: Workspace, personId: string, podId: string): Workspace {
  let next = w;
  const person = w.roster.find((m) => m.id === personId);
  const target = w.pods.find((p) => p.id === podId);
  if (!person || !target) return w;
  if (podPhase(w, target) !== "future")
    for (const p of assignments(w, person))
      if (p.id !== podId)
        next = edit(next, p.id, {
          members: members(next, p)
            .filter((m) => !same(m, person))
            .map((m) => w.roster.find((r) => same(r, m))?.id || m.id)
            .filter((id): id is string => !!id),
        });
  return edit(next, podId, {
    members: [
      ...new Set([
        ...members(next, target)
          .map((m) => w.roster.find((r) => same(r, m))?.id || m.id)
          .filter((id): id is string => !!id),
        personId,
      ]),
    ],
  });
}
const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
/** Timeline span: earliest start to two weeks ahead, extended past the latest future pod. */
export function range(
  w: Workspace,
  pods: Pod[],
  now = today(),
): { start: string; end: string; days: number } {
  const start =
    pods
      .map((p) => podStart(w, p))
      .filter((x): x is string => !!x)
      .sort()[0] || now;
  const planned = pods
    .filter((p) => podPhase(w, p, now) === "future")
    .map((p) => w.overrides[p.id]?.expected || p.expected || podStart(w, p))
    .filter((x): x is string => !!x && x > now)
    .sort()
    .pop();
  const twoWeeks = addDays(now, 14);
  const end =
    planned && addDays(planned, 7) > twoWeeks ? addDays(planned, 7) : twoWeeks;
  const first = start < now ? start : now;
  return {
    start: first,
    end,
    days: Math.round((Date.parse(end) - Date.parse(first)) / 86400000) + 1,
  };
}

/** The local pod name if one was set, otherwise the board lane. */
export const podName = (w: Workspace, p: Pod): string =>
  w.overrides[p.id]?.name || p.lane;

export type StateCategory = "proposed" | "active" | "resolved" | "done";

export function stateCategory(state: string): StateCategory {
  if (/^(closed|done|removed)$/i.test(state)) return "done";
  if (/^resolved$/i.test(state)) return "resolved";
  if (/^(new|proposed|ready|to do|approved)$/i.test(state)) return "proposed";
  return "active";
}

export const isDone = (state: string) => stateCategory(state) === "done";

/** True once TFS marks the Feature finished; the pod then awaits a local closure. */
export const isFeatureFinished = (p: Pod) =>
  /^(resolved|closed)$/i.test(p.feature.state);

/** The first visible pod whose Feature finished and whose closure was neither recorded nor dismissed. */
export function pendingClosure(w: Workspace): Pod | undefined {
  return visible(w, { future: true }).find(
    (p) =>
      isFeatureFinished(p) &&
      !w.overrides[p.id]?.closed &&
      !w.overrides[p.id]?.dismissed,
  );
}

/** Roster members without an active pod; people only reserved for future pods stay in Base. */
export const available = (w: Workspace, now = today()): Person[] =>
  w.roster.filter((m) => !assignments(w, m, now).length);

/** The open pod (not closed) whose Feature, Feature children or work items include the item. */
export function coveringPod(w: Workspace, i: Item): Pod | undefined {
  return w.pods.find(
    (p) =>
      !w.overrides[p.id]?.closed &&
      (p.feature.id === i.id ||
        p.feature.id === i.parentId ||
        p.workItems.some((s) => s.id === i.id || s.id === i.parentId)),
  );
}

export interface BaseWork {
  item: Item;
  /** Open Tasks under the item owned by people currently in Base. */
  tasks: Item[];
  /** Set when the item belongs to an open pod: the Base member is giving support. */
  pod?: Pod;
}

/** States of a parent work item that In Progress shows: started or about to start. */
export const isInProgressState = (state: string) =>
  /^(active|new)$/i.test(state);

/** Task states that count as open work. */
export const isOpenTask = (state: string) =>
  !/^(closed|done|removed|resolved)$/i.test(state);

/**
 * Active or New work items that people in Base are working on, judged by Task ownership.
 * Recomputed from the latest refresh whenever membership changes.
 */
export function baseInProgress(w: Workspace, now = today()): BaseWork[] {
  const base = available(w, now);
  return (w.inProgress ?? []).flatMap((item) => {
    if (!isInProgressState(item.state) || !inAreas(w.areaPaths, item.areaPath))
      return [];
    const tasks = (item.children ?? []).filter((task) => {
      if (!isOpenTask(task.state)) return false;
      const owner = assignedMember(task, w.roster);
      return !!owner && base.some((m) => m.id === owner.id);
    });
    return tasks.length ? [{ item, tasks, pod: coveringPod(w, item) }] : [];
  });
}

export interface MemberWork {
  member: Person;
  /** Work items with only this member's open Tasks; empty when they have none. */
  work: BaseWork[];
}

/** In Progress grouped by Base member, in roster order; everyone in Base is listed. */
export function baseWorkByMember(w: Workspace, now = today()): MemberWork[] {
  const work = baseInProgress(w, now);
  return available(w, now).map((member) => ({
    member,
    work: work.flatMap((entry) => {
      const tasks = entry.tasks.filter(
        (task) => assignedMember(task, w.roster)?.id === member.id,
      );
      return tasks.length ? [{ ...entry, tasks }] : [];
    }),
  }));
}

export function assignedMember(
  item: Item,
  roster: Person[],
): Person | undefined {
  const normalize = (value?: string) =>
    value?.trim().toLowerCase() || undefined;
  const account = normalize(item.assignedTo);
  const name = normalize(item.assigneeName);
  const id = normalize(item.assigneeId);
  const memberId = (member: Person) => normalize(member.tfsId ?? member.id);
  const exact = roster.filter(
    (member) =>
      (id && id === memberId(member)) ||
      (account && account === normalize(member.account)),
  );
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  if (!name) return;
  const named = roster.filter((member) => normalize(member.name) === name);
  if (named.length !== 1) return;
  const [member] = named;
  const knownId = normalize(member.tfsId);
  const knownAccount = normalize(member.account);
  if (
    (id && knownId && id !== knownId) ||
    (account && account !== name && knownAccount && account !== knownAccount)
  )
    return;
  return member;
}
