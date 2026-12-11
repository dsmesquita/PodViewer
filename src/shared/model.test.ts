import { describe, it, expect } from "vitest";
import {
  assignedMember,
  assignments,
  baseInProgress,
  baseWorkByMember,
  conflicts,
  dateOf,
  edit,
  emptyWorkspace,
  hiddenWithWarnings,
  move,
  podPhase,
  podTags,
  range,
  reconcile,
  removeSkill,
  reservations,
  today,
  visible,
  available,
  inAreas,
  isDone,
  pendingClosure,
  podName,
  stateCategory,
} from "./model";
import { sample } from "./sample";
const shift = (days: number) =>
  new Date(Date.parse(today()) + days * 86400000).toISOString().slice(0, 10);
describe("pod planning", () => {
  it("does not broaden an unresolved owner filter", () => {
    const w = sample();
    w.ownerInitialized = false;
    expect(visible(w)).toHaveLength(0);
  });
  it("preserves unmatched members during a move", () => {
    const w = sample();
    w.pods[1].members.push({ id: "external", name: "External" });
    const next = move(w, "0", "1");
    expect(next.overrides["1"].members).toContain("external");
  });

  it("uses CM creation dates instead of a hard-coded first-import start", () => {
    let w = reconcile(emptyWorkspace(), sample().pods);
    expect(w.overrides["0"]?.start).toBeUndefined();
    w = reconcile(w, [
      ...w.pods,
      { ...w.pods[0], id: "new", created: "2026-12-01" },
    ]);
    expect(w.overrides.new?.start).toBeUndefined();
    expect(w.pods.find((p) => p.id === "new")?.created).toBe("2026-12-01");
  });
  it("preserves local edits and flags missing pods", () => {
    let w = sample();
    w = edit(w, "0", { name: "Local", members: [] });
    w = reconcile(w, w.pods.slice(1));
    expect(w.overrides["0"].name).toBe("Local");
    expect(w.pods.find((p) => p.id === "0")?.missing).toBe(true);
  });
  it("filters owners without changing Base or assignments", () => {
    const w = sample();
    w.owners = ["someone"];
    expect(visible(w)).toHaveLength(0);
    expect(assignments(w, w.roster[0])).toHaveLength(1);
  });
  it("moves people out of all previous pods and records membership changes", () => {
    const w = move(sample(), "0", "1");
    expect(assignments(w, w.roster[0]).map((p) => p.id)).toEqual(["1"]);
    expect(w.history.length).toBeGreaterThan(0);
  });
  it("keeps conflicted imported people occupied", () => {
    const w = sample();
    w.pods[1].members.push(w.roster[0]);
    expect(assignments(w, w.roster[0])).toHaveLength(2);
  });
  it("closure releases members and is hidden unless past is requested", () => {
    const w = edit(sample(), "0", { closed: "2026-11-17" });
    expect(assignments(w, w.roster[0])).toHaveLength(0);
    expect(visible(w)).toHaveLength(2);
    expect(visible(w, { past: true })).toHaveLength(3);
  });
  it("matches roster accounts case insensitively", () => {
    const w = sample();
    w.roster[0].account = "DOMAIN\\user";
    w.pods[0].members = [
      { id: "remote", name: "Test", account: "domain\\USER" },
    ];
    expect(assignments(w, w.roster[0])).toHaveLength(1);
  });
  it("ends the timeline fourteen calendar days in the future", () => {
    expect(range(sample(), sample().pods, "2026-11-17").end).toBe("2026-12-01");
  });
  it("extends the timeline a week past the latest future pod", () => {
    const w = edit(sample(), "2", {
      start: "2027-01-10",
      expected: "2027-02-01",
    });
    expect(range(w, w.pods, "2026-12-11").end).toBe("2027-02-08");
  });
  it("uses Lisbon calendar dates at UTC and daylight-saving boundaries", () => {
    expect(dateOf("2026-07-01T23:30:00Z")).toBe("2026-07-02");
    expect(dateOf("2026-11-16T23:30:00Z")).toBe("2026-11-16");
    expect(dateOf("invalid")).toBeUndefined();
  });
});
it("retains known assignments when a linked CM Pod is filtered out", () => {
  const w = sample();
  w.pods[0].cm = { ...w.pods[0].feature, id: 22 };
  const fresh = w.pods.map((p) => ({ ...p }));
  fresh[0] = { ...fresh[0], cm: undefined, members: [], owner: undefined };
  const next = reconcile(w, fresh);
  expect(assignments(next, next.roster[0])).toHaveLength(1);
});

describe("pod phases and exclusivity", () => {
  it("treats later starts and not-yet-started New Features as future", () => {
    const w = sample();
    const pod = w.pods[0];
    expect(podPhase(w, pod)).toBe("active");
    expect(podPhase(edit(w, pod.id, { start: shift(5) }), pod)).toBe("future");
    expect(podPhase(edit(w, pod.id, { closed: today() }), pod)).toBe("past");
    const fresh = { ...pod, feature: { ...pod.feature, state: "New" } };
    // New with a past start is already under way.
    expect(podPhase(w, fresh)).toBe("active");
    expect(podPhase(edit(w, pod.id, { start: today() }), fresh)).toBe("future");
    expect(podPhase(w, { ...fresh, created: undefined })).toBe("future");
  });
  it("reserves people for future pods without taking them out of Base", () => {
    const w = edit(sample(), "2", {
      start: shift(10),
      members: ["0", "4"],
    });
    const [ana, , , , ines] = w.roster;
    expect(assignments(w, ana).map((p) => p.id)).toEqual(["0"]);
    expect(reservations(w, ana).map((p) => p.id)).toEqual(["2"]);
    expect(conflicts(w)).toHaveLength(0);
    expect(available(w).map((m) => m.id)).toContain(ines.id);
    // Once the start passes, the overlap is a conflict to resolve with Keep here.
    expect(conflicts(w, shift(11)).map((c) => c.member.id)).toEqual(["0"]);
    expect(available(w, shift(11)).map((m) => m.id)).not.toContain(ines.id);
  });
  it("keeps the active pod when someone is reserved for a future one", () => {
    let w = edit(sample(), "2", { start: shift(10) });
    w = move(w, "0", "2");
    expect(assignments(w, w.roster[0]).map((p) => p.id)).toEqual(["0"]);
    expect(reservations(w, w.roster[0]).map((p) => p.id)).toEqual(["2"]);
    w = move(w, "0", "1");
    expect(assignments(w, w.roster[0]).map((p) => p.id)).toEqual(["1"]);
    expect(reservations(w, w.roster[0]).map((p) => p.id)).toEqual(["2"]);
  });
  it("resolves an imported conflict with a move", () => {
    const w = sample();
    w.pods[1].members.push(w.roster[0]);
    expect(conflicts(w)).toHaveLength(1);
    const next = move(w, "0", "1");
    expect(conflicts(next)).toHaveLength(0);
    expect(assignments(next, next.roster[0]).map((p) => p.id)).toEqual(["1"]);
  });
  it("keeps Base members with a Task in a pod available", () => {
    const w = sample();
    w.pods[0].workItems[1].children = [
      { ...w.pods[0].workItems[1].children![0], assigneeName: "Inês Ferreira" },
    ];
    expect(available(w).map((m) => m.name)).toContain("Inês Ferreira");
  });
  it("hides pods with warnings but keeps their members until closed", () => {
    let w = reconcile(sample(), sample().pods.slice(1));
    expect(visible(w, { past: true, future: true }).map((p) => p.id)).toEqual([
      "1",
      "2",
    ]);
    expect(hiddenWithWarnings(w).map((p) => p.id)).toEqual(["0"]);
    expect(assignments(w, w.roster[0]).map((p) => p.id)).toEqual(["0"]);
    expect(available(w).map((m) => m.id)).not.toContain("0");
    w = edit(w, "0", { closed: today() });
    expect(hiddenWithWarnings(w)).toHaveLength(0);
    expect(available(w).map((m) => m.id)).toContain("0");
  });
  it("shows future pods only on request and never releases anyone", () => {
    const w = edit(sample(), "1", { start: shift(3) });
    expect(visible(w).map((p) => p.id)).toEqual(["0", "2"]);
    expect(visible(w, { future: true }).map((p) => p.id)).toEqual([
      "0",
      "1",
      "2",
    ]);
    expect(reservations(w, w.roster[2]).map((p) => p.id)).toEqual(["1"]);
  });
});

describe("Base in progress", () => {
  const task = (id: number, owner: string, state = "Active") => ({
    id,
    type: "Task",
    title: "Task " + id,
    state,
    assigneeName: owner,
    url: "https://example.com/_workitems/edit/" + id,
  });
  const parent = (
    id: number,
    state: string,
    children: ReturnType<typeof task>[],
  ) => ({
    id,
    type: "User Story",
    title: "Story " + id,
    state,
    areaPath: "Product\\MES",
    url: "https://example.com/_workitems/edit/" + id,
    children,
  });
  // Inês (4) and João (5) are in Base; Ana (0) is in pod 0.
  const workspace = () => {
    const w = sample();
    w.inProgress = [
      parent(1, "Active", [task(11, "Inês Ferreira"), task(12, "Ana Martins")]),
      parent(2, "Proposed", [task(21, "João Sousa")]),
      parent(3, "Active", [task(31, "João Sousa", "Closed")]),
      { ...parent(170001, "Active", [task(41, "João Sousa", "New")]) },
      parent(4, "New", [task(51, "João Sousa"), task(52, "Inês Ferreira")]),
    ];
    return w;
  };
  it("lists Active and New work by the open Tasks of people in Base only", () => {
    const work = baseInProgress(workspace());
    expect(work.map((entry) => entry.item.id)).toEqual([1, 170001, 4]);
    expect(work[0].tasks.map((t) => t.id)).toEqual([11]);
    expect(work[1].tasks.map((t) => t.id)).toEqual([41]);
    expect(work[2].tasks.map((t) => t.id)).toEqual([51, 52]);
  });
  it("groups work by Base member, splitting shared work items", () => {
    const groups = baseWorkByMember(workspace());
    const byName = Object.fromEntries(
      groups.map((g) => [
        g.member.name,
        g.work.map((w) => [w.item.id, w.tasks.map((t) => t.id)]),
      ]),
    );
    // Everyone in Base is listed, in roster order, even without work.
    expect(groups.map((g) => g.member.name)).toEqual([
      "Inês Ferreira",
      "João Sousa",
    ]);
    expect(byName["Inês Ferreira"]).toEqual([
      [1, [11]],
      [4, [52]],
    ]);
    expect(byName["João Sousa"]).toEqual([
      [170001, [41]],
      [4, [51]],
    ]);
    const w = workspace();
    w.inProgress = [];
    expect(baseWorkByMember(w).every((g) => g.work.length === 0)).toBe(true);
    const moved = baseWorkByMember(move(workspace(), "4", "1"));
    expect(moved.map((g) => g.member.name)).toEqual(["João Sousa"]);
  });
  it("labels support work on an open pod", () => {
    const [own, support] = baseInProgress(workspace());
    expect(own.pod).toBeUndefined();
    expect(support.pod?.id).toBe("0");
  });
  it("follows membership: joining an active pod removes someone, a reservation does not", () => {
    let w = move(workspace(), "4", "1");
    expect(baseInProgress(w).map((entry) => entry.item.id)).toEqual([
      170001, 4,
    ]);
    w = edit(workspace(), "2", { start: shift(5), members: ["4"] });
    expect(baseInProgress(w).map((entry) => entry.item.id)).toEqual([
      1, 170001, 4,
    ]);
  });
  it("skips Tasks whose owner cannot be matched to one Team Member", () => {
    const w = workspace();
    w.roster.push({ id: "dup", name: "Inês Ferreira" });
    const work = baseInProgress(w);
    expect(work.map((entry) => entry.item.id)).toEqual([170001, 4]);
    expect(work[1].tasks.map((t) => t.id)).toEqual([51]);
  });
});

describe("pod skill tags", () => {
  it("keeps only catalog skills and drops removed skills from pods", () => {
    let w = edit(sample(), "0", { tags: ["TypeScript", "Unknown"] });
    expect(podTags(w, w.pods[0])).toEqual(["TypeScript"]);
    w = removeSkill(w, "TypeScript");
    expect(w.overrides["0"].tags).toEqual(["Unknown"]);
    expect(podTags(w, w.pods[0])).toEqual([]);
    expect(w.levels["0"]).toEqual({ "MES configuration": 4 });
    expect(w.skills).not.toContain("TypeScript");
  });
});

describe("pod work assignments", () => {
  const task = { ...sample().pods[0].workItems[0], type: "Task" };
  const ana = {
    id: "local-ana",
    name: "Ana Martins",
    tfsId: "ana",
    account: "DOMAIN\\ana",
  };
  const otherAna = {
    id: "other",
    name: "Ana Martins",
    tfsId: "other-ana",
    account: "DOMAIN\\other",
  };

  it("matches a TFS identity or account even when display names are ambiguous", () => {
    expect(
      assignedMember({ ...task, assigneeId: "ANA" }, [ana, otherAna]),
    ).toBe(ana);
    expect(
      assignedMember({ ...task, assignedTo: "domain\\other" }, [ana, otherAna]),
    ).toBe(otherAna);
  });

  it("uses a unique legacy name only in the absence of conflicting identity", () => {
    expect(assignedMember(task, [ana])).toBe(ana);
    expect(assignedMember(task, [ana, otherAna])).toBeUndefined();
    expect(
      assignedMember({ ...task, assigneeId: "someone-else" }, [ana]),
    ).toBeUndefined();
  });
});

describe("presentation helpers", () => {
  it("prefers the local pod name over the lane", () => {
    const w = sample();
    const pod = w.pods[0];
    expect(podName(w, pod)).toBe(pod.lane);
    expect(podName(edit(w, pod.id, { name: "Renamed" }), pod)).toBe("Renamed");
  });
  it("groups TFS states into display categories", () => {
    expect(stateCategory("New")).toBe("proposed");
    expect(stateCategory("Active")).toBe("active");
    expect(stateCategory("Resolved")).toBe("resolved");
    expect(stateCategory("Closed")).toBe("done");
    expect(isDone("Done")).toBe(true);
  });
  it("prompts closure once for finished Features", () => {
    const w = sample();
    w.pods[0].feature.state = "Resolved";
    expect(pendingClosure(w)?.id).toBe(w.pods[0].id);
    expect(pendingClosure(edit(w, w.pods[0].id, { dismissed: true }))).toBe(
      undefined,
    );
    expect(
      pendingClosure(edit(w, w.pods[0].id, { closed: "2026-11-17" })),
    ).toBe(undefined);
  });
  it("lists only unassigned roster members as available", () => {
    const w = sample();
    expect(available(w).map((m) => m.name)).toEqual([
      "Inês Ferreira",
      "João Sousa",
    ]);
  });
});

describe("area paths", () => {
  it("matches a path or its descendants, ignoring case", () => {
    expect(inAreas(["Product"], "product\\MES")).toBe(true);
    expect(inAreas(["Product"], "Product")).toBe(true);
    expect(inAreas(["Product"], "ProductX")).toBe(false);
    expect(inAreas(["Product"], undefined)).toBe(false);
  });
});
