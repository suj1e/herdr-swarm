# swarm

A Herdr layout + mod: a compact honeycomb overview of leader / worker agents, with native `terminal.peek` navigation.

![swarm preview](preview.png)

- **Layout**: `layouts/swarm.json` (a personal clone of Herdr's `main` with a 31px `swarm-entry` block in the sidebar).
- **Mod**: `mods/swarm/` (`mod.json`, `main.js`, `hex.svg`).
- **Build brief**: see [`RECIPE.md`](RECIPE.md).

## Requirements

- Herdr desktop app with mod support — tested with **Herdr 0.1.21**.
- `herdr-core` CLI `hc` on `PATH` — tested with **hc 0.1.23**.
- `hc` is used every 1.2s (`hc ls --json`, plus `hc get` for parented workers) to fill raw status / cwd / turn / creation time for terminals that Herdr's public `agents()` list does not expose.

## Install

1. Copy the layout and mod into Herdr's app home (`~/.config/herdr-app`, on Windows `%USERPROFILE%\.config\herdr-app`):

   ```text
   layouts/swarm.json     ->  ~/.config/herdr-app/layouts/swarm.json
   mods/swarm/*           ->  ~/.config/herdr-app/mods/swarm/
   ```

   The mod folder **must** be named `swarm` (mod id, palette command and `mods/swarm/hex.svg` path rely on it).

2. Validate the mod:

   ```sh
   herdr-app check ~/.config/herdr-app/mods/swarm
   ```

3. Switch to the layout:

   ```sh
   herdr-app do layout.switch --name swarm
   ```

   Or open the layout picker with `Ctrl+Shift+L` and choose **swarm**.

### Layout name conflict

If `~/.config/herdr-app/layouts/swarm.json` already exists, rename the file to any free name (for example `swarm2.json`) and use that name with `layout.switch`; the `swarm-entry` block id inside can stay unchanged.

### Alternative: clone `main` manually

If you prefer not to copy the layout file:

```sh
herdr-app do layout.clone --name main --as swarm
```

Then in `~/.config/herdr-app/layouts/swarm.json`, in the root `sidebar` column's `children`, insert this block **after `sidebar-top` and before `sidebar-lists`**:

```json
{
  "id": "swarm-entry",
  "type": "block",
  "size": { "px": 31 },
  "content": { "mod": "swarm", "props": { "part": "entry" } }
}
```

## Use

- Click **⬡ swarm** at the top of the sidebar (folds to an icon in rail mode), or run the palette command **打开 swarm** (`Ctrl+Shift+P` / `Search or run`), or `herdr-app do mod.open --name swarm`.
- The overlay shows:
  - status filter chips: `all / working / blocked / done / idle / error` (counts exclude the leader),
  - the leader as a large center hexagon,
  - workers grouped by project on a honeycomb background with task pills and project names,
  - real parent → child links with flow dots and elapsed dispatch time,
  - Herdr theme colors for background, node rings/badges and text; working nodes have a 900ms breathing pulse.
- **Click any hexagon** → Herdr's native **`terminal.peek`** popup opens over swarm, with its own header (`↗ go to` if the terminal has a pane, `↗ keep` if it is a pane-less sub-agent).
  - Clicking `go to` / `keep` switches to that terminal's tab and automatically closes the swarm overlay underneath.
  - Closing peek normally (✕ / Esc) returns to swarm.
- Optional terminal labels improve grouping: `role=leader`, `project=<name>`, `task=<title>`; otherwise swarm falls back to titles, names, cwd and space names.

## Files

```text
layouts/swarm.json       Herdr layout (clone of main + sidebar swarm-entry block)
mods/swarm/mod.json      mod manifest: overlay 904×625, palette entry "打开 swarm"
mods/swarm/main.js       overlay + sidebar entry + native terminal.peek watcher
mods/swarm/hex.svg       sidebar entry icon
preview.png              anonymized preview screenshot
RECIPE.md                full six-section build brief
README.md                this file
.gitignore
```
