# Agent icons (preview)

These SVGs are the unmodified marks used inside the hexagon nodes of `preview.png`.
They are kept here so the preview can be reproduced and the same assets reused by a
future app. All marks remain the trademarks of their respective owners and are used
here only to identify the agent in the screenshot.

| File | Agent | Upstream source | License | Notes |
|---|---|---|---|---|
| `claude-code.svg` | Claude Code | LobeHub Icons — `packages/static-svg/icons/claudecode-color.svg` (https://github.com/lobehub/lobe-icons) | MIT (© 2023 LobeHub) | Byte-identical to Herdr 0.1.21's embedded `claude.svg` (`herdr-app.exe`, `icons/claude.svg`). Mark: pixel wordmark, fill `#D97757`. Trademark: Anthropic / Claude. |
| `codex.svg` | Codex | LobeHub Icons — `packages/static-svg/icons/codex-color.svg` (https://github.com/lobehub/lobe-icons) | MIT (© 2023 LobeHub) | Byte-identical to Herdr 0.1.21's embedded `codex.svg` (`herdr-app.exe`, `icons/codex.svg`). Mark: white rounded tile + purple-blue gradient knot. Trademark: OpenAI / Codex. |
| `omp.svg` | oh-my-pi (`omp`) | Official repo `can1357/oh-my-pi`, `assets/icon.svg` (https://github.com/can1357/oh-my-pi/blob/main/assets/icon.svg) | MIT (© 2025 Mario Zechner, © 2025-2026 Can Bölük, © 2026 Stencil Labs, Inc.) | Official mark: white π-like symbol with orange plugin connector and dots (`#f97316`). Herdr 0.1.21 embeds a monochrome silhouette of the same mark (`icons/omp.svg`). Trademark: oh-my-pi / Stencil Labs. |
| `pi.svg` | Pi | Official repo `earendil-works/pi`, `apps/p4-mac/App/AppIcon.icon/Assets/pi-logo.svg` (https://github.com/earendil-works/pi/blob/main/apps/p4-mac/App/AppIcon.icon/Assets/pi-logo.svg) | MIT (© 2026 Earendil Inc.) | Official Pi app logo mark: three-colour pixel mark (`#f1be58`, `#f08f88`, `#4d9abf`). Herdr 0.1.21 embeds a monochrome version (`icons/pi.svg`). Trademark: Earendil / Pi. |

Source lookup also checked the locally installed CLIs (`claude` 2.1.349, `omp/19.7.0`,
`pi` 1.10.0, `codex-cli` 0.178.0) and `herdr-app.exe` 0.1.21 (embedded `icons/*.svg`
and its `LICENSES.md`: agent icons from LobeHub icons, MIT, plus the agents' own marks).
The CLI binaries/packages themselves contain no standalone icon files, so the icons
above come from Herdr's embedded set (Claude Code, Codex) and the agents' official
GitHub repositories (omp, pi).
