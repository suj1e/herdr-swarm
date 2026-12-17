# swarm — installing agent brief

This repository is one Herdr Community layout folder: a layout (`layouts/swarm.json`) plus one mod (`mods/swarm/`). The nested `mods/swarm/swarm-leader/AGENTS.md` is the leader rules for the bundled leader kit, **not** installation instructions.

If a person gives you this link and asks you to install it, finish the install end-to-end; do not ask them to copy files by hand.

## Steps

1. Read `README.md` and `RECIPE.md`.
2. Find Herdr's app home:
   - Windows: `%USERPROFILE%\.config\herdr-app`
   - macOS / Linux: `~/.config/herdr-app`
3. Copy these into the app home, keeping the folder names exact:
   - `layouts/swarm.json` → `<app home>/layouts/swarm.json`
   - `mods/swarm/` → `<app home>/mods/swarm/` (recursively, **including** `swarm-leader/`)
   Do not remove unrelated files. If a destination already exists, back it up (for example `<name>.bak-<time>`) before replacing it. Never edit Herdr's shipped mods or layouts, `keys.json`, or `settings.json` unless the person asks.
4. Validate from a shell:
   ```sh
   herdr-app check "<app home>/mods/swarm"
   herdr-app status
   ```
   `check` must pass, and `status` should show no errors from the files you wrote.
5. Make the layout active:
   ```sh
   herdr-app do layout.switch --name swarm
   ```
   (or press `ctrl-shift-l` until **swarm** is shown).
6. Do not manually copy `swarm-leader` to `~/herdr-swarm-leader` unless the person asks. On first use, clicking the sidebar **swarm** entry with no existing leader space syncs it automatically, installs `templates/worker.md` into herdr-core, then opens the agent picker.
7. Report what you copied, the `herdr-app check` results, and whether the layout switch succeeded. Do not run `git push`.

## Notes

- Tested with Herdr 0.1.21 and `hc` 0.1.23.
- The layout uses Herdr's shipped `sheet-tabs` tab bar; the **swarm** page tab is a native tab labelled `swarm` (no custom tab icon; Herdr mod panes have no `program.icon`).
- License: Apache-2.0 (see `LICENSE`).
