# swarm

A honeycomb overview layout for Herdr: a 31px `⬡ swarm` entry row in the sidebar opens a 904×625 overlay with status filter chips (`all / working / blocked / done / idle / error`), a central LEADER hexagon, project clusters of worker hexagons using real program icons and Herdr theme status colors, parent/child links with flow dots and dispatch durations, and a honeycomb background. Clicking any hexagon opens Herdr's native `terminal.peek` popup; clicking its `go to` / `keep` action switches to that terminal's tab and closes the swarm overlay.

![swarm](preview.png)

## What you see

The layout is a personal clone of Herdr's `main` layout named **`swarm`** (`layouts/swarm.json`) with one extra sidebar block. Everything else comes from Herdr's shipped mods.

### Sidebar (left, `sidebar` column, default 268px, resizable)

- **`sidebar-top`** (46px): shipped `sheet-side` (`part: "top"`) draws the `Search or run` field (`h28`, container `pt(11) pl(10) pr(8)`) and the sidebar toggle button.
- **`swarm-entry`** (31px block, `content: { mod: "swarm", props: { part: "entry" } }`): one row using the exact metrics of Herdr's shipped space rows:
  - outer container `px(8)`, `pt(1)` (1px top margin, matching `sheet-side`'s `heading(...).mt(1)`), background `theme().chrome`;
  - row `h(30).px(8).gap(9).rounded(7)`, hover background `theme().hover`, pointer cursor, tooltip `打开 swarm 总览`;
  - icon slot `w(15)` centered, containing `mods/swarm/hex.svg` rendered at 15px in `theme().working` (gold);
  - label `swarm`: 13px, regular weight, `theme().muted`, one line;
  - click: `run("mod.open", { name: "swarm" })`.
  - In **rail mode** (`width < 140`, Herdr folds sidebar to 44px/76px): the row is `pt(1)`, centered, containing only a 32×26 `rounded(6)` hover cell with the 16px hex icon. No text, no badge.
- **`sidebar-lists`** column:
  - `spaces` block: shipped `sheet-side` (`part: "spaces"`), `weight: 1`, `min: 90`: `Spaces` heading (`h30`, `mt(1)`, `px(8)`, `mx(8)`, 11.5px `theme().dim`) + space rows (`h30`, `px(8)`, `rounded(7)`, 13px text; 18px letter mark or 9px color dot in a 15px slot) on `theme().chrome`.
  - `agents` block: shipped `sheet-side` (`part: "agents"`), `weight: 1`, `min: 90`: `Agents` heading (`h30`, `mt(6)`, `px(8)`, `mx(8)`), rows `h30 px(8) gap(7)` with program icons (15px) and `mark()` status indicators (working: 12px spinner spinning at 900ms in `theme().working`; blocked: `Needs you` chip in `theme().blocked`; done: 7px filled dot in `theme().done`; idle: 7px ring in `theme().idle`).
- **`sidebar-footer`** (32px): shipped `sheet-side` (`part: "foot"`), `This computer` / settings line, `border_t` hairline.

### Work area (right, `work` column)

- **`tabs`** (46px): shipped `sheet-tabs`, `window_drag: true`: tab list with tab rename/drag/context menu, `+` new-tab button (opens shipped `new-menu`), right-side `Files` and `Changes` buttons, and Windows' own minimize/maximize/close buttons.
- **`work-body`** row:
  - hidden `sheet-left-margin` (8px when shown),
  - **`sheet`** row: `main` block = active tab's terminals (`content: { tab: "active", pane: … }` with `sheet-pane` header height 32, `veil: 0.15`, rounded pane corners etc. copied from `main`),
  - hidden `panel` column (368px default, min 280, max 900): stack `panel-body` with shipped `files` and `changes` mods (`bare: true`).
  - `sheet-right-margin` 8px.
- **`work-bottom`** 8px row.

### Overlay (opened by clicking the sidebar row, palette `打开 swarm`, or `mod.open { name: "swarm" }`)

`mod.json` declares `overlay: { width: 904, height: 625 }`, `title: "swarm"`, `place: "none"`, and palette entry `打开 swarm` (`mod.open`, `args: { name: "swarm" }`, words `swarm 总览 leader worker 终端`).

- Root: `v_flex().size_full().bg(theme().background).p(12).gap(6)` — background is the same theme background as Herdr's terminal.
- **Filter row** (h28): six chips in order `all`, `working`, `blocked`, `done`, `idle`, `error`. Each chip is `h28 px10 rounded(14)` with a label (12px) and count (11px). Inactive: `bg(theme().hover)`, `border(theme().border)`, `theme().muted` label / `theme().dim` count. Active: for status chips, the status color at ~15% alpha background, ~50% alpha border, status color text; for `all`, `theme().selected` background / `theme().foreground`. No extra hint text on the right.
- **Graph canvas** `880×563` (fixed logical px inside the 12px padding):
  - **Background lattice**: pointy-top hexagons, radius 25, spacing `√3·r` horizontally and `1.5·r` vertically with alternating rows shifted by half width, stroked 1px in `theme().working + "12"` (~7% alpha); built once and cached as a single `PathBuilder.stroke(1)` path containing all polygons.
  - **Leader**: large pointy-top hexagon at `(440, 274)`, radius 51, box 126×126; fill `linear_gradient(90, "#3b2b0f", "#1a160c")`; stroke 2.4px in its status color; inner thin ring `r-7` in `#ffffff12`; program icon 37px centered; `★` badge 18×18 at top-left (dark `#1b1508` fill, gold border/glyph); gold-underlined pill `LEADER · <name|address>` below at `y = CY + LEADER_R + 7`, height 20, `rounded(10)`, bg `theme().working + "24"`, border `theme().working + "8c"`, 10.5px bold `theme().working` text.
  - **Workers**: grouped by project into clusters placed around the leader on an ellipse: for `n > 4` clusters `rx = 296`, `ry = 183`, start angle `-π/2 + 0.36`, then evenly spaced; smaller counts use `rx = 264/282`, `ry = 150/176`. Each worker hexagon: pointy-top radius 26, box 70×70; fill `linear_gradient(90, theme().raised, theme().surface)`; stroke 2px in status color; inner ring `r-7`; program icon 24px; task pill below at `y = pos.y + WORKER_R + 6` (height 18, `rounded(9)`, background `theme().background + "d9"`, border `statusColor + "73"`, 10.5px status-color text, max width 122px, truncated, up to 12 chars + `…`); project name below cluster bottom + 26 (`h_flex` width 120 centered, 11.5px semibold `theme().foreground`, truncated). Selected/active rows in lists use `theme().selected`; only focus/hover changes affect the entry, not the graph nodes.
  - **Links**: for each worker, a cubic Bézier from leader `(CX, CY)` to the worker position:
    - control points at 28% / 72% of the straight line, offset perpendicular by `curv = ±(primary ? 32 : 26)` (alternating sign by index);
    - real leader→child workers (parent chain to the leader): 6px glow stroke in `gold + "2e"` plus 2.2px main stroke in `gold` (or `theme().blocked` if the worker is blocked/error); two 5px bright dots `#fff0c7` placed at t=0.42 and 0.78 on the curve with opacity `loop 0.45↔1, 1700ms`; a small `h15 px4 rounded(4)` label `派活 <elapsed>` (e.g. `派活 2h 34m`) at the curve midpoint (`t=0.5`) in 10px `gold` text on `theme().background + "d9"`;
    - other top-level agents: 1.3px dashed (`dash_array([3,5])`) stroke in `gold + "55"` (55 = ~33% alpha);
    - `gold` = `theme().working` (the Herdr theme's working color, `#e5c07b` in graphite).
  - **Status color/badge rules**:
    - `working`: color `theme().working`; gold pulse/breathing layers; small gold dot at bottom-right (8px, leader 10px) with opacity loop 0.45↔1 over 900ms;
    - `blocked`: color `theme().blocked`; `!` badge 15px (leader 18px) in a circle with dark theme background; red pulse ring opacity 0.22↔1 over 1000ms;
    - `error`: same color as `blocked` (Herdr's theme has no separate error color and treats error as blocked); badge `×`; same red pulse;
    - `done`: color `theme().done` (blue in Herdr's graphite theme); `✓` badge; no pulse/animation;
    - `idle` (and unknown): color `theme().idle || theme().dim || theme().unknown`; no badge, no pulse.
    - Badge circles are positioned `right: 15, bottom: 17` (worker) / `right: 24, bottom: 27` (leader), 15px/18px diameter, dark theme-background fill, 1px status-color border, 9.5px/11px bold status-color glyph.
  - **Working breathing animation** (native GPUI motion): three concentric layers around a working node, all with period **900ms** (matching Herdr's 900ms working spinner):
    1. outer halo `r+11`, stroke 8, `color + "30"`, wrapper div `loop("opacity", { from: 0.08, to: 0.85, period: 900 })`;
    2. inner pulse `r+6`, stroke 5, `color + "40"`, wrapper div `loop("opacity", { from: 0.22, to: 1, period: 900 })` (blocked/error use period 1000);
    3. main ring stroke 2, wrapper div `loop("opacity", { from: 0.62, to: 1, period: 900 })`.
    The loop is applied to wrapper `div`s, **not** to `paint_path` elements (a loop on `paint_path` itself does not animate opacity in gpui-shell).
- **No detail card, no hover panel, no message input, no mark-as-read button.** The overlay contains only the filter chips and the graph. The palette command is the only chrome control; close with Esc / clicking outside / `overlay.close`.

## How it behaves

### Status model and filters

- The status source for each node:
  - terminals present in Herdr's `agents()` (they have a pane): use `agents()[i].status` directly — one of Herdr's canonical `working / blocked / done / idle`;
  - pane-less sub-agents: use raw `terminals()` / `hc ls` status; `error` is kept as its own `error` label (mapped to `theme().blocked` color); any missing/unknown status falls back to `idle` and terminals with no status at all are omitted.
- Counts and filters cover **workers only** (leader excluded):
  - `all`: all workers;
  - `working` / `blocked` / `done` / `idle` / `error`: exact status match.
- Clicking a filter chip highlights it and dims all non-matching worker nodes, their pills/labels, and their links to `opacity: 0.13` / `0.10` / `0.35`; clicking the active non-`all` chip again returns to `all`. The leader stays fully visible.
- No sorting by urgency inside the graph; cluster order is by worst status rank (`blocked/error = 4`, `working = 3`, `done = 2`, `idle = 1`), then member count descending, then project name ascending. Within a cluster, members sort by the same rank then address.

### Click behavior (all native)

- Every hexagon (leader and workers) has `.cursor_pointer()` and click handler:
  1. call `watchPeek(node)` **before** opening peek to capture the current focus baseline;
  2. `run("terminal.peek", { terminal: node.address })` — Herdr's own peek overlay, rendered by the shipped `peek` mod, with `↗ go to` (terminal already has a pane) or `↗ keep` (pane-less sub-agent), and `✕`; the peek terminal is live and interactive (keyboard focus/copy/paste follow the peeked terminal).
- Swarm overlay stays mounted beneath peek; overlays stack (status `overlays: ["swarm", ...]`).
- `watchPeek` (`140ms` interval, max 30s):
  - baseline `{space, tab, pane, terminal}` from `focused()` before peek opens;
  - each tick checks `focused()`; `agents().find(address)` for the target pane;
  - if the target pane is now the focused pane and the focused pane differs from baseline (covers both `pane.focus` for existing panes and `terminal.keep` for newly kept sub-agents), calls `run("overlay.close")` — at that moment the shipped peek has already closed its own overlay, so the top overlay is swarm; swarm closes automatically;
  - if focus returns to the baseline after having seen peek open, the user closed peek normally (✕/Esc): stop watching, keep swarm open;
  - clicking `go to` for the **already focused pane** causes no focus change, so swarm stays open in that one edge case; close swarm with Esc or the overlay-close action.
- No custom terminal rendering, no custom peek header, no custom goto/keep commands; only `terminal.peek` and `overlay.close` are called from the mod.

### Refresh

- **Herdr live model** (`terminals()`, `agents()`, `panes()`, `focused()`) triggers a re-render whenever it changes.
- A `cx.timer.every(1200)` coroutine (paused when `window()?.visible === false`) calls:
  - `hc(["ls", "--json"])` with a `Promise.race` 4s timeout: refreshes a map of raw terminal records used for raw status, cwd, turn, name;
  - for terminals that have a `parent`: `hc(["get", address])` with a 3s timeout, re-fetched when the raw status changes or the cache is older than 12s, storing `created_ms`, `foreground.cwd`, `status_ms` (used for dispatch duration, project grouping, and elapsed/status info);
  - then `cx.notify()`.
- On any failure (hc missing, timeout, parse error) the maps are left unchanged and Herdr live data is used as fallback (`agents()` status, `panes()` cwd, `labels.where` project); nothing throws out of the timer.
- Everything visible (counts, nodes, links, dispatch durations, filter dimming, projects) is derived in `collect()` on every render from the same merged snapshot.
- `hc()` calls run only when `checking()` is false (`herdr-app check` does not spawn hc).

### Theme and animation

- All colors come from `theme()`: `background`, `surface`, `raised`, `popover`, `chrome`, `border`, `foreground`, `muted`, `dim`, `working`, `blocked`, `done`, `idle`, `unknown`. No hardcoded dark background; overlay root is `theme().background`.
- Program icons come from each terminal's `program.icon`: tinted one-color glyphs via `svg(icon).size(n).text_color(program.color || theme.foreground)`; full-color icons via `image(icon)`; missing icon falls back to `◇`. Same pattern as shipped mods.
- Animations are native `.loop("opacity", …)` on wrapper divs (period 900ms for working) plus `.spin(900)`/spinner in the shipped sidebar; no `setTimeout`/`setInterval`; no redraw timer for motion.

## Built from

### Layout tree (`layouts/swarm.json`)

Root: `row` (`id: "root"`, `cloned_from: { name: "main", version: "0.1.21" }`, includes the shipped main layout's `options` declarations for pane gaps/sidebar button/space marks/helpers copied by `layout.clone`):

- `sidebar` (`column`, `size: { px: 268 }`, `min: 44`, `max: 480`)
  - `sidebar-top` (`block`, `size: { px: 46 }`, `window_drag: true`, `content: { mod: "sheet-side", props: { part: "top" } }`)
  - **`swarm-entry`** (`block`, `size: { px: 31 }`, `content: { mod: "swarm", props: { part: "entry" } }`)
  - `sidebar-lists` (`column`)
    - `spaces` (`block`, `size: { weight: 1 }`, `min: 90`, `content: { mod: "sheet-side", props: { part: "spaces" } }`)
    - `agents` (`block`, `size: { weight: 1 }`, `min: 90`, `content: { mod: "sheet-side", props: { part: "agents" } }`)
  - `sidebar-footer` (`block`, `size: { px: 32 }`, `content: { mod: "sheet-side", props: { part: "foot" } }`)
- `work` (`column`)
  - `tabs` (`block`, `size: { px: 46 }`, `window_drag: true`, `content: { mod: "sheet-tabs" }`)
  - `work-body` (`row`)
    - `sheet-left-margin` (`row`, `size: { px: 8 }`, `hidden: true`)
    - `sheet` (`row`)
      - `main` (`block`, `content: { tab: "active", pane: { header: { content: { mod: "sheet-pane" }, height: 32, program_background: true }, background: "background", border: { width: 1, color: "background" }, focus: { width: 1, color: "accent" }, focus_lone: false, veil: 0.15, gap: 1, lone: true } }`)
      - `panel` (`column`, `size: { px: 368 }`, `min: 280`, `max: 900`, `hidden: true`)
        - `panel-body` (`stack`)
          - `files` (`block`, `content: { mod: "files", props: { bare: true } }`)
          - `changes` (`block`, `content: { mod: "changes", props: { bare: true } }`)
    - `sheet-right-margin` (`row`, `size: { px: 8 }`)
  - `work-bottom` (`row`, `size: { px: 8 }`)

Mods referenced by layout: shipped `sheet-side`, `sheet-tabs`, `sheet-pane`, `files`, `changes`; personal `swarm` (entry block). Shipped mods are never edited; only the new personal mod `mods/swarm/` is added.

### Mod files (`mods/swarm/`)

- **`mod.json`**
  ```json
  {
    "place": "none",
    "title": "swarm",
    "overlay": { "width": 904, "height": 625 },
    "palette": [
      { "title": "打开 swarm", "command": "mod.open", "args": { "name": "swarm" },
        "words": "swarm 总览 leader worker 终端" }
    ]
  }
  ```
- **`hex.svg`** — 24×24 viewBox: pointy-top hexagon outline (`stroke-width 1.9`, path `M12 2.4 20.4 7.2v9.6L12 21.6 3.6 16.8V7.2z`) plus 2.7r center dot; rendered tinted with theme working color via `svg()`.
- **`main.js`** — one `View` class (`Swarm`) serving three modes by `props().part`:
  - `entry`: static sidebar row (wide ≥140px / rail <140px as described above), no timers, no hc;
  - default: the 904×625 overlay (chips + graph + peek watcher + enrich timer);
  - no other modes.

Key functions/constants in `main.js`:
- `W=880, H=563, CX=440, CY=274, LEADER_R=51, WORKER_R=26`
- `STATUSES = ["working","blocked","done","idle","error"]`, `CHIPS = [{id:"all"}, ...STATUSES]`
- `statusColor(t, s)` — theme lookup as above
- `hexPoints`, `hexFill` (`PathBuilder.fill().add_polygon`), `hexStroke` (`PathBuilder.stroke(width).add_polygon`), `latticePath()` cached background hex lattice
- `programIcon(p, size)` — `svg`/`image` from `program.icon`
- `collect()` — merges `terminals()`, `agents()`, `panes()`, `hcMap`, `detailMap`; picks leader (`role=leader` label > most live descendants > pinned > working > address), computes projects, children flags, counts; no filtering of hidden settings
- `layout(d)` — radial cluster placement
- `hexNode(n, isLeader, r, size, t)` — drawing + click
- `chip(t, f, count, active)` — filter chip
- `jump(n, cx)` — calls `watchPeek(n, cx)` then `run("terminal.peek", { terminal: n.address })`
- `watchPeek(n, cx)` — `cx.spawn` + `cx.sleep(140)` loop as described
- `enrich(cx)` — `hc(["ls","--json"])` / `hc(["get", address])` with `Promise.race([..., timeout])` (`cx.sleep`)
- `renderEntry(cx)` / `render(cx)` — GPUI views; uses `v_flex`, `h_flex` from `gpui-base`, `div/svg/image/PathBuilder/Background` from `gpui-kit`.

### Herdr APIs used (all native)

Imports from `"herdr"`: `theme`, `terminals`, `agents`, `panes`, `focused`, `run`, `hc`, `window`, `checking`, `props`, `layout`.

- **Data**: `theme()`, `terminals()`, `agents()`, `panes()`, `focused()`, `props()`, `layout()`, `window()`, `checking()`.
- **Commands** via `run()`:
  - `mod.open { name: "swarm" }` (sidebar entry click);
  - `terminal.peek { terminal }` (hex click);
  - `overlay.close` (close swarm after peek `go to`/`keep` changed focus).
- **CLI** via `hc()`: `["ls","--json"]`, `["get", address]` — read-only terminal metadata; never sends text or changes terminals.
- **Motion/markup**: `PathBuilder`/`Background.linear_gradient`/`window.paint_path`, `.loop("opacity", …)`, `.tooltip`, `.hover`, `.on_click`, `.on_size_change`, `.cursor_pointer`, `ScrollBar`-free layout.
- No `openOverlay` custom dialog, no custom terminal rendering, no event listener hooks, no direct socket/hc mutation commands, no `exec`, no `notify`, no `localStorage`/`shared` state.

### Programs run

- `hc` (herdr-core CLI) only, via `hc([...])`; default timeout handled by `Promise.race` with `cx.sleep` (4s ls, 3s get). No shell, no scripts, no network calls.

### Art / assets

- `mods/swarm/hex.svg` (sidebar icon) — hand-written SVG.
- `preview.png` — anonymized screenshot of the overlay (labels replaced with generic `task-01…07`, `project-a…g`, `LEADER · lead`; no terminal content, paths, accounts, or private names).
- Program/agent icons are not bundled: read at runtime from Herdr's program table (`program.icon`, mounted under `~/.config/herdr-app/icons/` by Herdr).

## Watch out

- **Overlay size is fixed** at 904×625 (canvas 880×563). It is centered in the window; a sidebar wider than about 218px on a 1341px-wide window will cause the overlay to overlap the sidebar. The overlay does not resize itself; if the window is narrower than ~904px it may clip.
- **Theme**: uses `theme()` colors, but the honeycomb geometry assumes a dark theme visually (gold accent = `theme().working`; leader gradient is fixed dark brown). Light themes will render with light background and light theme status colors; status contrast is not separately tuned.
- **Status source**: pane agents use `agents().status` (Herdr normalizes `done` to `idle` when looked at); pane-less workers use raw `terminals()`/`hc` status. If `hc` is unavailable/slow, raw status/cwd/turn/created_ms fallbacks degrade (project may fall back to `labels.where`, dispatch duration may be blank, status may differ from the core's raw view).
- **Peek auto-close**: only detects focus changes to a different pane. Clicking `go to` on the **already focused pane** does not focus-change, so swarm stays open (close with Esc / overlay close). The watcher polls `focused()` every 140ms for up to 30s; no Herdr overlay-state callback exists, so this polling is the only glue. It stops when peek is closed normally (focus returns to the pre-peek baseline).
- **No hover/click details**: hovering hexagons does nothing except pointer cursor; there is no tooltip, no details card, no sending messages, no mark-as-read, no dispatch form. Clicking always opens peek. If the user expects these, they are intentionally out of scope.
- **Entry alignment**: the entry block is a separate native layout block, not an extra row inside Herdr's shipped `sheet-side` list. Its specs mirror `sheet-side/spaces.js` (outer `px(8)`, row `h30 px8 gap9 rounded7`, 15px icon slot, 13px regular `theme().muted`, hover `theme().hover`, plus `pt(1)` matching the shipped `Spaces` heading's `mt(1)`); `layout.clone` copies `main` and the block is inserted between `sidebar-top` and `sidebar-lists`. Do not change block height away from 31 or remove the 1px top padding without rechecking pixel alignment.
- **Project/leader inference**: no built-in leader/project/task model in Herdr. Leader = `labels.role === "leader"` (if set) else the live terminal with the most live descendants (ties: pinned, then working, then address); projects = `labels.project` → live pane cwd basename → `hc get foreground.cwd` basename → `labels.where` prefix → `agents().space_name` → `未归属`; task = `labels.task` → cleaned title/name/template → `hc` name → project/program name. Without these labels results are best-effort.
- **Layout dependence**: `layouts/swarm.json` is a clone of Herdr `main` 0.1.21. Herdr upgrades that change `main.json`, `sheet-tabs`, `sheet-side`, or `sheet-pane` will not automatically update this layout; compare/re-clone if Herdr's main layout changes. A layout named `swarm` may conflict with an existing personal layout — rename the file (e.g. `swarm2.json`) and switch to that name; the `swarm-entry` block id can stay.
- **Mod folder name**: must be `mods/swarm` because `mod.open swarm`, the palette command and `mods/swarm/hex.svg` all reference `swarm`.
- **Check**: `herdr-app check` runs with an empty model, so it validates load/render descriptions only; it cannot verify live hc data, layout pixels, native peek stacking or click behavior. Always test in a live Herdr window too.
- **Personal state**: `layouts/.state/swarm.json` (saved sizes/folds) is local runtime state and is not part of this folder (`.gitignore` ignores `layouts/.state/`). Herdr generates `mods/swarm/gpui-kit.d.ts` and `jsconfig.json` next to the mod; those are ignored too.
- **Tested environment**: Windows, Herdr `0.1.21`, `hc 0.1.23`, `gpui-kit`/`gpui-shell` 0.7.1 mod runtime. Uses only public mod APIs (`herdr` / `gpui-kit` / `gpui-base`). No keys.json or settings.json entries are required.

## Done when

- [ ] Copy `layouts/swarm.json` and `mods/swarm/` into `~/.config/herdr-app/`; `herdr-app check ~/.config/herdr-app/mods/swarm` passes with no error.
- [ ] `herdr-app do layout.switch --name swarm` (or `Ctrl+Shift+L`) shows the `swarm` layout and `herdr-app status` reports `"layout": "swarm"` with `errors: []`.
- [ ] In the sidebar, the `⬡ swarm` row sits 1px below the 46px top bar, its 30px row hover box spans x=8..width−8, its icon center x=23 and text left x=40 match a shipped space row at the same sidebar width; text is 13px regular, muted color and reads `swarm`; the row is above the `Spaces` heading. Folding the sidebar to 44px shows the centered 32×26 icon-only cell with tooltip.
- [ ] Clicking the entry row once opens the swarm overlay (`herdr-app status` lists overlay `swarm`); the overlay is 904×625, background matches Herdr's theme background, chips show `all / working / blocked / done / idle / error` counts, and there is no hint text on the right of the filter row.
- [ ] Overlay shows the central gold `LEADER · …` hexagon, project clusters around it, worker hexagons with real program icons and theme status colors (working gold + pulsing glow, blocked/error red, done blue ✓, idle gray), task pills and project names centered under hexes, gold Bézier links for real parent-child workers (with two flow dots and a `派活 …` duration label), dashed gold links for other project agents, and the honeycomb lattice background.
- [ ] Working nodes visibly breathe (three layered opacity loops, 900ms period): two screenshots ~0.4s apart differ around a working node's halo/ring/pulse/dot.
- [ ] Clicking a worker hexagon opens Herdr's native `terminal.peek` above the swarm overlay (`overlays` contains both swarm and the peek overlay), with the shipped header showing `↗ go to` for a terminal with a pane or `↗ keep` for a pane-less sub-agent; no custom dialog or custom header appears.
- [ ] Clicking `↗ go to` / `↗ keep` switches to the terminal's tab and closes the swarm overlay (`overlays` becomes `[]`); opening peek again and closing it normally (✕ / Esc) leaves the swarm overlay open.
- [ ] In the live data, entries appear for every agent reported by Herdr plus live parented sub-agents, and hc-only fields (cwd / dispatch duration) populate within 1.2s when `hc` is available; when `hc` is unavailable, the overlay still renders from Herdr live data and `errors` stays empty.
- [ ] `herdr-app status` reports no mod/layout errors; `mods/swarm` folder contains no generated files in version control (`gpui-kit.d.ts`, `jsconfig.json`, `layouts/.state/` are ignored).
- [ ] Public repo has `layouts/swarm.json`, `mods/swarm/{mod.json,main.js,hex.svg}`, `RECIPE.md`, `preview.png` at root and GitHub topic `herdr-layout`.
