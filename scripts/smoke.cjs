const { _electron: electron } = require("playwright");
const { mkdtemp, readFile, rm, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
(async () => {
  const dir = await mkdtemp(join(tmpdir(), "pod-viewer-e2e-"));
  let app;
  let port;
  const requests = [];
  let taskWrites = 0;
  // Set later to move Pod Two's Feature off its lane, so the pod goes missing.
  let podTwoLeft = false;
  const created = new Map();
  const fixture = (id, type, title, extra = {}) => ({
    id,
    fields: {
      "System.Title": title,
      "System.State": "New",
      "System.WorkItemType": type,
      "System.AreaPath": "Product",
      ...extra,
    },
  });
  const server = http.createServer((req, res) => {
    requests.push([req.method, req.url]);
    let value;
    const base = `http://127.0.0.1:${port}/Products/Product/_apis/wit/workitems/`;
    if (req.method === "POST" && req.url.includes("/wiql")) {
      // Read-only queries: Features by area, BaseReady/PodReady work by tag, and
      // Team Members' open Tasks.
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        res.setHeader("content-type", "application/json");
        const ids = body.includes("= 'Task'")
          ? [46]
          : body.includes("System.Tags")
            ? [40, 41]
            : [10, 11];
        res.end(JSON.stringify({ workItems: ids.map((id) => ({ id })) }));
      });
      return;
    }
    if (req.method === "POST" && req.url.includes("/workitems/$Task")) {
      taskWrites++;
      if (taskWrites === 2) {
        res.writeHead(400);
        res.end("Fixture rejection");
        return;
      }
      value = {
        id:
          50 +
          requests.filter(
            ([method, url]) =>
              method === "POST" && url.includes("/workitems/$Task"),
          ).length,
        fields: {
          "System.Title": "Created task",
          "System.State": "New",
          "System.WorkItemType": "Task",
          "System.AreaPath": "Product",
          "System.IterationPath": "Product\\Sprint",
        },
      };
      created.set(value.id, value);
    } else if (
      [...created.keys()].some((id) =>
        req.url.includes("/workitems/" + id + "?"),
      )
    ) {
      value = created.get(Number(req.url.match(/workitems\/(\d+)/)[1]));
    } else if (req.url.includes("/workitems/10?")) {
      value = {
        id: 10,
        fields: {
          "System.Title": "Fixture feature",
          "System.State": "Active",
          "System.WorkItemType": "Feature",
          "System.AreaPath": "Product",
          "System.IterationPath": "Product\\Sprint",
          "System.Tags": "Test",
        },
        relations: [30, ...created.keys()].map((id) => ({
          rel: "System.LinkTypes.Hierarchy-Forward",
          url: base + id,
        })),
      };
    } else if (req.url.includes("/workitems/30?"))
      value = {
        id: 30,
        fields: {
          "System.Title": "Fixture story",
          "System.State": "Active",
          "System.WorkItemType": "Bug",
          "System.AreaPath": "Product",
          "System.AssignedTo": {
            id: "ana",
            displayName: "Ana",
            uniqueName: "DOMAIN\\ana",
          },
        },
        relations: [
          { rel: "System.LinkTypes.Hierarchy-Forward", url: base + "31" },
        ],
      };
    else if (req.url.includes("/workitems/31?"))
      value = {
        id: 31,
        fields: {
          "System.Title": "Fixture task",
          "System.State": "New",
          "System.WorkItemType": "Task",
          "System.AreaPath": "Product",
          "System.AssignedTo": {
            id: "miguel",
            displayName: "Miguel",
            uniqueName: "DOMAIN\\miguel",
          },
        },
      };
    else if (req.url.includes("/identities?"))
      value = {
        value: [
          {
            id: "miguel",
            providerDisplayName: "Miguel",
            isActive: true,
            properties: {
              Domain: { $value: "DOMAIN" },
              Account: { $value: "miguel" },
            },
          },
        ],
      };
    else if (req.url.includes("/workitems/11?"))
      value = {
        id: 11,
        fields: {
          "System.Title": "Second feature",
          "System.WorkItemType": "Feature",
          "System.State": "Active",
          "System.AreaPath": "Product",
        },
      };
    else if (req.url.includes("/workitems/40?"))
      value = {
        ...fixture(40, "User Story", "Base story", {
          "System.Tags": "BaseReady",
        }),
        relations: [
          { rel: "System.LinkTypes.Hierarchy-Forward", url: base + "44" },
        ],
      };
    else if (req.url.includes("/workitems/41?"))
      value = fixture(41, "Feature", "Next feature", {
        "System.Tags": "PodReady",
      });
    else if (req.url.includes("/workitems/44?"))
      value = fixture(44, "Task", "Base task");
    else if (req.url.includes("/workitems/45?"))
      value = fixture(45, "Bug", "Pinned bug");
    else if (req.url.includes("/workitems?ids=46&"))
      value = {
        value: [
          {
            ...fixture(46, "Task", "Base support task", {
              "System.State": "Active",
              "System.AssignedTo": {
                id: "bea",
                displayName: "Bea",
                uniqueName: "DOMAIN\\bea",
              },
            }),
            relations: [
              { rel: "System.LinkTypes.Hierarchy-Reverse", url: base + "30" },
            ],
          },
        ],
      };
    else if (req.url.includes("/workitems?ids=30&"))
      value = {
        value: [
          fixture(30, "Bug", "Fixture story", { "System.State": "Active" }),
        ],
      };
    else if (req.url.includes("/workitems?ids=40"))
      value = {
        value: [
          fixture(40, "User Story", "Base story", {
            "System.Tags": "BaseReady",
          }),
          fixture(41, "Feature", "Next feature", {
            "System.Tags": "PodReady",
          }),
        ],
      };
    else if (req.url.includes("/boards/"))
      value = {
        id: "board",
        rows: [
          { id: "pod", name: "Pod One" },
          { id: "second", name: "Pod Two" },
          { id: "base", name: "Base Lane" },
        ],
        fields: {
          "System.AreaPath": "Product",
          rowField: { referenceName: "WEF.Row" },
          columnField: { referenceName: "WEF.Column" },
        },
      };
    else if (req.url.includes("teamfieldvalues"))
      value = {
        field: { referenceName: "System.AreaPath" },
        values: [{ value: "Product", includeChildren: true }],
      };
    else if (req.url.includes("/wiql"))
      value = { workItems: [{ id: 10 }, { id: 11 }] };
    else if (req.url.includes("/workitems?"))
      value = {
        value: req.url.includes("ids=10")
          ? [
              {
                id: 10,
                fields: {
                  "System.AreaPath": "Product",
                  "System.Title": "Fixture feature",
                  "System.State": "Active",
                  "System.WorkItemType": "Feature",
                  "WEF.Row": "Pod One",
                  "WEF.Column": "Doing",
                },
                relations: [
                  { rel: "System.LinkTypes.Related", url: base + "20" },
                  {
                    rel: "System.LinkTypes.Hierarchy-Forward",
                    url: base + "30",
                  },
                ],
              },
              {
                id: 11,
                fields: {
                  "System.Title": "Second feature",
                  "System.WorkItemType": "Feature",
                  "System.State": "Active",
                  "System.AreaPath": "Product",
                  "WEF.Row": podTwoLeft ? "" : "Pod Two",
                },
                relations: [
                  { rel: "System.LinkTypes.Related", url: base + "21" },
                ],
              },
            ]
          : [
              {
                id: 20,
                fields: {
                  "System.AreaPath": "Product",
                  "System.Title": "Fixture CM Pod",
                  "System.State": "New",
                  "System.WorkItemType": "CM POD",
                  "System.AssignedTo": {
                    id: "leader",
                    displayName: "Renato Ribeiro",
                  },
                  "Custom.Member1": {
                    id: "ana",
                    displayName: "Ana",
                    uniqueName: "DOMAIN\\ana",
                  },
                  "Custom.Member2": {
                    id: "rita",
                    displayName: "Rita",
                    uniqueName: "DOMAIN\\rita",
                  },
                  "System.CreatedDate": "2026-11-16T12:00:00Z",
                },
              },
              {
                id: 21,
                fields: {
                  "System.Title": "Second pod",
                  "System.WorkItemType": "CM POD",
                  "System.AreaPath": "Product",
                  "System.State": "Active",
                  "System.AssignedTo": {
                    id: "leader",
                    displayName: "Renato Ribeiro",
                  },
                  "Custom.Member1": {
                    id: "miguel",
                    displayName: "Miguel",
                    uniqueName: "DOMAIN\\miguel",
                  },
                  "System.CreatedDate": "2026-11-16T12:00:00Z",
                },
              },
              {
                id: 30,
                fields: {
                  "System.AreaPath": "Product",
                  "System.Title": "Fixture story",
                  "System.State": "Active",
                  "System.WorkItemType": "Bug",
                  "System.AssignedTo": {
                    id: "ana",
                    displayName: "Ana",
                    uniqueName: "DOMAIN\\ana",
                  },
                },
              },
            ],
      };
    else if (req.url.includes("/fields"))
      value = {
        value: [
          { name: "Pod Member 1", referenceName: "Custom.Member1" },
          { name: "Pod Member 2", referenceName: "Custom.Member2" },
        ],
      };
    else if (req.url.includes("workitemtypes"))
      value = { value: [{ name: "CM POD" }] };
    else {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(value));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  port = server.address().port;
  try {
    async function launch() {
      app = await electron.launch({
        args: [
          "--no-sandbox",
          "--user-data-dir=" + dir,
          resolve("out/main/index.js"),
        ],
        env: { ...process.env, ELECTRON_DISABLE_SANDBOX: "1" },
      });
      return app.firstWindow();
    }
    let page = await launch();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const nav = (name) =>
      page
        .getByRole("navigation", { name: "Main" })
        .getByRole("button", { name, exact: true });
    await nav("Settings").click();
    await page
      .getByLabel("Features board URL")
      .fill(
        `http://127.0.0.1:${port}/Products/Product/_boards/board/t/Domain/Features`,
      );
    await page
      .getByRole("button", { name: "Save connection & refresh" })
      .click();
    await page.getByText("Renato Ribeiro", { exact: true }).waitFor();
    // The footer stays at the bottom of the window and only <main> scrolls.
    const layout = () =>
      page.evaluate(() => {
        const d = globalThis.document;
        d.querySelector("main").scrollTop = 1e6;
        return {
          footer: Math.round(
            d.querySelector("footer").getBoundingClientRect().bottom,
          ),
          header: Math.round(
            d.querySelector("header").getBoundingClientRect().top,
          ),
          height: globalThis.innerHeight,
        };
      });
    const checkLayout = async () => {
      const box = await layout();
      assert.equal(box.footer, box.height, "footer is pinned to the bottom");
      assert.equal(box.header, 0, "header stays in view");
    };
    await checkLayout();
    const button = (name) => page.getByRole("button", { name, exact: true });
    const dialog = () => page.getByRole("dialog").last();
    const inDialog = (name) =>
      dialog().getByRole("button", { name, exact: true });
    const memberCard = (name) =>
      page
        .locator(".member-card")
        .filter({ has: page.getByRole("heading", { name, exact: true }) });
    await button("Add member").click();
    await dialog().getByLabel("Full name").fill("Ana");
    await dialog().getByLabel("TFS account (optional)").fill("DOMAIN\\ana");
    await inDialog("Save").click();
    await button("Add member").click();
    await dialog().getByLabel("Search TFS by name or account").fill("Miguel");
    await inDialog("Search TFS").click();
    await inDialog("Miguel · DOMAIN\\miguel").click();
    await inDialog("Save").click();
    // In no pod, so Bea stays in Base.
    await button("Add member").click();
    await dialog().getByLabel("Full name").fill("Bea");
    await dialog().getByLabel("TFS account (optional)").fill("DOMAIN\\bea");
    await inDialog("Save").click();
    await nav("Overview").click();
    await checkLayout();
    await button("Open pod details for Pod One").click();
    await page.getByRole("dialog", { name: "Pod details" }).waitFor();
    assert(!page.url().includes("#pod/"));
    await button("Close").click();
    await button("Pod One").click();
    await page.waitForFunction(() =>
      globalThis.location.hash.startsWith("#pod/"),
    );
    assert.equal(await page.getByLabel("Show past pods").count(), 0);
    assert.equal(
      await page.getByRole("tab", { name: "Members", selected: true }).count(),
      1,
    );
    assert.equal(
      await page
        .getByRole("button", { name: /^Pod membership/ })
        .getAttribute("aria-expanded"),
      "false",
    );
    // An unmatched CM POD member can join Team Members from the pod.
    await page.getByRole("button", { name: /^Pod membership/ }).click();
    await button("Add Rita to Team Members").click();
    assert.equal(await dialog().getByLabel("Full name").inputValue(), "Rita");
    assert.equal(
      await dialog().getByLabel("TFS account (optional)").inputValue(),
      "DOMAIN\\rita",
    );
    await inDialog("Save").click();
    await page
      .locator(".fui-ToastTitle")
      .getByText("Rita added to Team Members", { exact: true })
      .waitFor();
    assert.equal(await button("Add Rita to Team Members").count(), 0);
    await memberCard("Ana")
      .getByText("Fixture story", { exact: true })
      .waitFor();
    assert.equal(await memberCard("Miguel").count(), 0);
    await button("Add members").click();
    await dialog()
      .getByLabel(/Miguel/)
      .check();
    await inDialog("Cancel").click();
    assert.equal(await memberCard("Miguel").count(), 0);
    await button("Add members").click();
    await dialog()
      .getByLabel(/Miguel/)
      .check();
    await inDialog("Add members").click();
    await memberCard("Miguel")
      .getByText("Fixture task", { exact: true })
      .waitFor();
    assert.equal(
      await memberCard("Ana")
        .getByText("Fixture task", { exact: true })
        .count(),
      0,
    );
    await page.getByRole("tab", { name: "Work Items" }).click();
    await button("Expand Tasks").click();
    await page.getByText("Fixture task", { exact: true }).waitFor();
    const task = page.locator(".task-row").filter({ hasText: "Fixture task" });
    assert.equal(await task.getByRole("button").count(), 0);
    assert.equal(await task.locator(".type-task").innerText(), "Task");

    await app.evaluate(({ shell }) => {
      shell.openExternal = async (url) => {
        globalThis.__lastOpened = url;
      };
    });
    await page.getByRole("link", { name: "#10", exact: true }).click();
    assert(
      (await app.evaluate(() => globalThis.__lastOpened)).endsWith(
        "/_workitems/edit/10",
      ),
    );
    await page
      .getByRole("button", { name: "Create tasks for #10", exact: true })
      .click();
    await page
      .getByRole("button", { name: "BUILD + VAL", exact: true })
      .click();
    await inDialog("Create tasks").click();
    await page
      .getByRole("status")
      .filter({ hasText: "Row 1: created" })
      .waitFor();
    assert.equal(
      await dialog().getByLabel("Task title 1").inputValue(),
      "VAL:: Fixture feature",
    );
    assert.equal(await dialog().getByLabel("Task title 2").count(), 0);
    await inDialog("Retry failed").click();
    await inDialog("Close").click();
    assert.equal(taskWrites, 3);
    await page.getByRole("link", { name: "#51", exact: true }).waitFor();
    await page.getByRole("link", { name: "#53", exact: true }).waitFor();
    await page.getByLabel("Pod name").fill("Local pod name");
    await nav("Overview").click();
    await page.getByText("Local pod name", { exact: true }).waitFor();
    await nav("Timeline").click();
    await page.locator(".timeline").waitFor();
    // A later start makes Pod Two a future pod, shown only on request.
    const inDays = (days) =>
      new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    await nav("Overview").click();
    await button("Pod Two").click();
    await page.waitForFunction(() =>
      globalThis.location.hash.startsWith("#pod/"),
    );
    await page.getByLabel("Start", { exact: true }).fill(inDays(30));
    await nav("Overview").click();
    await page.getByText("Local pod name", { exact: true }).waitFor();
    assert.equal(await button("Pod Two").count(), 0);
    await page.getByLabel("Show future pods").check();
    await button("Pod Two").waitFor();
    await page.getByText(/^Future · starts/).waitFor();
    await nav("Timeline").click();
    await page.locator(".bar.planned").waitFor();
    await nav("Overview").click();
    await page.getByLabel("Show future pods").uncheck();
    // When its Feature leaves the lane, Pod Two is hidden with a warning until closed.
    podTwoLeft = true;
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await page.getByText(/^1 pod is hidden because of warnings/).waitFor();
    await page.getByLabel("Show future pods").check();
    assert.equal(
      await page.locator(".pod-card").filter({ hasText: "Pod Two" }).count(),
      0,
    );
    await page.getByLabel("Show future pods").uncheck();
    await button("Pod Two").click();
    await page.waitForFunction(() =>
      globalThis.location.hash.startsWith("#pod/"),
    );
    await page
      .getByRole("button", { name: "Close pod & return members to Base" })
      .click();
    await inDialog("Close pod").click();
    await page.getByText(/^Closed \d{4}-\d{2}-\d{2}$/).waitFor();
    await nav("Overview").click();
    await page.getByText("Local pod name", { exact: true }).waitFor();
    assert.equal(await page.getByText(/hidden because of warnings/).count(), 0);
    await nav("Settings").click();
    await page.locator("textarea").fill("Product\nProduct\\Other");
    await page.locator("textarea").press("Tab");
    assert((await page.locator("textarea").inputValue()).includes("\n"));
    await page.getByRole("radio", { name: "Dark", exact: true }).check();
    const colorScheme = () =>
      page.evaluate(
        () => globalThis.document.documentElement.style.colorScheme,
      );
    assert.equal(await colorScheme(), "dark");
    await nav("Skills").click();
    await page.getByRole("tab", { name: "Skills", exact: true }).click();
    await button("Add skill").click();
    await dialog().getByLabel("Skill name").fill("Validation");
    await inDialog("Save").click();
    await page.getByRole("tab", { name: "Members", exact: true }).click();
    await button("Manage skills for Ana").click();
    const cell = () =>
      dialog().getByRole("button", {
        name: "Validation: Experienced",
        exact: true,
      });
    await cell().click();
    assert.equal(await cell().getAttribute("aria-pressed"), "true");
    await inDialog("Cancel").click();
    assert.equal(
      await memberCard("Ana")
        .getByText(/Validation/)
        .count(),
      0,
    );
    await button("Manage skills for Ana").click();
    await dialog()
      .getByRole("button", { name: "Validation: Learning", exact: true })
      .click();
    await cell().click();
    assert.equal(
      await dialog()
        .getByRole("button", { name: "Validation: Learning", exact: true })
        .getAttribute("aria-pressed"),
      "false",
    );
    await inDialog("Save").click();
    await memberCard("Ana")
      .locator(".level-4")
      .filter({ hasText: "Validation" })
      .waitFor();
    await nav("Base").click();
    // In Progress opens first: Bea, in Base, supports Pod One's Bug with an open Task.
    await page
      .getByRole("tab", { name: "In Progress (1)", selected: true })
      .waitFor();
    const support = memberCard("Bea").locator(".member-work").filter({
      hasText: "Fixture story",
    });
    await support
      .locator(".panel-label")
      .getByText("Local pod name", { exact: true })
      .waitFor();
    await support.getByText("Base support task", { exact: true }).waitFor();
    // A member chip toggles a filter on In Progress.
    const chip = page
      .getByRole("list", { name: "Filter In Progress by member" })
      .getByRole("button", { name: /Bea/ });
    await chip.click();
    assert.equal(await chip.getAttribute("aria-pressed"), "true");
    await page.getByText("Showing Bea's work", { exact: true }).waitFor();
    await chip.click();
    assert.equal(await chip.getAttribute("aria-pressed"), "false");
    assert.equal(await page.getByText("Showing Bea's work").count(), 0);
    await page.getByRole("tab", { name: "User Stories (1)" }).click();
    await button("Expand Tasks").click();
    await page.getByText("Base task", { exact: true }).waitFor();
    await page.getByLabel("Add work items by ID").fill("45");
    await button("Add by ID").click();
    await page.getByRole("tab", { name: "Bugs (1)" }).click();
    await page.getByText("Pinned bug", { exact: true }).waitFor();
    await page.getByRole("tab", { name: "Next Features (1)" }).click();
    await button("Next feature").click();
    await page.waitForFunction(() =>
      globalThis.location.hash.startsWith("#feature/41"),
    );
    await page.getByText("No child work items yet.", { exact: true }).waitFor();
    await nav("Base").click();
    await checkLayout();
    await page
      .getByRole("button", { name: "Full screen", exact: true })
      .first()
      .click();
    assert(await page.locator("header").isHidden());
    await page.keyboard.press("Escape");
    assert(await page.locator("header").isVisible());
    await nav("Overview").click();
    await button("Local pod name").press("Enter");
    await page.waitForFunction(() =>
      globalThis.location.hash.startsWith("#pod/"),
    );
    await page.getByRole("combobox", { name: "Add skill tags" }).click();
    await page.getByRole("option", { name: "Validation", exact: true }).click();
    await nav("Overview").click();
    await page
      .locator(".pod-card")
      .filter({ hasText: "Local pod name" })
      .getByText("Validation", { exact: true })
      .waitFor();
    assert.equal(errors.length, 0);
    await page.waitForTimeout(300);
    await app.close();
    app = null;
    const saved = JSON.parse(
      await readFile(join(dir, "workspace.json"), "utf8"),
    );
    assert.equal(saved.version, 4);
    assert.equal(saved.overrides["board:cm20"].name, "Local pod name");
    assert.deepEqual(saved.overrides["board:cm20"].tags, ["Validation"]);
    assert.equal(saved.roster.length, 4);
    assert.equal(saved.levels[saved.roster[0].id].Validation, 4);
    assert.equal(saved.overrides["board:cm20"].members.length, 3);
    assert.deepEqual(saved.overrides["board:cm21"].members, []);
    assert(saved.overrides["board:cm21"].closed);
    assert.deepEqual(saved.manualIds, [45]);
    assert.deepEqual(
      saved.nextFeatures.map((i) => i.id),
      [41],
    );
    assert.deepEqual(
      saved.inProgress.map((i) => [i.id, i.children.map((t) => t.id)]),
      [[30, [46]]],
    );
    assert(
      requests.every(
        ([method, url]) =>
          method === "GET" ||
          (method === "POST" &&
            (url.includes("/wiql") || url.includes("/workitems/$Task"))),
      ),
    );
    await new Promise((r) => server.close(r));
    page = await launch();
    await page.getByText("Local pod name", { exact: true }).waitFor();
    assert.equal(await colorScheme(), "dark");
    await page
      .locator(".app-messages")
      .filter({ hasText: /fetch|ERR|connect|reach/i })
      .waitFor();
    await page.getByText("Local pod name", { exact: true }).click();
    await page
      .getByRole("button", { name: "Close pod & return members to Base" })
      .click();
    await page.getByLabel("Actual closure date").fill("2026-11-17");
    await inDialog("Close pod").click();
    await page.getByText("Closed 2026-11-17", { exact: true }).waitFor();
    await nav("Overview").click();
    await page.getByLabel("Show past pods").check();
    await page.getByText("Local pod name", { exact: true }).waitFor();

    // Settings files: never the PAT or local planning; imports merge chosen sections.
    await nav("Settings").click();
    const usePat = process.platform === "win32"; // DPAPI-backed encryption
    if (usePat) {
      await page.getByLabel("Authentication").selectOption("pat");
      await page.getByLabel("Personal access token").fill("smoke-pat-value");
      await page
        .getByRole("button", { name: "Save connection & refresh" })
        .click();
      await page
        .locator(".fui-ToastTitle")
        .getByText("Connection settings saved", { exact: true })
        .waitFor();
    }
    const connectionBefore = await readFile(
      join(dir, "connection.json"),
      "utf8",
    );
    const exported = join(dir, "exported-settings.json");
    const crafted = join(dir, "crafted-settings.json");
    await writeFile(
      crafted,
      JSON.stringify({
        format: "pod-viewer-settings",
        version: 1,
        exportedAt: new Date().toISOString(),
        pat: "injected-token",
        settings: {
          cipher: "injected-token",
          team: [
            { name: "Carla", account: "DOMAIN\\carla" },
            {
              name: "Ana Renamed",
              account: "domain\\ANA",
              pat: "injected-token",
            },
          ],
          skills: ["SQL", "validation"],
          templates: [{ name: "REVIEW", prefixes: ["REVIEW"] }],
        },
      }),
    );
    await app.evaluate(
      ({ dialog }, paths) => {
        dialog.showSaveDialog = async () => ({
          canceled: false,
          filePath: paths.exported,
        });
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [paths.crafted],
        });
      },
      { exported, crafted },
    );
    await button("Export settings…").click();
    await page
      .locator(".fui-ToastTitle")
      .getByText(/^Settings exported to /)
      .waitFor();
    const shared = await readFile(exported, "utf8");
    const cipher = JSON.parse(connectionBefore).cipher;
    if (usePat) assert(cipher, "the PAT was stored");
    assert(!shared.includes("smoke-pat-value"));
    if (cipher) assert(!shared.includes(cipher));
    for (const key of ["cipher", "levels", "overrides", "pods", "history"])
      assert(!shared.includes(`"${key}"`), `export leaks ${key}`);
    assert.deepEqual(
      JSON.parse(shared).settings.team.map((m) => m.name),
      ["Ana", "Miguel", "Bea", "Rita"],
    );
    await button("Import settings…").click();
    await dialog().getByText("1 new, 1 matched to existing members").waitFor();
    await dialog().getByLabel("Select all").check();
    await inDialog("Import settings").click();
    await page
      .locator(".fui-ToastTitle")
      .getByText("Settings imported", { exact: true })
      .waitFor();
    await page.getByText("Carla", { exact: true }).waitFor();
    await page.getByText("Ana Renamed", { exact: true }).waitFor();
    assert.equal(errors.length, 0);
    await page.waitForTimeout(300);
    await app.close();
    app = null;
    const after = JSON.parse(
      await readFile(join(dir, "workspace.json"), "utf8"),
    );
    const afterText = JSON.stringify(after);
    assert(!afterText.includes("injected-token"));
    assert.equal(
      await readFile(join(dir, "connection.json"), "utf8"),
      connectionBefore,
      "import never touches the connection or PAT",
    );
    assert.deepEqual(
      after.roster.map((m) => m.name),
      ["Ana Renamed", "Miguel", "Bea", "Rita", "Carla"],
    );
    assert.equal(after.roster[0].id, saved.roster[0].id);
    assert.equal(after.levels[after.roster[0].id].Validation, 4);
    assert.deepEqual(after.skills, ["Validation", "SQL"]);
    assert(after.taskTemplates.some((t) => t.name === "REVIEW"));
    assert.deepEqual(after.overrides, {
      ...saved.overrides,
      "board:cm20": after.overrides["board:cm20"],
    });
    console.log(
      "Electron smoke passed: layout, TFS discovery, Base In Progress and tagged work, roster mapping, future and hidden pods, skill tags and grid, persistence, offline restart and settings export/import without the PAT; only reviewed task creation writes.",
    );
  } finally {
    if (app) await app.close();
    if (server.listening) await new Promise((r) => server.close(r));
    await rm(dir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
