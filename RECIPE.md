# swarm

A Herdr Community layout folder: a native **swarm** tab page shows a honeycomb graph of leader and worker agents, the sidebar gains a **swarm** entry, and clicking that entry either switches to the existing leader workspace or starts a new leader session using a bundled, sanitized `swarm-leader` kit and a native installed-agent picker.

![swarm](preview.png)

## What you see

- **Sidebar entry** (31 px block, `part: "entry"`): outer `px(8)`, `pt(1)`, 30 px row with 8 px horizontal padding, 9 px gap, rounded 7 px, 15 px-wide hex slot, 13 px regular muted `swarm` label, hover `theme().hover`. Rail: centered 32×26 rounded-6 cell with 16 px hex. The hex is `mods/swarm/hex.svg` tinted `theme().working || "#e5c07b"`. Matches the shipped `sheet-side` sidebar geometry.
- **Tab bar**: unchanged from the shipped `main` layout (shipped `sheet-tabs` mod). The swarm page is a native tab titled `swarm`; it has no custom icon (Herdr mod panes have `program: null`, and `tab.new` / `mod.json` have no tab-icon field).
- **Swarm page** (tab pane, `props.part === "page"`): dark/light theme background; header line `swarm`; status chips for `all` plus `working`, `blocked`, `done`, `idle`, `error` with counts and active filter styling; honeycomb SVG/canvas with subtle cell outline; centered leader hex (radius 51) labelled `LEADER · <name>`, orbiting worker hexes (radius 26) with program icons, task chip and project/name label; curved golden/dashed links from leader to workers, animated flowing dots along active links; working nodes breathe using `.loop("opacity", …)`. Empty state text when there are no statused terminals. The whole graph uses logical canvas `W=880, H=563` and scales by `min((availW-20)/880, (availH-20-headerH)/563)` clamped to **0.45–1.35**; chips wrap when the pane is narrower than about 430 px. All colors come from `theme()`.
- **Agent picker** (native `openOverlay` dialog, `part: "picker"`, 350×330): title `选择 Agent 启动 leader 会话`, a `取消` button, a muted line `cwd ~/herdr-swarm-leader · 已安装 agent`, then installed agents as 31 px rows: 15 px program icon (tinted icons use foreground), agent name, right-aligned digit hint. Loading/empty/error text when detection is pending, finds no installed agent, or fails. Background `theme().popover`, text 12.8 px.

## How it behaves

### Entry click (`part: "entry"` → `onEntryClick`)

1. Look for a **leader space** in `spaces()`: local space whose normalized `folder` equals `~/herdr-swarm-leader` (slashes unified, trailing slash removed, lowercase), **or** whose id is in shared `swarm.leaderSpaces` (ids recorded when this flow created them, last 20 kept).
2. If found: pick the active candidate, else one that already has a `swarm` page tab, else the first; `run("space.select", { id })`. If that space has a pane with `mod === "swarm"` (matched through `panes()` and the space's tab ids), `run("tab.select", { id: tabId })`; otherwise `run("tab.new", { space, mod: "swarm", name: "swarm", props: { part: "page" }, focus: true })`. **No sync, no picker, no new space.**
3. If no leader space: guard concurrent clicks, run `syncLeader()`.
   - Failure: `notify({ title: "swarm", body: "swarm-leader 同步失败…", level: "warning", timeout: 5000 })`; no picker, no leader.
   - Success: `openOverlay({ mod: "swarm", kind: "dialog", width: 350, height: 330, props: { part: "picker", folder } })`.
4. Picker selection (`chooseAgent`): records existing space ids and writes shared `swarm.pendingCreate = { token, before, dir, at }`, then runs `run("space.new", { folder: ~/herdr-swarm-leader, argv: agent.run, tab: agent.name, focus: true })` and closes the overlay. It does **not** spawn the follow-up task from the picker copy (that copy is torn down as the overlay closes, and `space.new` updates `spaces()` asynchronously).
5. Persistent sidebar entry copy (`renderEntry` → `followPendingIfNeeded`) sees `swarm.pendingCreate`, spawns its own view-owned task (`followPending`, deduped by token), and polls `spaces()` every 100 ms (up to ~15 s) for a new local space whose normalized folder equals the pending dir (fallback: the active/first folder-matching space). When found it records the id in `swarm.leaderSpaces` and calls `ensureSwarmTab(c, id, false)`: check for an existing `mod === "swarm"` pane in that space; otherwise `run("tab.new", { space: id, mod: "swarm", name: "swarm", props: { part: "page" }, focus: false })`; wait 200 ms and verify via `spaces()` + `panes()`. It retries up to 6 times if the tab did not appear (transient command rejection), and if the tab count grew it waits for `panes()` to refresh instead of creating a duplicate. On timeout/failure it shows a warning toast telling the person to click the entry again; finally it clears `swarm.pendingCreate` (only if the token still matches). Focus stays on the agent tab; the `swarm` page is added beside it.
5. Picker keys: click a row, press `1`–`9` for installed rows, `Esc` or `取消` to close. Installed agents are `knownAgents({})` filtered by `installed`; the list is cached in shared `swarm.agents` and refreshed when the picker opens. Detection runs in `init`, reporting error text if it rejects.
6. Palette **打开 swarm** (`swarm.open`, `mod.json` palette entry; `nextCommand()` loop handles `"open"` → `openSwarm()`): prefers the current space's `mod === "swarm"` pane, else the first such pane in any space; switches space if needed and `tab.select`; if none exists, `tab.new { mod: "swarm", name: "swarm", props: { part: "page" }, focus: true }` in the current space. Never opens the picker.

### `syncLeader`

- Source: `<appHome>/mods/swarm/swarm-leader/`; target: `<home>/herdr-swarm-leader/`; marker: `<target>/.swarm-leader-version`.
- Read source `VERSION` and target marker with `readTextFile`; if marker ≠ `VERSION` or target `AGENTS.md` is missing, `exec` copies managed files:
  - Windows: `powershell -NoProfile -Command` with `Copy-Item -Force` for `AGENTS.md`, `VERSION`, `templates/worker.md`, `scripts/install.mjs`; `LESSONS.md` copied only when target lacks it; creates folders; writes marker.
  - macOS/Linux: `sh -c` with `mkdir -p` + `cp`, same list and `[ -f LESSONS.md ] || cp` seed; writes marker.
- Never deletes other files in the target. Then reads `templates/worker.md` and installs it to herdr-core templates:
  - Windows: `XDG_CONFIG_HOME` if set, else `[Environment]::GetFolderPath('ApplicationData')`, + `"/herdr-core/templates"` (fallback `~/AppData/Roaming/...`), copy via PowerShell.
  - macOS/Linux: `${XDG_CONFIG_HOME:-$HOME/.config}/herdr-core/templates`, resolved and copied via `sh` (fallback `~/.config/herdr-core/templates`).
  - Skips copy if target content already matches source. If the target `worker.md` exists with different contents, it is copied to `worker.md.bak-<timestamp>` first; if that backup fails, the copy fails (no overwrite). The standalone `scripts/install.mjs` applies the same backup-before-overwrite rule.
- Concurrent calls share one promise; resets after finish. Skipped when `checking()` or `window()` is null.

### Page behavior

- Click a node → `run("terminal.peek", { terminal: node.address })`; shipped peek popup provides go-to/keep/close.
- Data: `agents()`, `terminals()`, `spaces()`, `panes()`, `hc ls --json` every 1.2 s (4 s timeout) for raw status/cwd/task/turn/parent, `hc get` (3 s) for parented workers on status change/every 12 s. Polling pauses while `window()?.visible === false`; skipped during `checking()`.
- Status mapping: `working/blocked/done/idle/error` colors from `theme()` (`error` falls back to `blocked`; `idle` to `dim`; unknown to `unknown`). Leader inference: most descendants, else pinned, else working, else first address. Project fallback: task label project → pane cwd basename → hc cwd → space label → space name → `未归属`.
- Theme/fonts/icons: `theme()` colors; program icons via `programIcon()` (`svg` tinted with foreground for tinted programs, `image` otherwise; pi overrides to `#f6efe0` in light theme); no custom fonts.

## Built from

- **Layout** `layouts/swarm.json`: clone of shipped `main` (Herdr 0.1.21), root `id: root`, `cloned_from` metadata, options for pane gaps copied from main; `sidebar` contains a new 31 px `swarm-entry` block (`content: { mod: "swarm", props: { part: "entry" } }`) inserted between `sidebar-top` and `sidebar-lists`; the `work` → `tabs` block keeps the shipped `sheet-tabs` mod unchanged; root `preview` stays `mods/sheet-tabs/preview.svg`; layout name / file `swarm`.
- **Mod `mods/swarm/`**:
  - `mod.json`: `{ place: "none", title: "swarm", palette: [{ title: "打开 swarm", command: "swarm.open", words: "swarm 总览 leader worker 终端" }] }`.
  - `main.js`: `View` class with `part` = `entry` / `picker` / `page`; helpers `leaderDir`, `leaderSrc`, `normPath`, `leaderSpaceIds`, `markLeaderSpace`, `findLeaderSpaces`, `spaceSwarmTab`, `psq`, `shq`, `coreTemplatesDir`, `copyLeaderFiles`, `installWorkerTemplate`, `syncLeader`; methods `init`, `renderEntry`, `renderPicker`, `renderPage`, `openSwarm`, `onEntryClick`, `chooseAgent`, `followPendingIfNeeded`, `followPending`, `ensureSwarmTab`, `collect`, `enrich`, graph drawing via `PathBuilder`/`paint_path`, status filtering, `on_size_change` scaling, `nextCommand` loop.
  - `hex.svg`: 24×24 tintable hexagon outline + center dot, used by entry, tab clone and graph.
  - `swarm-leader/`: `VERSION` (`1.0.0`), `AGENTS.md` (sanitized leader rules; generic examples; no `git push`), `LESSONS.md` (sanitized seed lessons), `templates/worker.md` (worker prompt; references `~/herdr-swarm-leader`), `scripts/install.mjs` (template installer, optional).
- **Root files**: `README.md`, `RECIPE.md`, `AGENTS.md` (installing-agent brief; distinct from the nested leader `AGENTS.md`), `LICENSE` (Apache-2.0), `preview.png` (1200×760 anonymized mock of the **swarm page only**: status chips + honeycomb leader/worker graph, no sidebar or window chrome), `.gitignore`.
- **Herdr APIs/functions used** (`herdr`): `theme`, `spaces`, `terminals`, `agents`, `panes`, `focused`, `run`, `hc`, `window`, `checking`, `props`, `layout`, `nextCommand`, `knownAgents`, `openOverlay`, `closeOverlay`, `exec`, `readTextFile`, `appHome`, `home`, `notify`, `shared`, `setShared`.
- **Commands run**: `space.select`, `space.new`, `tab.select`, `tab.new`, `tab.close` (not by mod, except through normal tab UI), `terminal.peek`, `pane.zoom`/etc. not used; picker uses native `openOverlay`/`closeOverlay`.
- **Programs**: `herdr-app`, `hc`, `powershell` (Windows sync), `sh`/`cp` (Unix sync), `node` (optional manual installer). No network calls from the mods.

## Watch out

- **No custom tab icon**: `tab.new` only accepts `name`; `mod.json` has no icon field; `panes()` for a mod pane sets `program: null` (verified live), so the shipped `sheet-tabs`/`tabs` mods draw no icon. The layout keeps the native `sheet-tabs` tab bar and the tab is simply titled `swarm`; do not clone the tab bar just for an icon.
- **Leader-space detection**: relies on normalized `space.folder` equality or shared `swarm.leaderSpaces` ids. A space whose `folder` is that directory but is on another machine is ignored (local only). Removing a leader space leaves its id in shared state, but missing ids are ignored by `findLeaderSpaces`. An externally created space in `~/herdr-swarm-leader` works via folder match; a space created there by other means can drift its `folder` if no terminal remains there (then it only matches if marked by this flow).
- **Picker closing vs async `spaces()`**: `space.new` does not update `spaces()` synchronously, and closing the picker tears down that overlay copy while the new space is still arriving; a task/timer spawned only from the picker copy can be lost before `tab.new` runs (live symptom: the new space has only the agent tab and `swarm.leaderSpaces` was never updated). The fix hands off through shared `swarm.pendingCreate` to the persistent entry copy (`renderEntry` → `followPendingIfNeeded`), which polls `spaces()` and creates the page tab with `ensureSwarmTab` retries/verification. Keep the handoff on the entry copy; branch 1 entry click remains the fallback that adds/focuses the tab in any existing leader space (and also records its id in `swarm.leaderSpaces`).
- **Sync only runs in branch 2** (no leader space). Existing leader spaces never sync on entry; update manually or move/delete the space to re-enter branch 2. Do not expect VERSION bumps to auto-copy while a leader space exists.
- **Replaces herdr-core `templates/worker.md`** (with backup): sync replaces it when contents differ, but first copies the existing file to `worker.md.bak-<timestamp>` next to it; backup failure aborts the overwrite. `scripts/install.mjs` does the same.
- **Windows vs Unix paths**: template directory prefers `XDG_CONFIG_HOME` on both platforms; otherwise Windows is `%APPDATA%\herdr-core\templates` and Unix is `~/.config/herdr-core/templates` (same rule as `scripts/install.mjs`). `syncLeader` uses `exec` because mod filesystem writes are limited to the app home. `readTextFile` target marker/template paths are within the user's home on Windows and Unix.
- **`LESSONS.md` seeding**: copied only if absent in `~/herdr-swarm-leader`; never overwrite it in the sync routine. Extra user files in the target are preserved.
- **Sanitization**: nested `swarm-leader/AGENTS.md` had `just install`/`just templates`/`just push` commands and old kit paths removed; personal project references in `LESSONS.md` were rewritten generically; no personal paths/emails/tokens or old branding remain. Keep it that way when editing.
- **Preview is a mock**: the image shows only the swarm page content (status chips and honeycomb graph, no sidebar/tab bar/window chrome), composed in HTML with the same layout geometry, colors and `main.js` styling, rendered in Chrome headless at 2× and downsampled to 1200×760; project/task labels are anonymized (`api-server`, `fix-auth`, …), and the graph uses the same algorithm as `layout()` with a 7-worker sample. No live personal screenshot; a real build should produce its own anonymized preview (do not paste personal space/project names).
- **`herdr-app check` uses empty live data**: it only validates load/render; live-test both entry branches, picker, sync and external layout switch. `pg` checks may print a warning about reload stranding old timer tasks during dev; a fresh load passes.
- **Mod folder name** matters: `mods/swarm` exactly; `mods/swarm/hex.svg` path is used from layout/mod code.
- **Herdr update risk**: shipped layout `main` options in `layouts/swarm.json` are cloned from 0.1.21; newer Herdr may change `main`/`sheet-tabs`; test after upgrading.
- **Layout options / saved clicks**: `layouts/swarm.json` is a personal clone; edits to layout clicks live in `layouts/.state/` (gitignored). Apply tab-block mod changes in the layout file, not `.state`.
- No custom `keys.json` changes are made or required; palette command must resolve through `swarm.open` to the live entry or page copy's `nextCommand()` loop. If both copies are alive, avoid duplicate side effects in `open` (openSwarm is idempotent: selects an existing page).

## Done when

- `herdr-app check "<app home>/mods/swarm"` passes; `herdr-app status` reports `"layout": "swarm"` with `"errors": []`.
- With a `~/herdr-swarm-leader` space present but no `swarm` tab: clicking the sidebar **swarm** entry selects that space, creates one `swarm` page tab there (`focus: true`), and shows **no picker** (`overlays: []`); no new space is created.
- With that space present and a `swarm` page tab already there: switching to another tab and clicking the entry selects the space and that `swarm` tab again; no duplicate tab/space, no picker.
- With no `~/herdr-swarm-leader` space: clicking the entry syncs the bundled kit, opens the picker dialog (`overlays` shows the swarm overlay), lists installed agents; choosing **Pi** once creates a new space named from `~/herdr-swarm-leader` with an active agent tab (`Pi …`, focus stays on it) **and** a second `swarm` page tab that is not active — no second entry click needed; shared `swarm.leaderSpaces` includes the new space id and `swarm.pendingCreate` is null again. Any failure/timeout shows a warning toast instead of failing silently.
- Changing the target `.swarm-leader-version` to an old value, corrupting target `AGENTS.md`/template, and appending a custom line to target `LESSONS.md`, then triggering branch 2: marker returns to `VERSION`, `AGENTS.md` and herdr-core `worker.md` match source, and the `LESSONS.md` custom line survives.
- Hiding the bundled source `VERSION` and triggering branch 2 shows a toast (`overlays: ["toast"]`), opens no picker, and creates no new leader space (then restore the file).
- Palette `打开 swarm` selects/creates a `swarm` page tab in the current space without starting a picker or new space.
- The native tab bar (`sheet-tabs`) works normally: the `swarm` tab is labelled `swarm` (no custom icon), clicking tabs switches between the agent tab and the swarm page, and the swarm page renders/updates normally.
- Repo sensitive scan (personal usernames/emails/drive paths/tokens, old branding, old leader paths) returns 0 hits; `git ls-files` contains only the documented files; repo is public with topic `herdr-layout`; commit pushed to `suj1e/herdr-swarm`.
