import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyWorkspace } from "../shared/model";
const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));
vi.mock("electron", () => ({
  net: { fetch: fetchMock },
  session: { defaultSession: { allowNTLMCredentialsForDomains: vi.fn() } },
}));
import { fetchBoard } from "./tfs";
const feature = {
  id: 10,
  fields: {
    "System.AreaPath": "Product\\Domain",
    "System.Title": "Production",
    "System.State": "New",
    "System.WorkItemType": "Feature",
    "WEF.Row": "Pod1",
    "WEF.Column": "Ready",
  },
  relations: [
    { rel: "System.LinkTypes.Related", url: "https://tfs/20" },
    { rel: "System.LinkTypes.Hierarchy-Forward", url: "https://tfs/30" },
  ],
};
const tagged = (id: number, type: string, tags: string) => ({
  id,
  fields: {
    "System.AreaPath": "Product\\Domain",
    "System.Title": `${type} ${id}`,
    "System.State": "Active",
    "System.WorkItemType": type,
    "System.Tags": tags,
  },
});
const child = (id: number, type: string, state: string, parent: number) => ({
  id,
  fields: {
    "System.AreaPath": "Product\\Domain",
    "System.Title": `${type} ${id}`,
    "System.State": state,
    "System.WorkItemType": type,
    "System.AssignedTo": {
      id: "ines",
      displayName: "Inês",
      uniqueName: "DOMAIN\\ines",
    },
  },
  relations: [
    { rel: "System.LinkTypes.Hierarchy-Reverse", url: "https://tfs/" + parent },
  ],
});
beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, opts: any) => {
    let value: unknown;
    if (url.includes("/boards/"))
      value = {
        id: "board",
        rows: [
          { id: "pod", name: "Pod1" },
          { id: "base", name: "Base Lane" },
        ],
        fields: {
          "System.AreaPath": "Product\\Domain",
          rowField: { referenceName: "WEF.Row" },
          columnField: { referenceName: "WEF.Column" },
        },
      };
    else if (url.includes("teamfieldvalues"))
      value = {
        field: { referenceName: "System.AreaPath" },
        values: [{ value: "Product\\Domain", includeChildren: true }],
      };
    else if (url.includes("/wiql")) {
      expect(opts.body).toContain("UNDER");
      value = opts.body.includes("[System.WorkItemType] = 'Task'")
        ? { workItems: [60, 61, 62, 63].map((id) => ({ id })) }
        : opts.body.includes("System.Tags")
          ? { workItems: [40, 41, 42, 43, 44].map((id) => ({ id })) }
          : { workItems: [{ id: 10 }] };
    } else if (url.includes("/workitems?ids=60"))
      value = {
        value: [
          child(60, "Task", "Active", 70),
          child(61, "Task", "Closed", 70),
          child(62, "Task", "New", 71),
          child(63, "Task", "Active", 72),
        ],
      };
    else if (url.includes("/workitems?ids=70"))
      value = {
        value: [
          child(70, "User Story", "Active", 10),
          child(71, "Bug", "New", 10),
          child(72, "Bug", "Resolved", 10),
        ],
      };
    else if (url.includes("/workitems?ids=40"))
      value = {
        value: [
          tagged(40, "User Story", "BaseReady; UI"),
          tagged(41, "Feature", "podready"),
          {
            ...tagged(42, "Bug", "BaseReady"),
            fields: {
              ...tagged(42, "Bug", "BaseReady").fields,
              "System.AreaPath": "Elsewhere",
            },
          },
          tagged(43, "Bug", "BaseReadyX"),
          tagged(44, "Feature", "BaseReady"),
        ],
      };
    else if (url.includes("/workitems?"))
      value = {
        value: url.includes("ids=10")
          ? [feature]
          : [
              {
                id: 20,
                fields: {
                  "System.AreaPath": "Product\\Domain",
                  "System.WorkItemType": "CM POD",
                  "System.Title": "Pod",
                  "System.State": "New",
                  "System.AssignedTo": {
                    id: "owner",
                    displayName: "Renato Ribeiro",
                  },
                  "Custom.Member1": { id: "person", displayName: "Ana" },
                  "System.CreatedDate": "2026-11-15T10:00:00Z",
                  "Custom.Planned": "2026-12-01",
                },
              },
              {
                id: 30,
                fields: {
                  "System.AreaPath": "Product\\Domain",
                  "System.WorkItemType": "User Story",
                  "System.Title": "Story from another iteration",
                  "System.State": "Active",
                },
              },
            ],
      };
    else if (url.includes("/fields"))
      value = {
        value: [
          { name: "Pod Member 1", referenceName: "Custom.Member1" },
          { name: "Planned Close Date", referenceName: "Custom.Planned" },
        ],
      };
    else if (url.includes("workitemtypes"))
      value = { value: [{ name: "CM POD" }] };
    else throw Error("Unexpected URL " + url);
    return new Response(JSON.stringify(value), {
      headers: { "content-type": "application/json" },
    });
  });
});
describe("read-only TFS discovery", () => {
  it("discovers lanes, custom fields, CM POD membership and stories across iterations", async () => {
    const w = emptyWorkspace();
    w.boardUrl = "https://tfs/Products/Product/_boards/board/t/Domain/Features";
    const r = await fetchBoard(w, { mode: "windows" });
    expect(r.baseLane).toBe("base");
    expect(r.pods[0].feature.column).toBe("Ready");
    expect(r.pods[0].feature.state).toBe("New");
    expect(r.pods[0].owner?.name).toBe("Renato Ribeiro");
    expect(r.pods[0].members[0].name).toBe("Ana");
    expect(r.pods[0].workItems).toHaveLength(1);
    expect(r.pods[0].expected).toBe("2026-12-01");
    for (const [url, opts] of fetchMock.mock.calls) {
      expect(["GET", "POST"]).toContain(opts.method);
      if (opts.method === "POST") expect(url).toContain("/wiql");
    }
  });
  it("reads BaseReady and PodReady work in scope with exact tag matches", async () => {
    const w = emptyWorkspace();
    w.boardUrl = "https://tfs/Products/Product/_boards/board/t/Domain/Features";
    const r = await fetchBoard(w, { mode: "windows" });
    const wiql = fetchMock.mock.calls
      .map(([, opts]) => (opts.body ? JSON.parse(opts.body).query : ""))
      .find((query: string) => query.includes("System.Tags"))!;
    expect(wiql).toContain("[System.Tags] CONTAINS 'BaseReady'");
    expect(wiql).toContain("[System.Tags] CONTAINS 'PodReady'");
    expect(wiql).toContain("'User Story'");
    expect(wiql).toContain("UNDER 'Product\\Domain'");
    // 42 is outside the Area Paths and 43's tag only starts with BaseReady.
    expect(r.baseItems.map((i) => i.id)).toEqual([40, 44]);
    expect(r.nextFeatures.map((i) => i.id)).toEqual([41]);
    expect(r.baseItems[0].tags).toBe("BaseReady; UI");
    // No Team Member has an account, so no Task query runs.
    expect(r.inProgress).toEqual([]);
  });
  it("groups Team Members' open Tasks under their Active parents", async () => {
    const w = emptyWorkspace();
    w.boardUrl = "https://tfs/Products/Product/_boards/board/t/Domain/Features";
    w.roster = [
      { id: "m1", name: "Inês", account: "DOMAIN\\ines" },
      { id: "m2", name: "O'Neil", account: "DOMAIN\\o'neil" },
      { id: "m3", name: "No account" },
    ];
    const r = await fetchBoard(w, { mode: "windows" });
    const query = fetchMock.mock.calls
      .map(([, opts]) => (opts.body ? JSON.parse(opts.body).query : ""))
      .find((q: string) => q.includes("= 'Task'"))!;
    expect(query).toContain(
      "[System.AssignedTo] IN ('DOMAIN\\ines', 'DOMAIN\\o''neil')",
    );
    expect(query).toContain(
      "[System.State] NOT IN ('Closed', 'Done', 'Removed', 'Resolved')",
    );
    expect(query).toContain("UNDER 'Product\\Domain'");
    // 61 is closed; 71 is New and counts; 72 is Resolved and does not.
    expect(r.inProgress.map((i) => i.id)).toEqual([70, 71]);
    expect(r.inProgress[0].parentId).toBe(10);
    expect(r.inProgress[0].children?.map((t) => [t.id, t.parentId])).toEqual([
      [60, 70],
    ]);
    expect(r.inProgress[1].children?.map((t) => t.id)).toEqual([62]);
    for (const [url, opts] of fetchMock.mock.calls)
      if (opts.method === "POST") expect(url).toContain("/wiql");
  });
  it("reports authentication errors without replacing a saved snapshot", async () => {
    fetchMock.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
    const w = emptyWorkspace();
    w.boardUrl = "https://tfs/Products/Product/_boards/board/t/Domain/Features";
    await expect(fetchBoard(w, { mode: "pat", pat: "secret" })).rejects.toThrow(
      "401",
    );
    expect(w.refreshed).toBeUndefined();
  });
});
