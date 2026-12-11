import { useId, useState } from "react";
import {
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Tab,
  TabList,
} from "@fluentui/react-components";
import {
  available,
  baseInProgress,
  inAreas,
  podName,
  reservations,
  type Item,
  type Workspace,
} from "@shared/model";
import { call } from "@/hooks/api";
import { useShell } from "@/hooks/useShell";
import { useWorkspace } from "@/hooks/useWorkspace";
import { ActionButton, IconButton } from "@/ui/controls";
import { PageToolbar } from "@/ui/PageToolbar";
import { PersonAvatar } from "@/ui/PersonAvatar";
import WorkItemPanel from "@/ui/WorkItemPanel";

/** Unfinished, in-scope work that no open pod already covers. */
function eligible(workspace: Workspace, i: Item) {
  return (
    !/^(resolved|closed)$/i.test(i.state) &&
    inAreas(workspace.areaPaths, i.areaPath) &&
    !workspace.pods.some(
      (p) =>
        !workspace.overrides[p.id]?.closed &&
        (p.feature.id === i.id ||
          p.feature.id === i.parentId ||
          p.workItems.some((s) => s.id === i.parentId) ||
          p.cm?.id === i.id ||
          p.workItems.some((s) => s.id === i.id)),
    )
  );
}

/** Base tabs. In Progress shows what Base members work on; then BaseReady (or pinned) work by type; then PodReady Features. */
const tabs = [
  { value: "progress", label: "In Progress" },
  { value: "features", label: "Features", type: "Feature" },
  { value: "stories", label: "User Stories", type: "User Story" },
  { value: "bugs", label: "Bugs", type: "Bug" },
  { value: "next", label: "Next Features" },
] as const;
type TabValue = (typeof tabs)[number]["value"];
const pinnable = ["Feature", "User Story", "Bug"];
const isType = (item: Item, type: string) =>
  (item.type || "").toLowerCase() === type.toLowerCase();

export default function BasePage({ drawer = false }: { drawer?: boolean }) {
  const { workspace, persist } = useWorkspace();
  const { navigate, createTasks } = useShell();
  const [tab, setTab] = useState<TabValue>("progress");
  const [ids, setIds] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{
    added: number;
    problems: string[];
  }>();
  const tabsId = useId();
  const people = available(workspace);
  const ready = workspace.baseItems.filter((i) => eligible(workspace, i));
  const next = (workspace.nextFeatures ?? []).filter((i) =>
    eligible(workspace, i),
  );
  const progress = baseInProgress(workspace);
  const itemsFor = (value: TabValue): Item[] => {
    if (value === "progress") return progress.map((entry) => entry.item);
    const entry = tabs.find((t) => t.value === value)!;
    return "type" in entry ? ready.filter((i) => isType(i, entry.type)) : next;
  };
  const items = itemsFor(tab);
  const label = tabs.find((t) => t.value === tab)!.label;

  async function addByIds() {
    setBusy(true);
    let next = workspace;
    let added = 0;
    const problems: string[] = [];
    for (const id of [...new Set(ids.split(/[\s,;]+/).filter(Boolean))]) {
      if (!/^\d+$/.test(id)) {
        problems.push(`${id}: not a work-item ID`);
        continue;
      }
      const result = await call((api) => api.item(Number(id)));
      if (!result.ok) {
        problems.push(`#${id}: ${result.message}`);
        continue;
      }
      if (!pinnable.some((type) => isType(result.value, type))) {
        problems.push(
          `#${id}: only Features, User Stories and Bugs can be added to Base`,
        );
        continue;
      }
      if (!eligible(next, result.value)) {
        problems.push(
          `#${id}: completed, outside the selected Area Paths, or already in a pod`,
        );
        continue;
      }
      added++;
      next = {
        ...next,
        manualIds: [...new Set([...next.manualIds, Number(id)])],
        baseItems: [
          ...next.baseItems.filter((i) => i.id !== Number(id)),
          result.value,
        ],
      };
    }
    persist(next);
    setBusy(false);
    setOutcome({ added, problems });
    if (added) setIds("");
  }

  return (
    <section className="base-page">
      {!drawer && <PageToolbar />}
      <section className="page-section">
        <h2>Available members</h2>
        {people.length ? (
          <ul className="chip-list">
            {people.map((m) => {
              const reserved = reservations(workspace, m);
              return (
                <li key={m.id} className="person-chip">
                  <PersonAvatar person={m} size={24} />
                  {m.name}
                  {reserved.length > 0 && (
                    <small className="reserved-text">
                      · Reserved for{" "}
                      {reserved.map((p) => podName(workspace, p)).join(", ")}
                    </small>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>Everyone on the roster is in a pod.</p>
        )}
      </section>
      <section className="page-section base-work">
        <TabList
          aria-label="Base work"
          selectedValue={tab}
          onTabSelect={(_, data) => setTab(data.value as TabValue)}
        >
          {tabs.map((t) => (
            <Tab
              key={t.value}
              id={tabsId + "-" + t.value}
              aria-controls={tabsId + "-panel"}
              value={t.value}
            >
              {`${t.label} (${itemsFor(t.value).length})`}
            </Tab>
          ))}
        </TabList>
        <div
          id={tabsId + "-panel"}
          className="tab-content"
          role="tabpanel"
          aria-labelledby={tabsId + "-" + tab}
        >
          <p className="hint">
            {tab === "progress"
              ? "Active work items with open Tasks owned by people in Base. Updated on refresh."
              : tab === "next"
                ? "Features tagged PodReady in the selected Area Paths, ready to become the next pods."
                : `${label} tagged BaseReady in the selected Area Paths, plus any you add by ID.`}
          </p>
          {tab === "progress" &&
            progress.map(({ item, tasks, pod }) => (
              <div className="base-item" key={item.id}>
                <WorkItemPanel
                  item={item}
                  onCreate={createTasks}
                  podChildren={{ [item.id]: tasks }}
                  label={pod && podName(workspace, pod)}
                />
              </div>
            ))}
          {tab !== "progress" &&
            items.map((i) => (
              <div className="base-item" key={i.id}>
                <WorkItemPanel
                  item={i}
                  onCreate={createTasks}
                  onFeature={(item) =>
                    navigate({ page: "feature", id: item.id })
                  }
                />
                {tab !== "next" && workspace.manualIds.includes(i.id) && (
                  <IconButton
                    label={"Remove #" + i.id + " from Base"}
                    icon="remove"
                    onClick={() =>
                      persist({
                        ...workspace,
                        manualIds: workspace.manualIds.filter(
                          (id) => id !== i.id,
                        ),
                        baseItems: workspace.baseItems.filter(
                          (x) => x.id !== i.id,
                        ),
                      })
                    }
                  />
                )}
              </div>
            ))}
          {!items.length && (
            <p>
              {tab === "progress"
                ? "No one in Base has open Tasks under Active work items."
                : tab === "next"
                  ? "No PodReady Features in the selected Area Paths."
                  : `No ${label.toLowerCase()} ready in Base.`}
            </p>
          )}
        </div>
      </section>
      <section className="page-section">
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (ids.trim() && !busy) void addByIds();
          }}
        >
          <Field
            label="Add work items by ID"
            hint="Features, User Stories or Bugs. Separate several IDs with commas or spaces."
          >
            <Input value={ids} onChange={(_, d) => setIds(d.value)} />
          </Field>
          <ActionButton type="submit" icon="add" disabled={!ids.trim() || busy}>
            {busy ? "Adding…" : "Add by ID"}
          </ActionButton>
        </form>
        <div role="status">
          {outcome && (
            <MessageBar
              intent={outcome.problems.length ? "warning" : "success"}
              layout="multiline"
            >
              <MessageBarBody>
                {outcome.added > 0 &&
                  `Added ${outcome.added} work item${outcome.added > 1 ? "s" : ""}. `}
                {outcome.problems.join(" · ")}
              </MessageBarBody>
            </MessageBar>
          )}
        </div>
      </section>
    </section>
  );
}
