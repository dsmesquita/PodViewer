import { podName, reservations, type MemberWork } from "@shared/model";
import { useShell } from "@/hooks/useShell";
import { useWorkspace } from "@/hooks/useWorkspace";
import { ExternalLink, IconButton } from "@/ui/controls";
import { PersonAvatar } from "@/ui/PersonAvatar";
import { StateBadge } from "@/ui/StateBadge";
import { WorkItemRow } from "@/ui/WorkItemPanel";
import { WorkItemType } from "@/ui/WorkItemType";

/**
 * Base members' cards: each work item they have open Tasks under, with those Tasks listed
 * directly beneath it. A shared work item appears on each owner's card.
 */
export default function BaseInProgress({ groups }: { groups: MemberWork[] }) {
  const { workspace } = useWorkspace();
  const { createTasks } = useShell();
  return (
    <div className="member-cards">
      {groups.map(({ member, work }) => {
        const reserved = reservations(workspace, member);
        return (
          <article
            className="member-card"
            key={member.id}
            aria-label={`${member.name}: ${work.length ? `${work.length} work item${work.length === 1 ? "" : "s"} in progress` : "no open Tasks"}`}
          >
            <div className="member-card-heading">
              <PersonAvatar person={member} size={32} />
              <h3>{member.name}</h3>
              {reserved.length > 0 && (
                <small className="reserved-text">
                  Reserved for{" "}
                  {reserved.map((p) => podName(workspace, p)).join(", ")}
                </small>
              )}
            </div>
            {work.length ? (
              work.map(({ item, tasks, pod }) => (
                <div className="member-work" key={item.id}>
                  <div className="member-work-item">
                    <WorkItemType type={item.type} />
                    <ExternalLink item={item} />
                    <strong className="item-summary" title={item.title}>
                      {item.title}
                    </strong>
                    {pod && (
                      <span className="panel-label">
                        {podName(workspace, pod)}
                      </span>
                    )}
                    <StateBadge state={item.state} />
                    <IconButton
                      label={"Create tasks for #" + item.id}
                      icon="add"
                      onClick={() => createTasks(item)}
                    />
                  </div>
                  <div className="member-work-tasks">
                    {tasks.map((task) => (
                      <WorkItemRow key={task.id} item={task} />
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <p>No open Tasks.</p>
            )}
          </article>
        );
      })}
    </div>
  );
}
