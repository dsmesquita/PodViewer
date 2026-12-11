# Pod Viewer

A local Windows desktop workspace for one delivery domain. It reads a TFS Features board and its linked CM POD records, turns each board lane into a temporary **pod**, and keeps everyone else in **Base**. Managers use it to see who is where, plan future pods, track what Base is working on, record skills and create Tasks.

Planning is local. **Creating Tasks under a reviewed parent is the only write to TFS**; every other call is a read.

For a guided tour with screenshots, see the [user guide](docs/PodViewer-User-Guide.md).

![Overview](docs/images/overview.png)

## Install

Run the installer from `release/` (for example `Pod Viewer 0.8.1 Setup.exe`). It installs per user and needs no administrator rights; it is unsigned, so Windows SmartScreen may ask you to choose **More info → Run anyway**. Upgrading keeps your data.

Your machine must reach the TFS server (corporate network or VPN), and Windows must trust its HTTPS certificate.

## Set up

1. **Settings → TFS connection:** paste the team's Features board URL (it must include the project and team), choose Windows integrated authentication or a PAT with Work Items (Read; Read & Write to create Tasks), then **Save connection & refresh**.
2. **Scope:** list the Area Paths to include, one per line (descendants are included). Choose the Base lane if it is not detected, and pick the CM Pod owners whose pods you manage. Renato Ribeiro is selected automatically when exactly one matching identity is found; no owner selected means everyone.
3. **Team members:** add the whole domain roster and map each person's TFS account (DOMAIN\user or email) with **Search TFS**, **Find username** or **Resolve names**. Mapped accounts let the app match imported pod membership and Task owners.
4. **Field mapping and task templates:** map the CM POD member and Planned Close Date fields if they are not detected, and adjust Task templates (default BUILD + VAL).
5. **Skills:** build the skills catalog and rate people (see below).

## How it works

**Pods.** Every named board swimlane except Base holds one Feature; that Feature links to one CM POD, which supplies the owner, members (Pod Member fields), created date and planned close date. Linked User Stories and Bugs are read across iterations. Multiple Features in a lane or multiple CM POD links are reported in Settings → Diagnostics.

**Phases.** A pod is:

- **Past** once you close it.
- **Future** when its start date is after today, or its Feature is New and its start date is not already past.
- **Active** otherwise, including pods missing from the board.

The start date is the one you set on the pod page, otherwise the CM POD creation date. Future pods only **reserve** people: they stay in Base until the pod starts.

**One active pod or Base.** A person belongs to one active pod or to Base. Imported TFS membership is never rewritten. Someone imported into two active pods is an **assignment conflict**, shown in the Base panel with links to both pods; **Keep here** resolves it. Adding someone to an active pod moves them out of their other active pod. Owning a Task in a pod does not make a Base member part of it.

**Warnings.** A pod that disappears from the board is hidden from the pod cards behind a warning bar that links to it. Its members stay assigned until you close it. Filters (owners, Area Paths, past/future) never release anyone from a pod.

**Local overrides.** Pod names, dates, members, skill tags and closures are kept as local overrides beside the TFS snapshot. **Use TFS members** and **Use TFS expected finish** drop them again.

## Pages

**Overview.** Summary counts, pod cards (Feature, state, progress, members and skill tags) and the Base panel with conflicts and available people. **Show past pods** and **Show future pods** add closed and planned pods. Each card opens the pod page; its panel icon previews it.

**Timeline.** One row per pod in days or weeks, opened at today: solid bars are elapsed time, dashed bars the expected remainder, dotted bars a future pod's plan. Click a name to open the pod or a bar to preview it.

**Base.** People without an active pod (reserved people are marked), then tabs:

| Tab                                      | Shows                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **In Progress** (default)                | A card per person in Base, listing the **Active** or **New** work items under which they own open Tasks, each with those Tasks beneath it. Work belonging to an open pod is labelled with the pod name; people with nothing open show "No open Tasks". Select a person in **Available members** to show only their card; select them again (or **Clear**) to show everyone. |
| **Features**, **User Stories**, **Bugs** | Work tagged `BaseReady`, plus items you pin with **Add work items by ID**.                                                                                                                                                                                                                                                                                                  |
| **Next Features**                        | Features tagged `PodReady`, ready to become the next pods.                                                                                                                                                                                                                                                                                                                  |

Tags match exactly and ignore case. Every tab is limited to the selected Area Paths; the tagged tabs leave out Resolved/Closed work and work already in an open pod. Items expand inline to their children; a Feature's title opens its workspace.

**Pod page.** Rename the pod, set start and expected finish dates, add skill tags from the catalog, and manage membership: **Add members** (or **Reserve members** for a future pod), **Keep here**, **Return to Base**, and **Add to Team Members** for a CM POD member who is not on the roster. **Members** lists each person's assigned work; **Work Items** shows the hierarchy. **Close pod & return members to Base** records the closure; a pod that has not started can be called off with any date up to today. When TFS resolves the Feature, the app asks once whether to close the pod.

**Creating Tasks.** The **+** on any parent opens a dialog for that parent: apply a template, review titles, assignees and estimates, then **Create tasks**. Area, iteration and tags are inherited from a fresh read of the parent. Each row reports created, failed or uncertain; check uncertain rows in TFS before retrying.

**Skills.** The **Members** tab shows ratings as Learning (red), Working (yellow) and Experienced (green). **Manage skills** opens a grid with one row per skill (rated ones first) and a column per level: click a cell to set a level, click the checked cell to clear it. The **Skills** tab manages the catalog; removing a skill also removes its ratings and pod tags.

**Settings.** Connection, scope, field mapping, task templates, appearance (follow Windows, Light or Dark), team members, import diagnostics and workspace tools (sharing settings, sample data).

**Sharing settings.** Settings → Workspace → **Export settings…** saves a `PodViewer-settings.json` file that a teammate opens with **Import settings…**.

- **Included:** board URL; Area Paths, Base lane and CM Pod owners; field mapping; task templates; Team members (name, TFS account and identity); the skills catalog.
- **Never included:** the PAT or its encrypted form, the authentication choice, the theme, skill ratings, pods, local overrides (names, dates, members, tags, closures), membership history, pinned Base items or any TFS snapshot. The file is built from a fixed list of allowed fields, and import reads back only those fields, ignoring anything else in the file.
- **Import** shows each section with a summary and a **Select all** option; only the ticked sections apply. Board URL, scope and field mapping replace the local values. Team members are matched by TFS account or identity (or by name when neither has one): matches keep their local identity, so ratings and pod changes stay attached, and newcomers are added. Templates and skills merge by name. Nothing on the PC is deleted.
- If the board or Area Paths change, the dialog warns that settings are meant for the same domain, and pods refresh from TFS after the import. Each person still enters their own PAT.

## What TFS sees

Refresh reads the board, team area settings, work-item types and fields, and runs read-only WIQL queries for: Features in the selected Area Paths; work tagged `BaseReady`/`PodReady`; and open Tasks assigned to mapped Team Members (with their parents). Expanding an item reads its children. The only POSTs are those WIQL queries and the reviewed Task creation. Dates use the Europe/Lisbon calendar.

## Storage and security

Data lives in `%APPDATA%\PodViewer`: `workspace.json` holds the TFS snapshot, local overrides, roster, skills and membership history; `connection.json` holds connection preferences and a DPAPI-encrypted PAT that never returns to the renderer and only works for your Windows account on that machine. Exported settings files are built in main from the saved workspace and never read `connection.json`. Back up the folder while the app is closed. The last successful snapshot stays available offline. Use a separate workspace for a different domain.

Older workspaces migrate automatically (currently to version 4). Shared editing, automatic staffing recommendations (pod skill tags prepare for them) and historical TFS reconstruction are not included.

## Development

Requires Node.js 22 or newer: `npm install`, then `npm run dev`.

| Command                                | Does                                                                                                                                                                                                                                                                        |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev:mock` / `npm run dev:web` | Electron, or the renderer in a browser at http://localhost:5180, against the git-ignored `mock/` folder of fictional data (seeded on first start; see `mock/README.md`). Mock mode never contacts a server or touches `%APPDATA%\PodViewer`, and packaged builds ignore it. |
| `npm run mock:reset`                   | Discards mock edits (`-- --all` deletes the folder so it is re-seeded).                                                                                                                                                                                                     |
| `npm run check`                        | Type checks, ESLint and unit tests (Vitest).                                                                                                                                                                                                                                |
| `npm run build`                        | Builds the Electron app into `out/`.                                                                                                                                                                                                                                        |
| `npm run test:e2e`                     | Builds, then `scripts/smoke.cjs` drives the real app against a fake TFS server with a disposable profile and asserts that only reviewed writes occur. On headless Linux use `xvfb-run -a node scripts/smoke.cjs`.                                                           |
| `npm run dist`                         | Check, end-to-end test and package the Windows installer into `release/`.                                                                                                                                                                                                   |
| `npm run format`                       | Prettier.                                                                                                                                                                                                                                                                   |

Code layout: `src/shared/model.ts` holds the domain rules, `src/shared/api.ts` the typed IPC contract, `src/main/` the TFS reader, handlers, persistence and mock backend, and `src/renderer/src/` the React UI (`pages/`, `hooks/`, `app/`, `ui/`, `styles/`). See `AGENTS.md` for conventions.

## Release history

- **0.8.1** — Base **In Progress** is organised by member, includes **New** work items as well as Active ones, and filters to one person when you select them in **Available members** (select again to clear).
- **0.8.0** — **Export settings** and **Import settings** in Settings → Workspace, for sharing setup with the team: never the PAT, ratings or local planning; import previews each section, offers Select all, and merges without deleting anything.
- **0.7.1** — Base **In Progress** tab (default): Active work items with open Tasks owned by Base members, labelled when they belong to a pod. Refresh adds a read-only query for Team Members' open Tasks.
- **0.7.0** — Full-window layout with a fixed footer. Base tabs for `BaseReady` Features, User Stories and Bugs and `PodReady` Next Features, with inline expansion. Future pods and reservations, **Show future pods**, planned timeline bars. One active pod or Base, with conflicts resolved by Keep here. Pods with warnings hidden until closed. **Add to Team Members** from a pod, pod skill tags, skills grid. Removed the hard-coded 16 November 2026 first-import start (workspace version 4).
- **0.6** — Company catalog blue and a theme choice (follow Windows, Light, Dark). 0.6.1: Refresh skips deleted or inaccessible work items instead of failing.
- **0.5** — Restructured app, mock data mode, refreshed header/footer status, breadcrumbs, named confirmations.
- **0.4** — Pod page opens on Members with per-person work; Add members dialog; Learning/Working/Experienced skill levels.
- **0.3** — Pods show their single Feature; Bugs and User Stories expand to Tasks; + opens task creation; icon controls with tooltips (workspace version 3).
- **0.2** — Top navigation, Area Paths, Base with manual IDs, identity lookup, task templates and creation (workspace version 2).
