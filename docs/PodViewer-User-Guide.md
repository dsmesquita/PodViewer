# Pod Viewer — User Guide

Pod Viewer is a Windows desktop app for managing a delivery domain organised in **pods**. It reads the team's TFS Features board and the linked CM POD records, shows who is in which pod and who is in **Base**, helps you plan the next pods, follows what Base is working on, records skills, and creates Tasks in TFS.

> **Safe by design:** all planning is stored locally on your PC. The only thing Pod Viewer ever writes to TFS is the Tasks you review and confirm in the **Create Tasks** dialog.

_Screenshots use fictional sample data._

---

## Key ideas

| Term                    | Meaning                                                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Pod**                 | A temporary team working on one Feature. Each named swimlane on the Features board holds one Feature, which links to one **CM POD** work item listing the owner and the Pod Members. |
| **Base**                | Everyone on the team roster who is not in an active pod: available for maintenance, preparation and support.                                                                         |
| **Active pod**          | A pod that has started and is not closed.                                                                                                                                            |
| **Future pod**          | A pod whose start date is after today, or whose Feature is still New and has no start date in the past. Its members are only **reserved**: they stay in Base until it starts.        |
| **Past pod**            | A pod you have closed.                                                                                                                                                               |
| **Assignment conflict** | A person who appears in two active pods. A person belongs to **one active pod or to Base**.                                                                                          |
| **Local override**      | Anything you change in Pod Viewer (names, dates, members, tags, closures). It is kept beside the TFS data and never written back.                                                    |

---

## Getting started

### 1. Install

Run **Pod Viewer Setup.exe**. It installs for your user only and needs no administrator rights. If Windows SmartScreen appears, choose **More info → Run anyway**. You need access to the TFS server (corporate network or VPN).

### 2. Connect to TFS

Open **Settings → TFS connection**:

1. Paste the URL of your team's **Features board** (it must contain the project and the team).
2. Choose **Windows integrated** authentication, or a **Personal access token** with Work Items Read (Read & Write if you will create Tasks).
3. Select **Save connection & refresh**.

### 3. Choose the scope

In **Settings → Scope**:

- **Area Paths** — one per line; each includes everything below it. Only work in these paths is shown.
- **Base lane** — the board swimlane used for Base (detected automatically when it is called "Base").
- **CM Pod owners** — show only pods owned by the selected people. Selecting nobody shows everyone.

### 4. Add the team

In **Settings → Team members**, select **Add member** for each person in the domain and map their **TFS account** (DOMAIN\user or e-mail). Use **Search TFS** in the dialog, the magnifier on a row (**Find username**), or **Resolve names** to look several people up at once.

> Mapping accounts matters: it is how Pod Viewer recognises people listed on CM POD records and the owners of Tasks.

![Settings](images/settings.png)

### 5. Record skills

Open **Skills → Skills** to build the catalog (for example TypeScript, SQL, Validation), then rate people on the **Members** tab (see [Skills](#skills)).

---

## Overview

The Overview is the home page. At the top are the counts: active pods, future pods, team size, people in Base and assignment conflicts. Each pod card shows its Feature and state, progress of its User Stories and Bugs, its members and its skill tags.

- Select a **pod name** to open its page, or the **panel icon** to preview it on the side.
- **Show past pods** adds closed pods; **Show future pods** adds planned pods.
- The **Base** panel on the right lists available people with their strongest skills. People reserved for a future pod are marked **Reserved for …**.
- Conflicts appear in the Base panel with a link to each pod involved.

![Overview](images/overview.png)

With **Show future pods** on, planned pods appear with a dashed border and their start date:

![Overview with future pods](images/overview-future.png)

### Pods with warnings

If a pod disappears from the board (for example its Feature was moved out of the lane), it is hidden from the cards and a warning bar names it. Its members **stay assigned** until you open the pod and close it.

![Hidden pods warning](images/hidden-pods.png)

### Closing finished pods

When TFS marks a pod's Feature as Resolved or Closed, Pod Viewer asks once whether to close the pod. **Cancel** keeps it open; you can close it later from its page.

![Closure prompt](images/closure-prompt.png)

---

## Timeline

The Timeline shows one row per pod, scrolled to today. Switch between **Days** and **Weeks**.

| Bar      | Meaning                                            |
| -------- | -------------------------------------------------- |
| Solid    | Time elapsed since the pod started                 |
| Dashed   | Remaining time until the expected finish           |
| Dotted   | A future pod's plan, from start to expected finish |
| Red line | Today                                              |

Select a pod name to open its page, or a bar to preview it. Pods without a start date show **Start date needed**.

![Timeline](images/timeline.png)

---

## Base

The Base page lists the **available members** and organises Base work in tabs.

### In Progress (default tab)

Shows what people in Base are working on right now, with **one card per person in Base**. Each card lists the **Active** or **New** work items under which that person owns an **open Task** (any state except Closed, Done, Removed or Resolved), with their Tasks listed directly beneath. If two people work on the same item, it appears on both cards, each with that person's own Tasks. People with nothing open show **No open Tasks**, so it is easy to see who is free.

When the work belongs to an open pod, the item carries the **pod name** — the Base member is giving that pod a hand. This does not make them a pod member.

The list comes from the last Refresh. Who counts as Base is worked out live, so moving someone into a pod removes their card straight away.

![Base — In Progress](images/base-in-progress.png)

**Focus on one person:** select someone in **Available members** to show only their card; the chip stays highlighted and the tab count follows. Select them again, or **Clear**, to show everyone. The selection only affects In Progress, and resets when you leave Base.

![Base — In Progress for one member](images/base-in-progress-member.png)

### Features, User Stories and Bugs

Work prepared for Base: items tagged **BaseReady** in TFS within your Area Paths, leaving out Resolved/Closed work and work already in an open pod. Expand any item to see its children — a Feature shows its User Stories and Bugs, and those show their Tasks. Select a Feature's title to open its own workspace page.

To include something that is not tagged, type its ID in **Add work items by ID** (Features, User Stories or Bugs). Pinned items show a remove icon.

![Base — Features](images/base-features.png)

### Next Features

Features tagged **PodReady**: the candidates for the next pods.

![Base — Next Features](images/base-next-features.png)

> **Tip:** tags must be spelled exactly `BaseReady` or `PodReady` (upper/lower case does not matter). `BaseReadyX` does not count.

---

## Pod page

Open a pod from the Overview or Timeline.

![Pod page](images/pod-page.png)

**Details**

- **Name** — rename the pod locally (the board lane name is the default).
- **Start / Expected finish** — set dates; a start after today turns the pod into a **future pod**. The undo icon restores the TFS expected finish.
- **Feature** — its ID opens TFS; **+** creates Tasks under it.
- **Skill tags** — pick the skills this pod needs from the catalog. Tags show on the Overview card and are stored only on your PC. (They prepare for future staffing suggestions.)

**Pod membership** (expand the section)

- **+ Add members** — choose people from the roster. Anyone in another active pod is moved here (the dialog warns "Moves from …"). For a future pod the button reserves people instead, and they stay where they are until it starts.
- **Keep here** — appears for a person in a conflict; keeps them in this pod and removes them from the other.
- **Return to Base** — removes the person from the pod (**Remove reservation** on a future pod).
- **Use TFS members** — discards your local membership changes.

![Add members](images/add-members.png)

**People not on the team roster** show a warning icon and an **Add to Team Members** button (person icon). It opens the team-member dialog already filled in with their TFS name and account; select **Save** to add them.

![Unmatched member](images/pod-unmatched-member.png)

**Members and Work Items tabs**

- **Members** — one card per person with the work assigned to them in this pod.
- **Work Items** — the pod's User Stories and Bugs; expand them to see their Tasks.

![Pod work items](images/pod-work-items.png)

**Closing a pod** — **Close pod & return members to Base** asks for the actual closure date and returns everyone to Base. A pod that never started can be called off with any date up to today.

---

## Creating Tasks

The **+** next to any Feature, User Story or Bug opens **Create Tasks** for that item:

1. Optionally **Apply template** (default **BUILD + VAL** creates a BUILD:: and a VAL:: Task).
2. Review each **Title**, **Assignee** (people need a mapped TFS account) and **Estimate**.
3. Select **Create tasks**.

Area path, iteration and tags are copied from the parent. Each row reports **created**, **failed** or **uncertain**. Use **Retry failed** for rejected rows; check uncertain rows in TFS first so you do not create duplicates.

![Create Tasks](images/create-tasks.png)

---

## Skills

**Members tab** — each person's ratings: **Learning** (red), **Working** (yellow), **Experienced** (green). Select the pencil to manage a person's skills.

![Skills — members](images/skills-members.png)

**Manage skills** — a grid with one row per skill (the person's rated skills first) and one column per level. Click a cell to set the level; click the ticked cell again to clear it. Select **Save** to keep the changes.

![Skills grid](images/skills-grid.png)

**Skills tab** — add skills to the catalog or remove them. Removing a skill also removes its ratings and pod tags.

![Skills catalog](images/skills-catalog.png)

---

## Settings at a glance

| Section        | Use it to                                                                   |
| -------------- | --------------------------------------------------------------------------- |
| TFS connection | Board URL, authentication, refresh                                          |
| Scope          | Area Paths, Base lane, CM Pod owners                                        |
| Field mapping  | Choose the CM POD fields for members and planned close date if not detected |
| Task templates | Prefix groups used by **Apply template**                                    |
| Appearance     | Follow Windows, Light or Dark                                               |
| Team members   | Roster and TFS accounts                                                     |
| Diagnostics    | Problems found on the board (for example two Features in one lane)          |
| Workspace      | Share settings with the team, sample data                                   |

Pod Viewer also works in a dark theme:

![Dark theme](images/dark-base.png)

---

## Sharing settings with the team

Set Pod Viewer up once and share it: **Settings → Workspace → Share settings**.

![Share settings](images/settings-share.png)

**Export settings…** saves a file (by default `PodViewer-settings.json` in Documents) that you can send to teammates.

| A settings file includes                | A settings file never includes                       |
| --------------------------------------- | ---------------------------------------------------- |
| Board URL                               | Your access token (PAT), even encrypted              |
| Area Paths, Base lane and CM Pod owners | Your authentication choice and theme                 |
| CM POD field mapping                    | Skill ratings                                        |
| Task templates                          | Pods, local names, dates, members, tags and closures |
| Team members (name and TFS account)     | Membership history and pinned Base items             |
| Skills catalog (skill names)            | Any data read from TFS                               |

**Import settings…** opens the file and shows what each section would do, for example _"1 new, 2 matched to existing members"_. Tick the sections you want, or **Select all**, then select **Import settings**.

![Import settings](images/settings-import.png)

How importing works:

- **Board URL, scope and field mapping** replace your current values.
- **Team members** are matched by TFS account. A matched person keeps their skill ratings and pod changes; new people are added.
- **Task templates and skills** are merged by name.
- **Nothing on your PC is deleted**, and your ratings, pods and local planning stay as they are.
- If the file changes the board or the Area Paths, a warning appears: settings are meant for the same domain. Pods refresh from TFS after the import.

> After importing, each person still chooses their own authentication in **Settings → TFS connection** and, if needed, enters their own token.

---

## Common tasks

**Plan the next pod**

1. Tag candidate Features `PodReady` in TFS and refresh; they appear in **Base → Next Features**.
2. When the lane and CM POD exist on the board, open the new pod and set a **Start** date in the future.
3. **Reserve members** for it. They stay in Base (marked _Reserved_) until the start date.
4. On the start date, resolve any conflicts with **Keep here**.

**Resolve an assignment conflict**

Open one of the pods linked in the Base panel, expand **Pod membership** and select **Keep here** on the person (or **Return to Base** in the pod they should leave).

**See who in Base is helping a pod**

Open **Base → In Progress**. Work items labelled with a pod name are pod work where the person on that card owns Tasks. Select a person in **Available members** to see only their work.

**Prepare work for Base**

Tag Features, User Stories or Bugs `BaseReady` in TFS (or add them by ID) and refresh.

---

## Questions

**Does Pod Viewer change my TFS data?** Only when you create Tasks through the Create Tasks dialog. Membership changes, dates, names, tags and closures stay on your PC.

**Why is the In Progress tab empty?** Check that Team Members have TFS accounts mapped, that the Tasks are open and assigned to people currently in Base, that their parent item is **Active** or **New**, and that it is inside your Area Paths. Then select **Refresh**. If a person is highlighted in **Available members**, select them again to show everyone.

**Why can't I see a pod?** Check the CM Pod owner filter and Area Paths, turn on **Show past pods** or **Show future pods**, and look for the warning bar about hidden pods.

**Why is someone shown as unmatched?** Their CM POD identity does not match any Team Member. Use **Add to Team Members** on the pod page, or map their account in Settings.

**Can I use it offline?** Yes. The last successful refresh stays available; the footer shows when you are offline.

**Where is my data?** In `%APPDATA%\PodViewer` on your PC. The access token is encrypted for your Windows account.

**Can I give my setup to a new colleague?** Yes: **Settings → Workspace → Export settings…**, and they use **Import settings…**. The file never contains your token, ratings or local planning (see [Sharing settings with the team](#sharing-settings-with-the-team)).
