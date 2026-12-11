import { useState } from "react";
import { sample } from "@shared/sample";
import {
  applySettings,
  previewSettings,
  type SettingsFile,
} from "@shared/settings";
import { call } from "@/hooks/api";
import { useShell } from "@/hooks/useShell";
import { useWorkspace } from "@/hooks/useWorkspace";
import { ActionButton } from "@/ui/controls";
import Modal from "@/ui/Modal";
import { useNotify } from "@/ui/Notifications";
import ImportSettingsDialog from "./ImportSettingsDialog";

export default function WorkspaceSection() {
  const { workspace, persist, mode, setError, whenSaved, refresh } =
    useWorkspace();
  const { navigate } = useShell();
  const notify = useNotify();
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState<SettingsFile>();

  async function exportSettings() {
    setBusy(true);
    await whenSaved();
    const result = await call((api) => api.exportSettings());
    setBusy(false);
    if (!result.ok) setError(result.message);
    else if (result.value) notify(`Settings exported to ${result.value}`);
  }

  async function chooseFile() {
    setBusy(true);
    const result = await call((api) => api.readSettings());
    setBusy(false);
    if (!result.ok) setError(result.message);
    else if (result.value) setImporting(result.value);
  }

  return (
    <section className="settings-section" aria-labelledby="workspace-title">
      <h2 id="workspace-title">Workspace</h2>
      <p>
        All edits stay on this PC; only task creation writes to TFS. Future
        scheduling and automatic pod recommendations are not included.
      </p>
      <p>
        {mode === "mock"
          ? "Data: mock/.profile in the project folder (mock mode)."
          : "Data: %APPDATA%\\PodViewer. Back up this folder while the app is closed to keep pod history and skills."}
      </p>
      <h3>Share settings</h3>
      <p>
        A settings file holds the board URL, scope, field mapping, task
        templates, Team members and the skills catalog. It never includes your
        access token, authentication choice, skill ratings, pods or local
        planning.
      </p>
      <div className="action-group">
        <ActionButton
          icon="export"
          disabled={busy}
          onClick={() => void exportSettings()}
        >
          Export settings…
        </ActionButton>
        <ActionButton
          icon="import"
          disabled={busy}
          onClick={() => void chooseFile()}
        >
          Import settings…
        </ActionButton>
        <ActionButton onClick={() => setReplacing(true)}>
          Load sample data
        </ActionButton>
      </div>
      {importing && (
        <ImportSettingsDialog
          workspace={workspace}
          file={importing}
          onClose={() => setImporting(undefined)}
          onImport={(sections) => {
            const { boardChanged, areasChanged } = previewSettings(
              workspace,
              importing,
            );
            const next = applySettings(workspace, importing, sections);
            persist(next);
            setImporting(undefined);
            notify("Settings imported", "success");
            // Refresh waits for the save, so it reads the imported board and scope.
            if (
              next.boardUrl &&
              ((sections.includes("connection") && boardChanged) ||
                (sections.includes("scope") && areasChanged))
            )
              void refresh();
          }}
        />
      )}
      {replacing && (
        <Modal
          title="Load sample data"
          confirmLabel="Replace workspace"
          destructive
          onClose={() => setReplacing(false)}
          onSave={() => {
            persist(sample());
            setReplacing(false);
            navigate({ page: "overview" });
          }}
        >
          <p>
            Replace this local workspace with sample data? Its roster, skills,
            pod overrides and board settings are replaced. TFS is not changed.
          </p>
        </Modal>
      )}
    </section>
  );
}
