import type { ReactNode } from "react";
import { MessageBar, MessageBarBody, Switch } from "@fluentui/react-components";
import {
  available,
  conflicts,
  hiddenWithWarnings,
  podName,
  podPhase,
  podWarnings,
  visible,
} from "@shared/model";
import { sample } from "@shared/sample";
import { useShell } from "@/hooks/useShell";
import { useWorkspace } from "@/hooks/useWorkspace";
import { ActionButton } from "@/ui/controls";
import { PageToolbar } from "@/ui/PageToolbar";
import BaseSidebar from "./BaseSidebar";

/** Overview and Timeline share the summary, the Base sidebar and the empty states. */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { workspace, persist } = useWorkspace();
  const { navigate, showPast, setShowPast, showFuture, setShowFuture } =
    useShell();
  const pods = visible(workspace, { past: showPast, future: showFuture });
  const planned = visible(workspace, { future: true });
  const active = planned.filter(
    (p) => podPhase(workspace, p) === "active",
  ).length;
  const future = planned.length - active;
  const conflicted = conflicts(workspace).length;
  const hidden = hiddenWithWarnings(workspace);

  return (
    <>
      <PageToolbar>
        <Switch
          label="Show past pods"
          checked={showPast}
          onChange={(_, d) => setShowPast(d.checked)}
        />
        <Switch
          label="Show future pods"
          checked={showFuture}
          onChange={(_, d) => setShowFuture(d.checked)}
        />
      </PageToolbar>
      <dl className="summary">
        <div>
          <dt>Active pods</dt>
          <dd>{active}</dd>
        </div>
        {future > 0 && (
          <div>
            <dt>Future pods</dt>
            <dd>{future}</dd>
          </div>
        )}
        <div>
          <dt>Domain members</dt>
          <dd>{workspace.roster.length}</dd>
        </div>
        <div>
          <dt>In Base</dt>
          <dd>{available(workspace).length}</dd>
        </div>
        {conflicted > 0 && (
          <div className="summary-warning">
            <dt>Assignment conflicts</dt>
            <dd>{conflicted}</dd>
          </div>
        )}
      </dl>
      {hidden.length > 0 && (
        <MessageBar intent="warning" layout="multiline" className="hidden-pods">
          <MessageBarBody>
            <span>
              {hidden.length === 1
                ? "1 pod is hidden because of warnings. "
                : `${hidden.length} pods are hidden because of warnings. `}
              Their members stay assigned until you close the pod.
            </span>
            <span className="action-group">
              {hidden.map((pod) => (
                <ActionButton
                  key={pod.id}
                  appearance="subtle"
                  icon="open"
                  label={`Open ${podName(workspace, pod)}: ${podWarnings(workspace, pod).join("; ")}`}
                  onClick={() => navigate({ page: "pod", id: pod.id })}
                >
                  {podName(workspace, pod)}
                </ActionButton>
              ))}
            </span>
          </MessageBarBody>
        </MessageBar>
      )}
      <div className="workspace">
        <section aria-label="Pods">
          {!workspace.pods.length ? (
            <div className="empty">
              <span aria-hidden className="empty-mark">
                ◈
              </span>
              <h2>Your next feature starts here.</h2>
              <p>
                Connect your TFS Features board in Settings to discover its
                pods.
              </p>
              <div className="action-group">
                <ActionButton
                  appearance="primary"
                  onClick={() => navigate({ page: "settings" })}
                >
                  Connect board
                </ActionButton>
                {!workspace.boardUrl && (
                  <ActionButton onClick={() => persist(sample())}>
                    Load sample data
                  </ActionButton>
                )}
              </div>
            </div>
          ) : !pods.length ? (
            <div className="empty">
              <h2>No pods match the current filters.</h2>
              <p>
                {workspace.ownerInitialized
                  ? "Check the CM Pod owner filter and Area Paths in Settings, or show past or future pods."
                  : "Choose CM Pod owners in Settings to show pods."}
              </p>
              <ActionButton onClick={() => navigate({ page: "settings" })}>
                Open Settings
              </ActionButton>
            </div>
          ) : (
            children
          )}
        </section>
        <BaseSidebar />
      </div>
    </>
  );
}
