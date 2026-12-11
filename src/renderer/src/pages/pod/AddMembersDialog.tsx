import { useState } from "react";
import { Checkbox, Field, SearchBox } from "@fluentui/react-components";
import {
  assignments,
  members,
  move,
  podName,
  podPhase,
  reservations,
  same,
  type Pod,
  type Workspace,
} from "@shared/model";
import Modal from "@/ui/Modal";

/**
 * Adds roster members to a pod without duplicating anyone. Joining an active pod moves
 * people out of their other active pod; a future pod only reserves them.
 */
export default function AddMembersDialog({
  workspace,
  pod,
  onSave,
  onClose,
}: {
  workspace: Workspace;
  pod: Pod;
  onSave: (workspace: Workspace) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const current = members(workspace, pod);
  const future = podPhase(workspace, pod) === "future";
  const names = (pods: Pod[]) =>
    pods.map((other) => podName(workspace, other)).join(", ");
  const candidates = workspace.roster.filter(
    (person) => !current.some((member) => same(person, member)),
  );
  const matches = candidates.filter((person) =>
    `${person.name} ${person.account ?? ""}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const selectedPeople = candidates.filter((person) =>
    selected.includes(person.id),
  );
  return (
    <Modal
      title={future ? "Reserve members for pod" : "Add members to pod"}
      onClose={onClose}
      disabled={!selectedPeople.length}
      confirmLabel={future ? "Reserve members" : "Add members"}
      onSave={() =>
        onSave(
          selectedPeople.reduce(
            (next, person) => move(next, person.id, pod.id),
            workspace,
          ),
        )
      }
    >
      <Field label="Search team members">
        <SearchBox value={query} onChange={(_, d) => setQuery(d.value)} />
      </Field>
      <div className="member-choices">
        {matches.map((person) => {
          const otherPods = assignments(workspace, person).filter(
            (other) => other.id !== pod.id,
          );
          const reserved = reservations(workspace, person).filter(
            (other) => other.id !== pod.id,
          );
          return (
            <Checkbox
              key={person.id}
              checked={selected.includes(person.id)}
              onChange={(_, d) =>
                setSelected(
                  d.checked
                    ? [...selected, person.id]
                    : selected.filter((x) => x !== person.id),
                )
              }
              label={
                <span className="member-choice">
                  {person.name}
                  {person.account && <small>{person.account}</small>}
                  {!!otherPods.length &&
                    (future ? (
                      <small>
                        Active in {names(otherPods)} · stays there until this
                        pod starts
                      </small>
                    ) : (
                      <small className="warning-text">
                        Moves from {names(otherPods)}
                      </small>
                    ))}
                  {!!reserved.length && (
                    <small>Reserved for {names(reserved)}</small>
                  )}
                </span>
              }
            />
          );
        })}
      </div>
      {!matches.length && (
        <p>
          {candidates.length
            ? "No matching team members."
            : "Everyone on the team roster is already in this pod."}
        </p>
      )}
    </Modal>
  );
}
