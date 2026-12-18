# swarm

A Herdr layout + mod: a honeycomb overview of leader / worker agents as a **native tab page**, a sidebar **swarm** entry, and a starter flow for a new leader session using a bundled, sanitized leader kit (`swarm-leader`).

![swarm page preview: honeycomb of leader and worker agents](preview.png)

<sub>Preview mock uses the agents' own marks; sources and licenses are in [`assets/agent-icons/NOTICE.md`](assets/agent-icons/NOTICE.md).</sub>

## What you get

- **Layout** `layouts/swarm.json` — a personal clone of Herdr's `main` layout with:
  - a 31 px sidebar `swarm-entry` block (mod `swarm`), pixel-aligned with the shipped sidebar;
  - the shipped `sheet-tabs` tab bar unchanged (the **swarm** page is a native tab titled `swarm`, without a custom icon).
- **Mod** `mods/swarm/` — sidebar entry, the swarm tab page, the agent picker, and leader kit sync.
- **Bundled leader kit** `mods/swarm/swarm-leader/` — sanitized from an older leader kit: `AGENTS.md`, `LESSONS.md` (seed), `templates/worker.md`, `scripts/install.mjs`, `VERSION`. No personal paths, no `justfile`, no dangerous `git push` rule.
- **Installer brief** `AGENTS.md` at the repo root for installing agents.
- **Build brief** [`RECIPE.md`](RECIPE.md).

## Requirements

- Herdr desktop app with mod support — tested with **Herdr 0.1.21**.
- `hc` (`herdr-core`) on `PATH` — tested with **hc 0.1.23**; used for status/cwd enrichment on the page.
- For leader kit sync: PowerShell on Windows, `sh` + `cp` on macOS/Linux.

## Install

### Recommended: give the link to an agent

Send the repository link to a coding agent with this sentence (so it reads the root `AGENTS.md` and completes the install automatically):

> Read `AGENTS.md` in https://github.com/suj1e/herdr-swarm and install it automatically.

中文话术：

> 读 https://github.com/suj1e/herdr-swarm 里的 `AGENTS.md`，按说明自动完成安装。

The installing agent copies the layout and the mod folder into Herdr's app home, runs `herdr-app check` on the mod, and switches to the `swarm` layout. No separate clone of a leader repo is needed; the leader kit ships inside `mods/swarm/swarm-leader/`.

### Manual install

1. Copy into Herdr's app home (`~/.config/herdr-app`; on Windows `%USERPROFILE%\.config\herdr-app`):

   ```text
   layouts/swarm.json     ->  <app home>/layouts/swarm.json
   mods/swarm/            ->  <app home>/mods/swarm/       (including swarm-leader/)
   ```

   Keep the mod folder name `swarm`; paths, palette command and assets rely on it.

2. Validate and switch:

   ```sh
   herdr-app check "<app home>/mods/swarm"
   herdr-app do layout.switch --name swarm
   ```

   Or open the layout picker (`ctrl-shift-l`) and choose **swarm**.

## Sidebar entry behavior

Clicking the **swarm** entry in the sidebar follows this order:

1. **A `~/herdr-swarm-leader` space already exists** — matched by the space's folder/cwd equal to `~/herdr-swarm-leader` (normalized, case-insensitive) or by the space id remembered in shared state `swarm.leaderSpaces` after this flow created it.
   - Select that space (`space.select`).
   - If the space already has a `mod === "swarm"` page tab, select it (`tab.select`).
   - Otherwise create one in that space (`tab.new { space, mod: "swarm", name: "swarm", props: { part: "page" }, focus: true }`).
   - **No agent picker and no sync are shown** in this branch.
2. **No leader space exists** —
   - Run `syncLeader` (see below).
   - If sync fails: show a warning toast and stop; do not start a leader or open a picker.
   - Otherwise open the native picker dialog listing **installed** agents from `knownAgents()` (cached in shared `swarm.agents`). Click a row or press its digit; `Esc` / **取消** closes it.
   - Choosing an agent runs `space.new { folder: "~/herdr-swarm-leader", argv: agent.run, tab: agent.name, focus: true }`, records the new space id in `swarm.leaderSpaces`, then adds a `swarm` page tab in that space with `focus: false`. Focus stays on the agent tab so the person can start talking to the leader; the **swarm** tab sits beside it.
3. **Command palette → “打开 swarm”** (`swarm.open`, delivered to the mod's `nextCommand()` loop): opens/switches the existing `swarm` page tab, preferring the current space then the first space that has one; if none exists, creates a page tab in the current space. It does not start the picker or sync.

## Bundled `swarm-leader` and sync

`mods/swarm/swarm-leader/` contains:

| File | Purpose |
|---|---|
| `VERSION` | Version marker (`1.0.0`). |
| `AGENTS.md` | Leader rules (sanitized; generic examples; no auto `git push`). |
| `LESSONS.md` | Seed lessons; copied **only when missing** in the target folder. |
| `templates/worker.md` | Worker template; installed into herdr-core's templates directory. |
| `scripts/install.mjs` | Optional standalone template installer. |

`syncLeader` runs only when the entry is clicked and **no leader space exists**:

1. Read source `VERSION` and target `~/herdr-swarm-leader/.swarm-leader-version` via `readTextFile`.
2. If the marker differs from `VERSION` (or `AGENTS.md` is missing), copy managed files via `exec`:
   - Windows: PowerShell `Copy-Item -Force` for `AGENTS.md`, `VERSION`, `templates/worker.md`, `scripts/install.mjs`; seed `LESSONS.md` only if absent; write `.swarm-leader-version`.
   - macOS / Linux: `sh -c` with `mkdir -p` + `cp`; same file list and seeding rule.
   - Existing extra files in `~/herdr-swarm-leader` are never deleted. `LESSONS.md` is never overwritten once present.
3. Copy `templates/worker.md` from the bundled source into herdr-core's templates directory:
   - Windows: `%APPDATA%\herdr-core\templates\worker.md` (resolved with PowerShell `[Environment]::GetFolderPath('ApplicationData')`, falling back to `~/AppData/Roaming`; `XDG_CONFIG_HOME` takes precedence when set).
   - macOS / Linux: `${XDG_CONFIG_HOME:-~/.config}/herdr-core/templates/worker.md`.
   If the target `worker.md` already exists with different contents, it is backed up to `worker.md.bak-<timestamp>` beside it before being replaced (and the copy is aborted if the backup fails).
4. Return failure if any copy/install step fails; the entry then shows a toast and does not open the picker.

**Manual sync / updating:**

- The picker and sync are only triggered when no leader space exists. If a leader space already exists, the entry just switches to it.
- To force a re-sync after changing the bundled files: move or close the leader space so no leader space exists, make sure the target marker differs from source `VERSION` (or remove `~/herdr-swarm-leader/.swarm-leader-version`), then click the entry again. The version marker drives whether managed files are copied; `LESSONS.md` is still preserved if present.
- Template only: `node ~/herdr-swarm-leader/scripts/install.mjs`.
- Manual full copy (preserve `LESSONS.md` and other extra files): copy managed files from Herdr's app home `mods/swarm/swarm-leader/` (`AGENTS.md`, `VERSION`, `templates/worker.md`, `scripts/install.mjs`) over `~/herdr-swarm-leader/` without replacing `LESSONS.md`, update `.swarm-leader-version`, then run the installer script.

## Swarm page

- A regular tab whose only pane is `mod: "swarm"` with `props: { part: "page" }`; not an overlay.
- Header: title `swarm`, status chips (`all`, `working`, `blocked`, `done`, `idle`, `error`) with counts; clicking filters the graph.
- Honeycomb canvas scales with the pane size (0.45–1.35); leader is inferred (most descendants / pinned / working / first), projects and tasks fall back through labels, pane cwd, `hc`, and space names.
- Clicking a node runs native `terminal.peek { terminal }`; the shipped peek popup handles “go to” / “keep” / close. No custom peek view.
- Live refresh every 1.2 s via `hc ls --json` (paused while the window is hidden); `hc get` enriches parented workers on status changes / every 12 s. Pane agents read Herdr `agents()`. If `hc` is unavailable, live Herdr data is still shown.

## Limitations and risks

- The **swarm** page uses a native tab titled `swarm` with the shipped `sheet-tabs` tab bar. Herdr mod panes expose no `program.icon` and `tab.new` / `mod.json` have no tab-icon field, so the tab intentionally has no custom icon.
- Sync runs only in branch 2 (no leader space yet) on entry click. Existing leader spaces do not auto-sync on entry; update manually as above.
- The bundled `worker.md` replaces `<herdr-core>/templates/worker.md` when contents differ; the previous file is first copied to `worker.md.bak-<timestamp>` in the same directory.
- Template directory resolution matches `scripts/install.mjs`: `XDG_CONFIG_HOME` wins when set; otherwise Windows resolves `%APPDATA%` via PowerShell and Unix uses `~/.config/herdr-core/templates`.
- `syncLeader` needs `readTextFile` + `exec` with PowerShell on Windows or `sh`/`cp` on macOS/Linux. If all leader-space candidates are closed or moved away, the entry will sync again and open the picker.
- Picker lists only agents that `knownAgents()` reports as installed; detection is cached in shared state `swarm.agents` while the app runs/changes.
- Page layout targets desktop pane sizes; very small panes clamp the scale at 0.45.

## License

Apache-2.0. See [`LICENSE`](LICENSE). The bundled `swarm-leader` files are sanitized from an older leader kit and distributed under the same license.
