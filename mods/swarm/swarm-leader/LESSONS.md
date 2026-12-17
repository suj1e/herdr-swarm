# LESSONS

踩过的坑，只追加，不写流水账。每条：日期 / 现象 / 正确做法。
在这里反复验证成稳定的规则，就搬进 `AGENTS.md`，然后从这里删掉。

## 记录

- `hc send --wait` 会把 leader 卡在当前 turn 里，收不到别的汇报 → 发消息不带 `--wait`，发完结束本轮，等 worker 主动汇报。
- `hc rm` 一次只接受一个终端 → 需要清理多个时逐个调用。
- `hc templates`、`hc machine ls` 不支持 `--table`（`hc ls` 支持）。
- Windows 上 herdr-core 模板目录是 `%APPDATA%\herdr-core\templates`，不是 `~/.config/herdr-core/templates`（可运行 `hc templates` 确认 worker 是否被识别）。
- 用户已有终端可能不属于 leader 启动的 children，不能随意 kill/rm。
- Windows 上 `hc` 执行模板命令需要 `sh`；确保 PATH 包含 Git 的 `usr/bin` 目录。若报 `spawn_failed: cannot start "sh"`，检查 PATH 中的 `sh` 位置。
- 在 bash 里写 Windows 路径要加引号或用 `/`（例如 `--cwd '<你的项目目录>'`），否则反斜杠会被 bash 吃掉导致“目录名称无效”。
