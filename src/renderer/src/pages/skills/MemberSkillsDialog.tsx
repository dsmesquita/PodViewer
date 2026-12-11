import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@fluentui/react-components";
import type { Person, Workspace } from "@shared/model";
import { CheckCell } from "@/ui/controls";
import Modal from "@/ui/Modal";
import { gridSkills, levelFor, levels, toggleLevel } from "./levels";

/** A grid of skills by level: one check per row sets the level; checking it again clears it. */
export default function MemberSkillsDialog({
  member,
  workspace,
  onSave,
  onClose,
}: {
  member: Person;
  workspace: Workspace;
  onSave: (workspace: Workspace) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(new Map<string, number>());
  const known = workspace.levels[member.id] ?? {};
  const current = (skill: string) =>
    draft.get(skill) ?? levelFor(known[skill])?.value ?? 0;
  // Ordered once from the saved ratings so rows do not jump while editing.
  const [rows] = useState(() =>
    gridSkills(workspace.skills, (skill) => known[skill]),
  );
  return (
    <Modal
      title={"Manage skills for " + member.name}
      onClose={onClose}
      disabled={!draft.size}
      wide
      onSave={() => {
        const ratings = new Map(Object.entries(known));
        for (const [skill, value] of draft) {
          if (!workspace.skills.includes(skill)) continue;
          if (value === 0) ratings.delete(skill);
          else ratings.set(skill, value);
        }
        onSave({
          ...workspace,
          levels: {
            ...workspace.levels,
            [member.id]: Object.fromEntries(ratings),
          },
        });
      }}
    >
      {rows.length ? (
        <Table
          className="skill-grid"
          size="small"
          aria-label={`Skill levels for ${member.name}`}
        >
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Skill</TableHeaderCell>
              {levels.map((level) => (
                <TableHeaderCell key={level.value} className="level-column">
                  <span className={`type-badge level-${level.value}`}>
                    {level.name}
                  </span>
                </TableHeaderCell>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((skill) => (
              <TableRow key={skill}>
                <TableCell>
                  <strong>{skill}</strong>
                </TableCell>
                {levels.map((level) => (
                  <TableCell key={level.value} className="level-column">
                    <CheckCell
                      label={`${skill}: ${level.name}`}
                      checked={current(skill) === level.value}
                      onChange={() =>
                        setDraft(
                          new Map(draft).set(
                            skill,
                            toggleLevel(current(skill), level.value),
                          ),
                        )
                      }
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p>Add skills in the Skills tab first.</p>
      )}
    </Modal>
  );
}
