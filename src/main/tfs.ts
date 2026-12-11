import { net, session } from "electron";
import { parseTfsUrl } from "./url";
import {
  dateOf,
  isInProgressState,
  type Person,
  type Pod,
  type Item,
  type Workspace,
} from "../shared/model";
type Raw = {
  id: number;
  fields: Record<string, unknown>;
  relations?: { rel: string; url: string }[];
};
/** Tag on Features, User Stories and Bugs ready to be worked from Base. */
export const baseReadyTag = "BaseReady";
/** Tag on Features ready to become the next pods. */
export const podReadyTag = "PodReady";
const baseTypes = ["Feature", "User Story", "Bug"];
/** Exact, case-insensitive match against TFS's "a; b" tag list. */
export const hasTag = (tags: unknown, tag: string) =>
  String(tags || "")
    .split(";")
    .some((entry) => entry.trim().toLowerCase() === tag.toLowerCase());
export function person(raw: unknown): Person | undefined {
  if (!raw) return;
  if (typeof raw === "string") {
    if (raw === "Unassigned") return;
    const account = raw.match(/<(.+)>/)?.[1] || raw;
    return {
      id: account.toLowerCase(),
      name: raw.replace(/\s*<.+>/, ""),
      account,
    };
  }
  if (typeof raw !== "object") return;
  const r = raw as Record<string, string>;
  if (
    !r.displayName ||
    !(r.id || r.uniqueName) ||
    r.displayName === "Unassigned"
  )
    return;
  return {
    id: r.id || r.uniqueName,
    name: r.displayName,
    account: r.uniqueName,
  };
}
export function workItemAssignee(
  raw: unknown,
): Pick<Item, "assigneeName" | "assigneeId" | "assignedTo"> {
  const assignee = person(raw);
  const id = raw && typeof raw === "object" && "id" in raw ? raw.id : undefined;
  return {
    assigneeName: assignee?.name,
    assigneeId: assignee && typeof id === "string" ? id : undefined,
    assignedTo: assignee?.account,
  };
}

export async function fetchBoard(
  w: Workspace,
  auth: { mode: string; pat?: string; version?: string },
) {
  const t = parseTfsUrl(w.boardUrl);
  if (!t.project || !t.team)
    throw Error("Paste a Features board URL containing its project and team.");
  if (auth.mode === "windows")
    session.defaultSession.allowNTLMCredentialsForDomains(t.host);
  let version = auth.version || "7.0";
  async function request(path: string, body?: unknown): Promise<any> {
    const res = await net.fetch(
      `${path}${path.includes("?") ? "&" : "?"}api-version=${version}`,
      {
        method: body ? "POST" : "GET",
        headers: {
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(auth.mode === "pat"
            ? {
                Authorization:
                  "Basic " +
                  Buffer.from(":" + (auth.pat || "")).toString("base64"),
              }
            : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        credentials: "include",
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!res.ok)
      throw Error(`TFS ${res.status}: ${(await res.text()).slice(0, 350)}`);
    if (!(res.headers.get("content-type") || "").includes("json"))
      throw Error("TFS returned a sign-in page. Check authentication.");
    return res.json();
  }
  const teamBase = `${t.projectBase}/${encodeURIComponent(t.team)}/_apis/work`;
  let board: any;
  for (const v of [...new Set([version, "7.0", "6.0", "5.0", "4.1", "3.0"])]) {
    version = v;
    try {
      board = await request(`${teamBase}/boards/Features`);
      break;
    } catch (e) {
      if (!String(e).includes("400")) throw e;
    }
  }
  if (!board)
    throw Error("This server does not support the required board API.");
  const areas = await request(`${teamBase}/teamsettings/teamfieldvalues`);
  const escape = (s: string) => s.replace(/'/g, "''");
  const selectedAreas = w.areaPaths.length
    ? w.areaPaths
    : !w.areasInitialized
      ? (areas.values || []).map((a: any) => a.value)
      : [];
  if (!selectedAreas.length)
    throw Error("Select at least one Area Path in Settings.");
  const inScope = (r: Raw) =>
    selectedAreas.some(
      (a: string) =>
        String(r.fields["System.AreaPath"]).toLowerCase() === a.toLowerCase() ||
        String(r.fields["System.AreaPath"])
          .toLowerCase()
          .startsWith(a.toLowerCase() + "\\"),
    );
  const scope = selectedAreas
    .map((value: string) => ({ value, includeChildren: true }))
    .map(
      (a: any) =>
        `[${areas.field.referenceName}] ${a.includeChildren ? "UNDER" : "="} '${escape(a.value)}'`,
    )
    .join(" OR ");
  if (!scope) throw Error("The TFS team has no area scope.");
  const query = await request(`${t.projectBase}/_apis/wit/wiql`, {
    query: `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = '${escape(t.project)}' AND [System.WorkItemType] = 'Feature' AND (${scope})`,
  });
  async function batch(ids: number[]): Promise<Raw[]> {
    const out: Raw[] = [];
    const unique = [...new Set(ids)];
    for (let i = 0; i < unique.length; i += 100) {
      const r = await request(
        `${t.projectBase}/_apis/wit/workitems?ids=${unique.slice(i, i + 100).join(",")}&$expand=relations&errorPolicy=Omit`,
      );
      // errorPolicy=Omit returns null for deleted or inaccessible items.
      out.push(
        ...((r.value || []) as (Raw | null)[]).filter(
          (x): x is Raw => !!x && !!x.fields,
        ),
      );
    }
    return out;
  }
  const features = (
    await batch([
      ...query.workItems.map((i: any) => i.id),
      ...w.pods.map((p) => p.feature.id),
    ])
  ).filter(inScope);
  const linkedIds = features.flatMap((f) =>
    (f.relations || [])
      .filter((r) => /Hierarchy-Forward|Related|Hierarchy-Reverse/.test(r.rel))
      .map((r) => Number(r.url.split("/").pop()))
      .filter(Number.isFinite),
  );
  const linked = (await batch(linkedIds)).filter(inScope);
  // One read-only query for tagged planning work: BaseReady Features, User Stories and
  // Bugs, and PodReady Features. WIQL CONTAINS is broader, so tags are matched exactly below.
  const taggedQuery = await request(`${t.projectBase}/_apis/wit/wiql`, {
    query: `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = '${escape(t.project)}' AND (([System.WorkItemType] IN ('Feature', 'User Story', 'Bug') AND [System.Tags] CONTAINS '${baseReadyTag}') OR ([System.WorkItemType] = 'Feature' AND [System.Tags] CONTAINS '${podReadyTag}')) AND [System.State] NOT IN ('Resolved', 'Closed', 'Removed', 'Done') AND (${scope})`,
  });
  const tagged = (
    await batch(
      ((taggedQuery.workItems || []) as { id: number }[]).map((i) => i.id),
    )
  ).filter(inScope);
  const types = await request(`${t.projectBase}/_apis/wit/workitemtypes`);
  const cmType = types.value.find(
    (x: any) => String(x?.name || "").toUpperCase() === "CM POD",
  );
  const metadata = cmType
    ? await request(
        `${t.projectBase}/_apis/wit/workitemtypes/${encodeURIComponent(cmType.name)}/fields`,
      )
    : { value: [] };
  const fields = metadata.value as { name: string; referenceName: string }[];
  const memberFields = w.fields.members.length
    ? w.fields.members
    : fields
        .filter((f) => /^Pod Member\s*\d+\s*:?$/i.test(f.name))
        .map((f) => f.referenceName);
  const plannedCandidates = fields.filter((f) =>
    /^Planned Close Date\s*:?$/i.test(f.name),
  );
  const planned =
    w.fields.planned ||
    (plannedCandidates.length === 1
      ? plannedCandidates[0].referenceName
      : undefined);
  const diagnostics: string[] = [];
  if (!w.fields.planned && plannedCandidates.length > 1)
    diagnostics.push("Map the ambiguous Planned Close Date field in Settings.");
  if (!memberFields.length)
    diagnostics.push("Map CM POD member fields in Settings.");
  const rowRef = board.fields?.rowField?.referenceName as string | undefined;
  const columnRef = board.fields?.columnField?.referenceName as
    string | undefined;
  if (!rowRef)
    throw Error("The Features board has no swimlane (row) field configured.");
  const rows = ((board.rows || []) as { id: string; name: string }[]).filter(
    (r) => r && r.name,
  );
  const baseLane =
    w.baseLane || rows.find((r) => /^base( lane)?$/i.test(r.name))?.id || "";
  const item = (r: Raw): Item => {
    return {
      type: String(r.fields["System.WorkItemType"] || ""),
      areaPath: String(r.fields["System.AreaPath"] || ""),
      iterationPath: String(r.fields["System.IterationPath"] || ""),
      tags: String(r.fields["System.Tags"] || ""),
      ...workItemAssignee(r.fields["System.AssignedTo"]),
      id: r.id,
      title: String(r.fields["System.Title"] || ""),
      state: String(r.fields["System.State"] || ""),
      url: `${t.projectBase}/_workitems/edit/${r.id}`,
    };
  };
  const pods: Pod[] = [];
  for (const lane of rows.filter((r) => r.id !== baseLane)) {
    const found = features.filter(
      (f) => f.fields[rowRef] === lane.name || f.fields[rowRef] === lane.id,
    );
    if (found.length > 1) {
      diagnostics.push(
        `${lane.name}: multiple Features; resolve the lane in TFS.`,
      );
      continue;
    }
    if (!found.length) continue;
    const f = found[0];
    const related = new Set(
      (f.relations || []).map((r) => Number(r.url.split("/").pop())),
    );
    const cms = linked.filter(
      (r) =>
        related.has(r.id) &&
        String(r.fields["System.WorkItemType"]).toUpperCase() === "CM POD",
    );
    if (cms.length > 1) {
      diagnostics.push(
        `${lane.name}: multiple linked CM POD records; resolve links in TFS.`,
      );
      continue;
    }
    const cm = cms[0];
    if (!cm)
      diagnostics.push(
        `${lane.name}: no linked CM POD; cannot match an owner filter.`,
      );
    const old = w.pods.find(
      (p) => p.feature.id === f.id && (!cm || !p.cm || p.cm.id === cm.id),
    );
    pods.push({
      id: old?.id || `${board.id}:${cm ? "cm" + cm.id : "feature" + f.id}`,
      laneId: lane.id,
      lane: lane.name,
      feature: {
        ...item(f),
        column: String((columnRef && f.fields[columnRef]) || ""),
      },
      cm: cm && item(cm),
      owner: cm && person(cm.fields["System.AssignedTo"]),
      members: cm
        ? memberFields
            .map((key) => person(cm.fields[key]))
            .filter((p): p is Person => !!p)
        : [],
      created: cm && dateOf(cm.fields["System.CreatedDate"]),
      expected: cm && planned ? dateOf(cm.fields[planned]) : undefined,
      workItems: linked
        .filter(
          (r) =>
            related.has(r.id) &&
            ["User Story", "Bug"].includes(
              String(r.fields["System.WorkItemType"]),
            ) &&
            (f.relations || []).some(
              (rel) =>
                rel.rel === "System.LinkTypes.Hierarchy-Forward" &&
                Number(rel.url.split("/").pop()) === r.id,
            ),
        )
        .map(item),
    });
  }
  const finished = (r: Raw) =>
    /^(resolved|closed|removed|done)$/i.test(String(r.fields["System.State"]));
  const inPod = (r: Raw) =>
    pods.some((p) => p.feature.id === r.id) ||
    w.pods.some((p) => p.feature.id === r.id && !w.overrides[p.id]?.closed);
  const typeOf = (r: Raw) => String(r.fields["System.WorkItemType"] || "");
  // Read-only: open Tasks owned by Team Members, grouped under their Active or New parents.
  // Who is currently in Base is decided when the tab is shown, not here.
  const parentOf = (r: Raw) =>
    Number(
      (r.relations || [])
        .find((x) => x.rel === "System.LinkTypes.Hierarchy-Reverse")
        ?.url.split("/")
        .pop(),
    ) || undefined;
  const accounts = [
    ...new Set(
      w.roster.map((m) => m.account?.trim()).filter((a): a is string => !!a),
    ),
  ];
  const taskIds: number[] = [];
  for (let i = 0; i < accounts.length; i += 50) {
    const owners = accounts
      .slice(i, i + 50)
      .map((a) => `'${escape(a)}'`)
      .join(", ");
    const found = await request(`${t.projectBase}/_apis/wit/wiql`, {
      query: `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = '${escape(t.project)}' AND [System.WorkItemType] = 'Task' AND [System.State] NOT IN ('Closed', 'Done', 'Removed', 'Resolved') AND [System.AssignedTo] IN (${owners}) AND (${scope})`,
    });
    taskIds.push(
      ...((found.workItems || []) as { id: number }[]).map((x) => x.id),
    );
  }
  const openTasks = (await batch(taskIds)).filter(
    (r) => inScope(r) && typeOf(r) === "Task" && !finished(r) && !!parentOf(r),
  );
  const progressParents = (
    await batch(openTasks.map((r) => parentOf(r)!))
  ).filter(
    (r) =>
      inScope(r) && isInProgressState(String(r.fields["System.State"] || "")),
  );
  const inProgress: Item[] = progressParents.map((p) => ({
    ...item(p),
    parentId: parentOf(p),
    children: openTasks
      .filter((r) => parentOf(r) === p.id)
      .map((r) => ({ ...item(r), parentId: p.id })),
  }));
  return {
    pods,
    inProgress,
    areaPaths: selectedAreas,
    baseItems: tagged
      .filter(
        (r) =>
          baseTypes.includes(typeOf(r)) &&
          hasTag(r.fields["System.Tags"], baseReadyTag) &&
          !finished(r) &&
          !inPod(r),
      )
      .map(item),
    nextFeatures: tagged
      .filter(
        (r) =>
          typeOf(r) === "Feature" &&
          hasTag(r.fields["System.Tags"], podReadyTag) &&
          !finished(r) &&
          !inPod(r),
      )
      .map(item),
    diagnostics,
    availableFields: fields,
    lanes: rows,
    baseLane,
    version,
  };
}
