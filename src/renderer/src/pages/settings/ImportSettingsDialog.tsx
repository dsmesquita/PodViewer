import { useState } from "react";
import {
  Checkbox,
  MessageBar,
  MessageBarBody,
} from "@fluentui/react-components";
import type { Workspace } from "@shared/model";
import {
  previewSettings,
  type SettingsFile,
  type SettingsSection,
} from "@shared/settings";
import Modal from "@/ui/Modal";

/** Lets the user choose which sections of a settings file to apply. */
export default function ImportSettingsDialog({
  workspace,
  file,
  onClose,
  onImport,
}: {
  workspace: Workspace;
  file: SettingsFile;
  onClose: () => void;
  onImport: (sections: SettingsSection[]) => void;
}) {
  const preview = previewSettings(workspace, file);
  const offered = preview.sections.filter((s) => s.available);
  const [chosen, setChosen] = useState<SettingsSection[]>([]);
  const all = offered.length > 0 && chosen.length === offered.length;
  const toggle = (id: SettingsSection, on: boolean) =>
    setChosen(on ? [...chosen, id] : chosen.filter((x) => x !== id));
  const warnBoard = preview.boardChanged && chosen.includes("connection");
  const warnAreas = preview.areasChanged && chosen.includes("scope");
  return (
    <Modal
      title="Import settings"
      confirmLabel="Import settings"
      disabled={!chosen.length}
      onClose={onClose}
      onSave={() => onImport(chosen)}
    >
      <p>
        Choose what to apply.{" "}
        {file.exportedAt &&
          `Exported ${new Date(file.exportedAt).toLocaleString("en-GB")}. `}
        Settings and Team members are merged: nothing on this PC is deleted, and
        skill ratings, pods and local planning stay as they are.
      </p>
      <fieldset className="field-group">
        <legend>Sections</legend>
        <Checkbox
          label="Select all"
          checked={all ? true : chosen.length ? "mixed" : false}
          disabled={!offered.length}
          onChange={() => setChosen(all ? [] : offered.map((s) => s.id))}
        />
        <div className="import-sections">
          {preview.sections.map((section) => (
            <Checkbox
              key={section.id}
              disabled={!section.available}
              checked={chosen.includes(section.id)}
              onChange={(_, d) => toggle(section.id, !!d.checked)}
              label={
                <span className="member-choice">
                  {section.label}
                  <small>{section.summary}</small>
                </span>
              }
            />
          ))}
        </div>
      </fieldset>
      {(warnBoard || warnAreas) && (
        <MessageBar intent="warning" layout="multiline">
          <MessageBarBody>
            {warnBoard && warnAreas
              ? "This changes the board and the Area Paths. "
              : warnBoard
                ? "This changes the board. "
                : "This changes the Area Paths. "}
            Settings are meant to be shared within the same domain. Pods will
            refresh from TFS after the import.
          </MessageBarBody>
        </MessageBar>
      )}
    </Modal>
  );
}
