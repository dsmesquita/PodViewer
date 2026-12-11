import { useState } from "react";
import {
  Field,
  Tag,
  TagPicker,
  TagPickerControl,
  TagPickerGroup,
  TagPickerInput,
  TagPickerList,
  TagPickerOption,
} from "@fluentui/react-components";
import { podTags, type Pod } from "@shared/model";
import { useWorkspace } from "@/hooks/useWorkspace";

/** Local skill tags from the skills catalog; they describe the pod and are never sent to TFS. */
export default function PodSkillTags({ pod }: { pod: Pod }) {
  const { workspace, patchPod } = useWorkspace();
  const [query, setQuery] = useState("");
  const selected = podTags(workspace, pod);
  const closed = !!workspace.overrides[pod.id]?.closed;
  const options = workspace.skills.filter(
    (skill) =>
      !selected.includes(skill) &&
      skill.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const hint = !workspace.skills.length
    ? "Add skills on the Skills page first."
    : closed
      ? "Closed pods keep the tags they had."
      : "Skills this pod needs, from the skills catalog. Stored locally.";

  if (closed)
    return (
      <Field label="Skill tags" hint={hint} className="pod-tags">
        {selected.length ? (
          <ul className="chip-list">
            {selected.map((tag) => (
              <li key={tag} className="skill-tag">
                {tag}
              </li>
            ))}
          </ul>
        ) : (
          <span className="hint">No skill tags.</span>
        )}
      </Field>
    );

  return (
    <Field label="Skill tags" hint={hint} className="pod-tags">
      <TagPicker
        selectedOptions={selected}
        disabled={!workspace.skills.length}
        onOptionSelect={(_, data) => {
          if (!workspace.skills.includes(data.value)) return;
          setQuery("");
          patchPod(pod, {
            tags: data.selectedOptions.filter((tag) =>
              workspace.skills.includes(tag),
            ),
          });
        }}
      >
        <TagPickerControl>
          <TagPickerGroup aria-label="Selected skill tags">
            {selected.map((tag) => (
              <Tag key={tag} value={tag} shape="rounded">
                {tag}
              </Tag>
            ))}
          </TagPickerGroup>
          <TagPickerInput
            aria-label="Add skill tags"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </TagPickerControl>
        <TagPickerList>
          {options.length ? (
            options.map((skill) => (
              <TagPickerOption key={skill} value={skill}>
                {skill}
              </TagPickerOption>
            ))
          ) : (
            <TagPickerOption value="no-options" aria-disabled>
              {selected.length === workspace.skills.length
                ? "Every skill is already tagged"
                : "No matching skills"}
            </TagPickerOption>
          )}
        </TagPickerList>
      </TagPicker>
    </Field>
  );
}
