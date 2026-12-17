// swarm · Herdr 主区域页面 + 侧栏入口（同一 mod 的两种 part 角色，无 overlay）
// - props.part === "entry"：侧栏入口行（与 shipped sheet-side 行同规格）；点击/命令打开或切到 swarm 页面 tab。
// - 其它（page）：作为原生 tab 的 mod pane 填满主内容区；swarm 图谱按可用宽高缩放；点六边形只用原生 terminal.peek。
// - 数据：Herdr live terminals()/agents()/panes()/focused()/spaces() + hc ls/get 每 1.2s 补齐状态/cwd/created_ms。
// - 状态：working / blocked / done / idle / error；颜色全部取 Herdr theme；tinted 图标用主题前景色保证浅色主题可见。

import { View, div, svg, image, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, spaces, terminals, agents, panes, focused, run, hc, window, checking, props, layout, nextCommand, knownAgents, openOverlay, closeOverlay, exec, readTextFile, appHome, home, notify, shared, setShared } from "herdr";

const W = 880;
const H = 563;
const CX = 440;
const CY = 274;
const LEADER_R = 51;
const WORKER_R = 26;
const STATUSES = ["working", "blocked", "done", "idle", "error"];
const CHIPS = [{ id: "all", label: "all" }, ...STATUSES.map((s) => ({ id: s, label: s }))];

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

function baseName(p) {
  const clean = String(p || "").replace(/[\\/]+$/, "");
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1] || "";
}
function cleanText(s) {
  return String(s || "")
    .replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "")
    .trim();
}
function stripTitle(s) {
  return cleanText(s).replace(/^[πλ]\s*([>›\-–]\s*)?[\uE000-\uF8FF\u{F0000}-\u{FFFFD}]*\s*/u, "").trim();
}
function taskTitle(t, a, project, hrec) {
  const labels = (t && t.labels) || {};
  if (labels.task) return String(labels.task);
  for (const raw of [t && t.title, a && a.title]) {
    const c = stripTitle(raw);
    if (c && !/^(?:pi|claude|codex|omp)\s*-?$/i.test(c)) return c;
  }
  if (t && t.name) return String(t.name);
  if (t && t.template) return String(t.template);
  if (hrec && hrec.name) return String(hrec.name);
  return project || (a && a.program && a.program.name) || "worker";
}
// Herdr 主题状态色：working / blocked / done / idle / unknown；error 在 Herdr 中按 blocked 处理（主题无 error 色）
function statusColor(t, s) {
  if (s === "working") return t.working || "#e5c07b";
  if (s === "blocked") return t.blocked || "#f0705f";
  if (s === "error") return t.error || t.blocked || "#f0705f";
  if (s === "done") return t.done || "#76a8ff";
  if (s === "idle") return t.idle || t.dim || "#696a6d";
  return t.unknown || t.dim || "#696a6d";
}
function ago(ts, now) {
  if (!ts) return "";
  const d = Math.max(0, now - ts);
  if (d < 15000) return "刚刚";
  if (d < 60000) return Math.round(d / 1000) + " 秒前";
  if (d < 3600000) return Math.round(d / 60000) + " 分钟前";
  if (d < 86400000) return Math.round(d / 3600000) + " 小时前";
  return Math.round(d / 86400000) + " 天前";
}
function fmtDur(ms) {
  if (ms == null || ms < 0) return "";
  if (ms < 60000) return Math.round(ms / 1000) + "s";
  const m = Math.floor(ms / 60000);
  if (m < 60) return m + "m";
  const h = Math.floor(m / 60);
  return h + "h " + (m % 60) + "m";
}
function shortTask(s, max = 12) {
  const a = [...String(s || "")];
  return a.length > max ? a.slice(0, max).join("") + "…" : a.join("");
}

function hexPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (-90 + 60 * i) * Math.PI / 180;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}
function hexFill(pts) { return PathBuilder.fill().add_polygon(pts, true).build(); }
function hexStroke(pts, width) { return PathBuilder.stroke(width).add_polygon(pts, true).build(); }

// 蜂窝背景网格：按当前缩放缓存 Path，窗口尺寸变化时重建对应比例
const latticeCache = new Map();
function latticePath(scale) {
  const key = Math.round(scale * 1000);
  if (latticeCache.has(key)) return latticeCache.get(key);
  try {
    const r = 25 * scale;
    const w = Math.sqrt(3) * r;
    const v = 1.5 * r;
    let b = PathBuilder.stroke(1);
    for (let row = -1; row < (H * scale) / v + 2; row++) {
      for (let col = -1; col < (W * scale) / w + 2; col++) {
        const cx = col * w + (row % 2 ? w / 2 : 0);
        const cy = row * v;
        b = b.add_polygon(hexPoints(cx, cy, r), true);
      }
    }
    const p = b.build();
    if (latticeCache.size > 16) latticeCache.clear();
    latticeCache.set(key, p);
    return p;
  } catch { return null; }
}

// color: 图标对比色（浅色主题用主题前景色；leader 固定深褐底用浅色）
function programIcon(p, size, color) {
  const fg = color || "#98999b";
  if (!p || !p.icon) {
    return div().size(size).flex().items_center().justify_center()
      .child(div().text_size(Math.max(10, size - 10)).text_color(fg).child("◇"));
  }
  if (p.tint) {
    // one-color masks (pi / omp / cursor / ...) must follow the theme foreground, not the program's white table color
    return div().size(size).flex().items_center().justify_center()
      .child(svg(p.icon).size(Math.max(12, size - 6)).text_color(fg));
  }
  return image(p.icon).w(size).h(size).flex_none();
}


// ---------- leader kit sync（swarm-leader 文件随 mod 安装；同步到 ~/herdr-swarm-leader 并装 worker 模板） ----------
function leaderDir() {
  return home().replace(/[\\/]+$/, "") + "/herdr-swarm-leader";
}
function leaderSrc() {
  return appHome().replace(/[\\/]+$/, "") + "/mods/swarm/swarm-leader";
}
function normPath(p) {
  return String(p || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}
function leaderSpaceIds() {
  try {
    const arr = shared("swarm.leaderSpaces");
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}
function markLeaderSpace(id) {
  if (!id) return;
  try {
    const arr = leaderSpaceIds().filter((x) => x !== id);
    arr.push(id);
    setShared("swarm.leaderSpaces", arr.slice(-20));
  } catch {}
}
// 匹配 ~/herdr-swarm-leader 的 space：folder/cwd 指向该目录，或由此入口创建时记下的 space id
function findLeaderSpaces() {
  const dir = normPath(leaderDir());
  const marked = leaderSpaceIds();
  const out = [];
  for (const s of spaces() || []) {
    if (!s) continue;
    const local = s.machine == null || s.machine === "";
    const byFolder = local && normPath(s.folder) === dir;
    if (byFolder || marked.includes(s.id)) out.push(s);
  }
  return out;
}
function spaceSwarmTab(sp) {
  if (!sp) return null;
  const tabIds = new Set((sp.tabs || []).map((t) => t.id));
  const hit = (panes() || []).find((p) => p && p.mod === "swarm" && tabIds.has(p.tab));
  return hit ? hit.tab : null;
}
function psq(v) { return String(v).replace(/'/g, "''"); }
function shq(v) { return "'" + String(v).replace(/'/g, "'\\''") + "'"; }
let syncPromise = null;
let templatesDirCache = null;

async function coreTemplatesDir() {
  if (templatesDirCache) return templatesDirCache;
  const plat = window()?.platform || "";
  // XDG_CONFIG_HOME 优先（与 scripts/install.mjs 保持一致），未设置再回退各平台默认目录
  if (plat === "windows") {
    try {
      const r = await exec("powershell", ["-NoProfile", "-Command", "if ($env:XDG_CONFIG_HOME) { $env:XDG_CONFIG_HOME } else { [Environment]::GetFolderPath('ApplicationData') }"], { timeout: 8000 });
      const base = (r.stdout || "").trim();
      if (r.code === 0 && base) { templatesDirCache = base.replace(/[\\/]+$/, "") + "/herdr-core/templates"; return templatesDirCache; }
    } catch {}
    templatesDirCache = home().replace(/[\\/]+$/, "") + "/AppData/Roaming/herdr-core/templates";
    return templatesDirCache;
  }
  try {
    const r = await exec("sh", ["-c", "printf %s \"${XDG_CONFIG_HOME:-$HOME/.config}\""], { timeout: 4000 });
    const base = (r.stdout || "").trim();
    if (r.code === 0 && base) { templatesDirCache = base.replace(/[\\/]+$/, "") + "/herdr-core/templates"; return templatesDirCache; }
  } catch {}
  templatesDirCache = home().replace(/[\\/]+$/, "") + "/.config/herdr-core/templates";
  return templatesDirCache;
}

async function copyLeaderFiles(src, dst, version) {
  const plat = window()?.platform || "";
  if (plat === "windows") {
    const cmd = [
      "$ErrorActionPreference='Stop'",
      `$s='${psq(src)}'`,
      `$d='${psq(dst)}'`,
      `New-Item -ItemType Directory -Force -Path $d,"$d/templates","$d/scripts" | Out-Null`,
      `Copy-Item -LiteralPath "$s/AGENTS.md" -Destination "$d/AGENTS.md" -Force`,
      `Copy-Item -LiteralPath "$s/VERSION" -Destination "$d/VERSION" -Force`,
      `Copy-Item -LiteralPath "$s/templates/worker.md" -Destination "$d/templates/worker.md" -Force`,
      `Copy-Item -LiteralPath "$s/scripts/install.mjs" -Destination "$d/scripts/install.mjs" -Force`,
      `if (!(Test-Path -LiteralPath "$d/LESSONS.md")) { Copy-Item -LiteralPath "$s/LESSONS.md" -Destination "$d/LESSONS.md" -Force }`,
      `Set-Content -LiteralPath "$d/.swarm-leader-version" -Value '${psq(version)}' -Encoding ASCII`,
    ].join("; ");
    const r = await exec("powershell", ["-NoProfile", "-Command", cmd], { timeout: 25000 });
    return r.code === 0;
  }
  const cmd = [
    `mkdir -p ${shq(dst)}/templates ${shq(dst)}/scripts`,
    `cp ${shq(src + "/AGENTS.md")} ${shq(dst + "/AGENTS.md")}`,
    `cp ${shq(src + "/VERSION")} ${shq(dst + "/VERSION")}`,
    `cp ${shq(src + "/templates/worker.md")} ${shq(dst + "/templates/worker.md")}`,
    `cp ${shq(src + "/scripts/install.mjs")} ${shq(dst + "/scripts/install.mjs")}`,
    `([ -f ${shq(dst + "/LESSONS.md")} ] || cp ${shq(src + "/LESSONS.md")} ${shq(dst + "/LESSONS.md")})`,
    `printf %s ${shq(version)} > ${shq(dst + "/.swarm-leader-version")}`,
  ].join(" && ");
  const r = await exec("sh", ["-c", cmd], { timeout: 25000 });
  return r.code === 0;
}

async function installWorkerTemplate(src, templatesDir) {
  const srcFile = src.replace(/[\\/]+$/, "") + "/templates/worker.md";
  const dstFile = templatesDir.replace(/[\\/]+$/, "") + "/worker.md";
  const body = await readTextFile(srcFile);
  if (body === null) return false;
  const cur = await readTextFile(dstFile);
  if (cur === body) return true;
  // 覆盖前先备份已有 worker.md（若目标存在但内容不同），备份失败则不覆盖
  const bakFile = dstFile + ".bak-" + Date.now();
  const plat = window()?.platform || "";
  if (plat === "windows") {
    const cmd = [
      "$ErrorActionPreference='Stop'",
      `New-Item -ItemType Directory -Force -Path '${psq(templatesDir)}' | Out-Null`,
      `if (Test-Path -LiteralPath '${psq(dstFile)}') { Copy-Item -LiteralPath '${psq(dstFile)}' -Destination '${psq(bakFile)}' -Force }`,
      `Copy-Item -LiteralPath '${psq(srcFile)}' -Destination '${psq(dstFile)}' -Force`,
    ].join("; ");
    const r = await exec("powershell", ["-NoProfile", "-Command", cmd], { timeout: 12000 });
    return r.code === 0;
  }
  const cmd = `mkdir -p ${shq(templatesDir)} && { [ ! -f ${shq(dstFile)} ] || cp ${shq(dstFile)} ${shq(bakFile)}; } && cp ${shq(srcFile)} ${shq(dstFile)}`;
  const r = await exec("sh", ["-c", cmd], { timeout: 12000 });
  return r.code === 0;
}

// 版本比较：源 VERSION vs ~/herdr-swarm-leader/.swarm-leader-version；不一致或目标缺失 → exec 复制
// 托管文件（AGENTS/VERSION/worker.md/install.mjs，LESSONS 仅缺失时 seed）；随后把 worker.md 装进 herdr-core 模板目录。
function syncLeader() {
  if (checking() || !window()) return Promise.resolve(false);
  if (syncPromise) return syncPromise;
  const p = (async () => {
    try {
      const src = leaderSrc(), dst = leaderDir();
      const sv = (await readTextFile(src + "/VERSION"))?.trim();
      if (!sv) return false;
      const dv = (await readTextFile(dst + "/.swarm-leader-version"))?.trim();
      const hasAgents = (await readTextFile(dst + "/AGENTS.md")) !== null;
      if (dv !== sv || !hasAgents) {
        const ok = await copyLeaderFiles(src, dst, sv);
        if (!ok) return false;
      }
      const tdir = await coreTemplatesDir();
      return await installWorkerTemplate(src, tdir);
    } catch { return false; }
    finally {
      if (syncPromise === p) syncPromise = null;
    }
  })();
  syncPromise = p;
  return p;
}

export default class Swarm extends View {
  init(_props, cx) {
    const part = props()?.part;
    this.isEntry = part === "entry";
    this.isPicker = part === "picker";
    this.isPage = !this.isEntry && !this.isPicker;
    this.width = null;
    this.pageSize = null;
    this.filter = "all";
    this.fetching = false;
    this.opening = false;
    this.following = null;
    this.hcMap = {};
    this.detailMap = {};
    if (this.isPicker) {
      this.agents = [];
      this.agentErr = false;
      this.handle = cx.focus_handle();
      try { this.handle.focus(); } catch {}
      try { const cached = shared("swarm.agents"); if (Array.isArray(cached)) this.agents = cached; } catch {}
      if (!checking()) {
        cx.spawn(async (cx) => {
          try {
            const list = await knownAgents({});
            this.agents = Array.isArray(list) ? list : [];
            this.agentErr = false;
            try { setShared("swarm.agents", this.agents); } catch {}
          } catch { this.agentErr = true; }
          cx.notify();
        });
      }
      return;
    }
    // 入口 copy 与 page copy 都可接收 palette 的自定义命令 swarm.open（entry 常驻侧栏，page 活跃时也在）
    if (!checking()) {
      try {
        cx.spawn(async () => {
          for (;;) {
            const c = await nextCommand();
            if (c === "open") this.openSwarm();
          }
        });
      } catch {}
    }
    if (this.isEntry) return;
    if (!checking()) this.enrich(cx);
    // 实时刷新：1.2s 轮询 hc ls（状态/turn/cwd）+ 有 parent 的 worker 状态变化时/12s hc get
    cx.timer.every(1200, (cx) => {
      const w = window();
      if (w && w.visible === false) return;
      this.enrich(cx);
      cx.notify();
    });
  }

  // 打开/切到 swarm 主区域 tab（不弹 overlay）：优先当前 space 已有的 mod==="swarm" pane；
  // 否则 tab.new { mod:"swarm", props:{part:"page"}, name:"swarm", focus:true }。
  openSwarm() {
    const curSpace = focused()?.space || null;
    const allSpaces = spaces() || [];
    const pagePanes = (panes() || []).filter((p) => p && p.mod === "swarm");
    const spaceOf = (tabId) => allSpaces.find((s) => (s.tabs || []).some((t) => t.id === tabId)) || null;
    let hit = null;
    for (const p of pagePanes) {
      const sp = spaceOf(p.tab);
      if (sp && sp.id === curSpace) { hit = { p, sp }; break; }
    }
    if (!hit) {
      for (const p of pagePanes) {
        const sp = spaceOf(p.tab);
        if (sp) { hit = { p, sp }; break; }
      }
    }
    if (hit) {
      if (hit.sp && !hit.sp.active) run("space.select", { id: hit.sp.id });
      run("tab.select", { id: hit.p.tab });
    } else {
      run("tab.new", { mod: "swarm", name: "swarm", props: { part: "page" }, focus: true });
    }
  }

  // 侧栏入口点击：
  // 1) 已存在 ~/herdr-swarm-leader 的 space（folder/cwd 匹配或 leader space 标记）→ 切到该 space；有 swarm page tab 就切过去，没有就 tab.new（不弹 picker）
  // 2) 没有该 space → syncLeader → 原生 picker 选已装 agent → 新建 leader space（agent tab）+ swarm page tab
  onEntryClick(cx) {
    if (checking()) return;
    const matched = findLeaderSpaces();
    if (matched.length > 0) {
      const sp = matched.find((s) => s.active) || matched.find((s) => spaceSwarmTab(s)) || matched[0];
      markLeaderSpace(sp.id);
      run("space.select", { id: sp.id });
      const tabId = spaceSwarmTab(sp);
      if (tabId) run("tab.select", { id: tabId });
      else run("tab.new", { space: sp.id, mod: "swarm", name: "swarm", props: { part: "page" }, focus: true });
      return;
    }
    if (this.opening) return;
    this.opening = true;
    cx.spawn(async (cx2) => {
      try {
        const ok = await syncLeader();
        if (!ok) {
          notify({
            title: "swarm",
            body: "swarm-leader 同步失败：请检查 ~/.config/herdr-app/mods/swarm/swarm-leader 或手动运行 node ~/herdr-swarm-leader/scripts/install.mjs",
            level: "warning",
            timeout: 5000,
          });
          return;
        }
        openOverlay({ mod: "swarm", kind: "dialog", width: 350, height: 330, props: { part: "picker", folder: leaderDir() } });
      } catch {
        try { notify({ title: "swarm", body: "swarm-leader 同步失败", level: "warning", timeout: 5000 }); } catch {}
      } finally {
        this.opening = false;
      }
    });
  }
  // picker 选 agent：登记 pendingCreate → 新 space(cwd=~/herdr-swarm-leader, 首 tab=agent)；
  // 由常驻的侧栏 entry copy 在 render 中接管后续：等新 space 进入模型 → 标记 → 建 swarm page tab（带重试/校验）。
  chooseAgent(a) {
    const overlay = props()?.overlay;
    const dir = leaderDir();
    const before = (spaces() || []).map((s) => s.id);
    try {
      setShared("swarm.pendingCreate", {
        token: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2),
        before,
        dir,
        at: Date.now(),
      });
    } catch {}
    run("space.new", { folder: dir, argv: a.run, tab: a.name, focus: true });
    if (overlay) closeOverlay(overlay);
  }

  // 入口 copy 持久存在；检测到 pendingCreate 就启动自己的任务（不依赖 picker overlay 生命周期）
  followPendingIfNeeded(cx) {
    if (checking()) return;
    let p = null;
    try { p = shared("swarm.pendingCreate"); } catch { return; }
    if (!p || !p.token) return;
    if (this.following === p.token) return;
    this.following = p.token;
    try {
      cx.spawn(async (c) => { await this.followPending(c, p); });
    } catch (e) {
      this.following = null;
      try { notify({ title: "swarm", body: "无法启动 swarm 标签页创建任务，请点击侧栏 swarm 入口重试", level: "warning", timeout: 5000 }); } catch {}
    }
  }

  async followPending(c, p) {
    try {
      const dir = normPath(p.dir || leaderDir());
      const before = new Set(Array.isArray(p.before) ? p.before : []);
      let spaceId = null;
      // space.new 后 spaces() 不一定立刻更新：轮询到带目标 folder 的新 space 出现（最多 ~15s）
      for (let i = 0; i < 150; i++) {
        const sp = spaces() || [];
        const fresh = sp.find((s) => !before.has(s.id) && (s.machine == null || s.machine === "") && normPath(s.folder) === dir);
        if (fresh) { spaceId = fresh.id; break; }
        await c.sleep(100);
      }
      if (!spaceId) {
        const sp = spaces() || [];
        const cand = sp.find((s) => (s.machine == null || s.machine === "") && normPath(s.folder) === dir && s.active)
          || sp.find((s) => (s.machine == null || s.machine === "") && normPath(s.folder) === dir);
        if (cand) spaceId = cand.id;
      }
      if (!spaceId) {
        notify({ title: "swarm", body: "未找到新建的 leader space，请点击侧栏 swarm 入口重试", level: "warning", timeout: 5000 });
        return;
      }
      markLeaderSpace(spaceId);
      const ok = await this.ensureSwarmTab(c, spaceId, false);
      if (!ok) notify({ title: "swarm", body: "swarm 标签页创建失败，请点击侧栏 swarm 入口重试", level: "warning", timeout: 5000 });
    } catch (e) {
      try { notify({ title: "swarm", body: "创建 swarm 标签页时出错，请点击侧栏 swarm 入口重试", level: "warning", timeout: 5000 }); } catch {}
    } finally {
      this.following = null;
      try {
        const cur = shared("swarm.pendingCreate");
        if (!cur || cur.token === p.token) setShared("swarm.pendingCreate", null);
      } catch {}
    }
  }

  // 建 swarm page tab 并校验；tab.new 可能因 space 刚建好尚不可结构操作而失败，重试且避免重复建 tab
  async ensureSwarmTab(c, spaceId, focus) {
    for (let attempt = 0; attempt < 6; attempt++) {
      let sp = (spaces() || []).find((s) => s.id === spaceId);
      if (!sp) { await c.sleep(120); continue; }
      if (spaceSwarmTab(sp)) return true;
      const beforeCount = (sp.tabs || []).length;
      run("tab.new", { space: spaceId, mod: "swarm", name: "swarm", props: { part: "page" }, focus: !!focus });
      await c.sleep(200);
      sp = (spaces() || []).find((s) => s.id === spaceId);
      if (!sp) continue;
      if (spaceSwarmTab(sp)) return true;
      if ((sp.tabs || []).length > beforeCount) {
        // tab 已经出现，再等 panes() 数据补齐；避免重复 tab.new
        for (let j = 0; j < 5; j++) {
          await c.sleep(150);
          sp = (spaces() || []).find((s) => s.id === spaceId);
          if (sp && spaceSwarmTab(sp)) return true;
        }
        if ((sp?.tabs || []).some((t) => t.name === "swarm")) return true;
      }
      await c.sleep(120);
    }
    return false;
  }
  renderPicker(cx) {
    const t = theme();
    const agents = Array.isArray(this.agents) ? this.agents : [];
    const installed = agents.filter((a) => a && a.installed);
    const row = (a, i) => h_flex().id("swarm-pick-" + a.key).h(31).px(9).gap(9).rounded(7).items_center().flex_none().cursor_pointer()
      .text_color(t.foreground).hover((s) => s.bg(t.selected))
      .on_click((_e, cx) => { cx.stop_propagation(); this.chooseAgent(a); })
      .child(a.tint ? svg(a.icon).size(15).flex_none().text_color(t.foreground) : image(a.icon).w(15).h(15).flex_none())
      .child(div().flex_1().min_w(0).truncate().child(a.name || a.key))
      .child(div().text_size(11).text_color(t.dim).child(i < 9 ? String(i + 1) : ""));
    const list = v_flex().id("swarm-agent-list").flex_1().min_h(0).gap(1).overflow_y_scrollbar()
      .when(installed.length > 0, (el) => el.children(installed.map((a, i) => row(a, i))))
      .when(installed.length === 0 && !this.agentErr, (el) => el.child(div().px(9).py(10).text_color(t.dim).child(this.agents.length ? "没有检测到已安装的 agent" : "正在检测已安装的 agent…")))
      .when(installed.length === 0 && this.agentErr, (el) => el.child(div().px(9).py(10).text_color(t.dim).child("无法检测已安装的 agent（请检查 PATH / hc 环境）")));
    return v_flex().id("swarm-picker").size_full().bg(t.popover).p(6).gap(2).text_size(12.8).track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.modifiers.control || e.modifiers.platform || e.modifiers.alt) return;
        if (e.key === "escape") { const ov = props()?.overlay; if (ov) closeOverlay(ov); return; }
        const a = /^[1-9]$/.test(e.key) ? installed[Number(e.key) - 1] : null;
        if (a) this.chooseAgent(a);
      })
      .child(h_flex().px(9).pt(3).pb(5).items_center().gap(8)
        .child(div().flex_1().font_weight(600).text_color(t.foreground).child("选择 Agent 启动 leader 会话"))
        .child(h_flex().id("swarm-picker-cancel").h(22).px(7).rounded(5).items_center().cursor_pointer().hover((s) => s.bg(t.hover))
          .text_color(t.muted).on_click(() => { const ov = props()?.overlay; if (ov) closeOverlay(ov); }).child("取消")))
      .child(div().px(9).pb(4).text_size(11).text_color(t.dim).truncate().child("cwd ~/herdr-swarm-leader · 已安装 agent"))
      .child(list);
  }

  enrich(cx) {
    if (checking() || this.isEntry || this.isPicker || this.fetching) return;
    this.fetching = true;
    cx.spawn(async (cx) => {
      try {
        const timeout = (ms) => cx.sleep(ms).then(() => ({ code: -1, stdout: "", stderr: "timeout" }));
        const r = await Promise.race([hc(["ls", "--json"]), timeout(4000)]);
        if (r.code !== 0 || !r.stdout) throw new Error("hc ls failed");
        const data = JSON.parse(r.stdout);
        const map = {};
        const list = Array.isArray(data.terminals) ? data.terminals : [];
        for (const t of list) if (t && t.address) map[t.address] = t;
        this.hcMap = map;
        for (const t of list) {
          if (!t.parent) continue;
          const prev = this.detailMap[t.address];
          if (prev && prev.status === t.status && Date.now() - prev.at < 12000) continue;
          try {
            const g = await Promise.race([hc(["get", t.address]), timeout(3000)]);
            if (g.code === 0 && g.stdout) {
              const rec = JSON.parse(g.stdout);
              this.detailMap[t.address] = {
                at: Date.now(),
                status: t.status || null,
                createdMs: rec.created_ms || null,
                cwd: (rec.foreground && rec.foreground.cwd) || rec.cwd || null,
                statusMs: rec.status_ms || null,
              };
            }
          } catch {}
        }
        cx.notify();
      } catch {} finally {
        this.fetching = false;
      }
    });
  }

  collect() {
    const now = Date.now();
    const tel = typeof terminals === "function" ? (terminals() || []) : [];
    const ag = typeof agents === "function" ? (agents() || []) : [];
    const pn = typeof panes === "function" ? (panes() || []) : [];
    const agMap = new Map(ag.map((a) => [a.address, a]));
    const paneCwd = new Map();
    for (const p of pn) if (p && p.terminal) paneCwd.set(p.terminal, p.cwd || null);
    const liveTel = tel.filter((t) => t && t.state === "live");
    const liveSet = new Set(liveTel.map((t) => t.address));
    const nodes = [];
    for (const t of liveTel) {
      const a = agMap.get(t.address) || null;
      const hrec = this.hcMap[t.address] || null;
      const drec = this.detailMap[t.address] || null;
      // 有 pane 的 agent 用 Herdr agents() 的规范化状态；无 pane 的 worker 用 hc/terminal 原始状态
      const raw = (a && a.status) || (hrec && hrec.status) || t.status || null;
      if (!raw) continue;
      const status = STATUSES.includes(raw) ? raw : "idle";
      const labels = t.labels || {};
      const where = labels.where ? String(labels.where).split(" / ")[0] : "";
      const cwd = (a && paneCwd.get(t.address)) || t.cwd || (drec && drec.cwd) || (hrec && hrec.cwd) || null;
      const project = labels.project || baseName(cwd) || where || (a && a.space_name) || "未归属";
      const parent = t.parent && liveSet.has(t.parent) ? t.parent : (t.parent || null);
      nodes.push({
        address: t.address,
        name: t.name || (hrec && hrec.name) || null,
        template: t.template || null,
        labels,
        parent,
        status,
        app: (a && a.app) || null,
        title: (a && a.title) || t.title || null,
        since: (a && a.since) || null,
        statusMs: t.status_ms || (drec && drec.statusMs) || null,
        turn: t.turn != null ? t.turn : (hrec && hrec.turn != null ? hrec.turn : null),
        createdMs: t.created_ms || (drec && drec.createdMs) || null,
        cwd,
        project,
        task: taskTitle(t, a, project, hrec),
        program: (a && a.program) || t.program || null,
        pinned: Boolean(labels["herdr.pinned"] || (a && a.pinned)),
        pane: a ? a.pane : null,
        spaceId: a ? a.space : null,
        tabId: a ? a.tab : null,
      });
    }
    const byAddr = new Map(nodes.map((n) => [n.address, n]));
    const kids = new Map();
    for (const n of nodes) {
      if (n.parent && byAddr.has(n.parent)) {
        if (!kids.has(n.parent)) kids.set(n.parent, []);
        kids.get(n.parent).push(n.address);
      }
    }
    const desc = (addr) => {
      let c = 0; const st = [...(kids.get(addr) || [])]; const seen = new Set();
      while (st.length) { const a = st.pop(); if (seen.has(a)) continue; seen.add(a); c++; for (const k of kids.get(a) || []) st.push(k); }
      return c;
    };
    const ranked = [...nodes].sort((x, y) => {
      const rx = (x.labels.role === "leader" ? 1000 : 0) + desc(x.address) * 10 + (x.pinned ? 2 : 0) + (x.status === "working" ? 0.5 : 0);
      const ry = (y.labels.role === "leader" ? 1000 : 0) + desc(y.address) * 10 + (y.pinned ? 2 : 0) + (y.status === "working" ? 0.5 : 0);
      return ry - rx || x.address.localeCompare(y.address);
    });
    const leader = ranked[0] || null;
    if (leader) { leader.isLeader = true; leader.task = leader.labels.task || ("leader · " + leader.project); }
    const walk = (addr) => {
      for (const k of kids.get(addr) || []) { const n = byAddr.get(k); if (n) n.childOfLeader = true; walk(k); }
    };
    if (leader) walk(leader.address);
    const workers = nodes.filter((n) => !n.isLeader);

    const rank = { blocked: 4, error: 4, working: 3, done: 2, idle: 1 };
    const groups = new Map();
    for (const w of workers) {
      if (!groups.has(w.project)) groups.set(w.project, []);
      groups.get(w.project).push(w);
    }
    const projects = [...groups.entries()].map(([name, members]) => {
      members.sort((a, b) => (rank[b.status] || 0) - (rank[a.status] || 0) || a.address.localeCompare(b.address));
      return { name, members, top: members[0].status };
    }).sort((a, b) => (rank[b.top] || 0) - (rank[a.top] || 0) || b.members.length - a.members.length || a.name.localeCompare(b.name));

    const counts = { all: workers.length, working: 0, blocked: 0, done: 0, idle: 0, error: 0 };
    for (const w of workers) if (counts[w.status] != null) counts[w.status]++;
    return { now, nodes, workers, leader, projects, counts };
  }

  matches(n) {
    return this.filter === "all" || n.status === this.filter;
  }

  // 点击六边形：只用 Herdr 原生 terminal.peek 弹窗；无自定义 overlay/watchPeek。
  jump(n) {
    run("terminal.peek", { terminal: n.address });
  }

  layout(d) {
    const projects = d.projects || [];
    const n = projects.length;
    const rx = n <= 2 ? 264 : n <= 4 ? 282 : 296;
    const ry = n <= 2 ? 150 : n <= 4 ? 176 : 183;
    const start = n === 1 ? Math.PI / 2 : -Math.PI / 2 + 0.36;
    const DX = Math.sqrt(3) * WORKER_R * 1.02;
    const DY = 1.5 * WORKER_R * 1.04;
    const NEI = [[0, 0], [DX, 0], [DX / 2, DY], [-DX / 2, DY], [-DX, 0], [-DX / 2, -DY], [DX / 2, -DY]];
    const pos = new Map();
    const clusters = projects.map((p, i) => {
      const a = start + i * (Math.PI * 2 / Math.max(1, n));
      const ax = CX + rx * Math.cos(a);
      const ay = CY + ry * Math.sin(a);
      const k = p.members.length;
      const raw = [];
      for (let j = 0; j < k; j++) {
        if (j < NEI.length) raw.push(NEI[j]);
        else raw.push([DX * 2 * Math.cos((j - NEI.length) * Math.PI / 3), DY * 1.5 * Math.sin((j - NEI.length) * Math.PI / 3)]);
      }
      const mx = raw.reduce((s, q) => s + q[0], 0) / Math.max(1, k);
      const my = raw.reduce((s, q) => s + q[1], 0) / Math.max(1, k);
      const placed = [];
      p.members.forEach((w, j) => {
        const px = ax + raw[j][0] - mx;
        const py = ay + raw[j][1] - my;
        pos.set(w.address, { x: px, y: py });
        placed.push({ address: w.address, x: px, y: py });
      });
      const bottom = Math.max(...placed.map((q) => q.y)) + WORKER_R;
      return { name: p.name, ax, ay, bottom, members: placed };
    });
    return { pos, clusters };
  }

  hexNode(n, isLeader, r, size, t, s) {
    const c0 = size / 2;
    const color = statusColor(t, n.status);
    const dim = !isLeader && !this.matches(n);
    const px = (v) => Math.max(1, v * s);
    const fill = hexFill(hexPoints(c0, c0, r));
    const ring = hexStroke(hexPoints(c0, c0, r), isLeader ? Math.max(1.6, 2.4 * s) : Math.max(1.2, 2 * s));
    const inner = hexStroke(hexPoints(c0, c0, Math.max(2, r - 7 * s)), Math.max(0.7, s));
    const pulse = hexStroke(hexPoints(c0, c0, r + 6 * s), Math.max(2, 5 * s));
    const halo = hexStroke(hexPoints(c0, c0, r + 11 * s), Math.max(3, 8 * s));
    const working = n.status === "working";
    const blockedPulse = n.status === "blocked" || n.status === "error";
    const iconSize = Math.max(12, (isLeader ? 37 : 24) * s);
    const badgeText = n.status === "blocked" ? "!" : n.status === "error" ? "×" : n.status === "done" ? "✓" : "";

    let el = div().id("swarm-hex-" + n.address).relative().w(size).h(size).flex().items_center().justify_center().cursor_pointer()
      .opacity(dim ? 0.13 : 1)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        this.jump(n);
      });

    const fillBg = isLeader ? Background.linear_gradient(90, "#3b2b0f", "#1a160c") : Background.linear_gradient(90, t.raised || "#2c2e31", t.surface || "#17191d");
    el = el.child(globalThis.window.paint_path(fill, fillBg).absolute().left(0).top(0).w(size).h(size));
    el = el.child(globalThis.window.paint_path(inner, "#ffffff12").absolute().left(0).top(0).w(size).h(size));
    // working 呼吸：外晕 + 内圈 + 主环三层（900ms，与 Herdr working spinner 同节奏）；loop 必须挂在外层 div 上
    if (working) {
      el = el.child(div().absolute().left(0).top(0).w(size).h(size)
        .loop("opacity", { from: 0.08, to: 0.85, period: 900 })
        .child(globalThis.window.paint_path(halo, color + "30").absolute().left(0).top(0).w(size).h(size)));
    }
    if (isLeader || working || blockedPulse) {
      let p = div().absolute().left(0).top(0).w(size).h(size)
        .child(globalThis.window.paint_path(pulse, color + "40").absolute().left(0).top(0).w(size).h(size));
      if (working || blockedPulse) p = p.loop("opacity", { from: 0.22, to: 1, period: working ? 900 : 1000 });
      el = el.child(p);
    }
    let ringEl = globalThis.window.paint_path(ring, color).absolute().left(0).top(0).w(size).h(size);
    if (working) ringEl = div().absolute().left(0).top(0).w(size).h(size).loop("opacity", { from: 0.62, to: 1, period: 900 }).child(ringEl);
    el = el.child(ringEl);
    // tinted mask 图标：浅色主题用深色 theme.foreground（不再用 program.color 的固定白），leader 固定深褐底用浅色
    el = el.child(programIcon(n.program, iconSize, isLeader ? "#f6efe0" : (t.foreground || "#eeeeef")));
    if (badgeText) {
      const bs = Math.max(11, (isLeader ? 18 : 15) * s);
      const offR = Math.round(Math.max(5, (isLeader ? 24 : 15) * s));
      const offB = Math.round(Math.max(6, (isLeader ? 27 : 17) * s));
      el = el.child(div().absolute().right(offR).bottom(offB).w(bs).h(bs).rounded_full()
        .bg(t.background || "#17191d").border(1).border_color(color).flex().items_center().justify_center()
        .text_size(Math.max(8, (isLeader ? 11 : 9.5) * s)).font_weight(700).text_color(color).child(badgeText));
    } else if (n.status === "working") {
      const bs = Math.max(5, (isLeader ? 10 : 8) * s);
      el = el.child(div().absolute().right(Math.round(Math.max(6, (isLeader ? 27 : 19) * s))).bottom(Math.round(Math.max(7, (isLeader ? 30 : 21) * s))).w(bs).h(bs).rounded_full().bg(color)
        .loop("opacity", { from: 0.45, to: 1, period: 900 }));
    }
    if (isLeader) {
      const st = Math.max(14, 18 * s);
      const sp = Math.max(6, 17 * s);
      el = el.child(div().absolute().left(Math.round(sp)).top(Math.round(sp)).w(st).h(st).rounded_full().bg("#1b1508").border(1).border_color(t.working || "#e5c07b")
        .flex().items_center().justify_center().child(div().text_size(Math.max(8, 10 * s)).text_color(t.working || "#e5c07b").child("★")));
    }
    return el;
  }

  chip(t, f, count, active) {
    const statusLike = f.id !== "all";
    const c = statusLike ? statusColor(t, f.id) : (t.foreground || "#eeeeef");
    const bg = active ? (statusLike ? c + "26" : (t.selected || "#ffffff17")) : (t.hover || "#ffffff0e");
    const bd = active ? (statusLike ? c + "80" : (t.border || "#ffffff2e")) : (t.border || "#ffffff18");
    const fg = active ? c : (t.muted || "#98999b");
    return h_flex().id("swarm-chip-" + f.id).h(28).px(10).gap(6).rounded(14).items_center().cursor_pointer()
      .bg(bg).border(1).border_color(bd)
      .hover((s) => s.bg(statusLike && active ? c + "33" : (t.selected || "#ffffff17")))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        this.filter = this.filter === f.id && f.id !== "all" ? "all" : f.id;
        cx.notify();
      })
      .child(div().text_size(12).text_color(fg).child(f.label))
      .child(div().text_size(11).text_color(active ? fg : (t.dim || "#696a6d")).child(String(count)));
  }

  renderEntry(cx) {
    this.followPendingIfNeeded(cx);
    const t = theme();
    const side = findNode(layout(), "sidebar");
    const px = this.width != null ? this.width : (side?.size?.px ?? 268);
    const rail = px < 140;
    const open = (cx) => this.onEntryClick(cx);
    const measure = (size, cx) => { if (this.width !== size.width) { this.width = size.width; cx.notify(); } };

    // 与 Herdr 侧栏原生 Space 行同规格
    if (rail) {
      return h_flex().id("swarm-entry-root").size_full().pt(1).flex_none().justify_center().items_center().bg(t.chrome)
        .on_size_change(measure)
        .child(h_flex().id("swarm-entry-cell").w(32).h(26).flex_none().rounded(6).justify_center().items_center()
          .hover((s) => s.bg(t.hover)).cursor_pointer().tooltip("打开 swarm")
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => { cx.stop_propagation(); open(cx); })
          .child(svg("mods/swarm/hex.svg").size(16).text_color(t.working || "#e5c07b")));
    }

    return v_flex().id("swarm-entry-root").size_full().pt(1).justify_center().px(8).bg(t.chrome)
      .on_size_change(measure)
      .child(h_flex().id("swarm-entry-row").size_full().h(30).px(8).gap(9).items_center().rounded(7)
        .hover((s) => s.bg(t.hover)).cursor_pointer().tooltip("打开 swarm")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => { cx.stop_propagation(); open(cx); })
        .child(h_flex().w(15).flex_none().items_center().justify_center()
          .child(svg("mods/swarm/hex.svg").size(15).text_color(t.working || "#e5c07b")))
        .child(div().flex_none().text_size(13).text_color(t.muted).child("swarm")));
  }

  // 主区域页面（tab 的 mod pane）：按可用尺寸等比缩放整个 swarm 画布；主题背景填满 pane。
  renderPage(cx) {
    const t = theme();
    const d = this.collect();
    const c = d.counts;
    const now = d.now;
    const gold = t.working || "#e5c07b";

    const page = this.pageSize;
    const availW = page ? page.width : W + 20;
    const availH = page ? page.height : H + 84;
    const wrapChips = availW - 20 < 430;
    const headerH = wrapChips ? 66 : 36;
    const rawScale = Math.min((availW - 20) / W, (availH - 20 - headerH) / H);
    const s = Math.max(0.45, Math.min(1.35, rawScale));

    const chips = h_flex().id("swarm-chips").flex_none().w_full().flex_wrap().justify_center().items_center().gap(6)
      .children(CHIPS.map((f) => this.chip(t, f, c[f.id] ?? 0, this.filter === f.id)));

    const root = v_flex().id("swarm-page-root").size_full().bg(t.background || "#17191d").p(10).gap(6).items_center().justify_center()
      .on_size_change((size, cx) => {
        const prev = this.pageSize;
        if (!prev || Math.abs(prev.width - size.width) > 0.5 || Math.abs(prev.height - size.height) > 0.5) {
          this.pageSize = { width: size.width, height: size.height };
          cx.notify();
        }
      })
      .child(chips);

    if (!d.nodes.length) {
      return root.child(div().id("swarm-empty").flex_1().w_full().flex().items_center().justify_center()
        .child(v_flex().items_center().gap(8)
          .child(div().text_size(46).text_color(gold).opacity(0.5).child("⬡"))
          .child(div().text_size(16).font_weight(600).text_color(t.foreground).child("swarm 暂时空着"))
          .child(div().text_size(12).text_color(t.muted).child("没有发现任何有状态的终端（working / blocked / done / idle / error）。"))));
    }

    const lay = this.layout(d);
    const byAddr = new Map(d.nodes.map((n) => [n.address, n]));
    const gw = W * s, gh = H * s;
    const lcx = CX * s, lcy = CY * s;
    let g = div().id("swarm-graph").relative().w(gw).h(gh).flex_none();

    const lp = latticePath(s);
    if (lp) g = g.child(globalThis.window.paint_path(lp, gold + "12").absolute().left(0).top(0).w(gw).h(gh));

    const workers = d.workers || [];
    let linkIndex = 0;
    const dotEls = [];
    const labelEls = [];
    for (const w of workers) {
      const pos = lay.pos.get(w.address);
      if (!pos) continue;
      const i = linkIndex++;
      const ax = lcx, ay = lcy, bx = pos.x * s, by = pos.y * s;
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const primary = Boolean(w.childOfLeader);
      const curv = (primary ? 32 : 26) * s * (i % 2 === 0 ? 1 : -1);
      const c1x = ax + dx * 0.28 + nx * curv, c1y = ay + dy * 0.28 + ny * curv;
      const c2x = ax + dx * 0.72 + nx * curv, c2y = ay + dy * 0.72 + ny * curv;
      const dim = !this.matches(w);
      try {
        if (primary) {
          const blocked = w.status === "blocked" || w.status === "error";
          const col = blocked ? (t.blocked || "#f0705f") : gold;
          const glow = PathBuilder.stroke(Math.max(1.2, 6 * s)).move_to(ax, ay).cubic_bezier_to(bx, by, c1x, c1y, c2x, c2y).build();
          const main = PathBuilder.stroke(Math.max(0.9, 2.2 * s)).move_to(ax, ay).cubic_bezier_to(bx, by, c1x, c1y, c2x, c2y).build();
          g = g.child(globalThis.window.paint_path(glow, col + "2e").absolute().left(0).top(0).w(gw).h(gh).opacity(dim ? 0.12 : 1));
          g = g.child(globalThis.window.paint_path(main, col).absolute().left(0).top(0).w(gw).h(gh).opacity(dim ? 0.12 : 0.92));
          for (const tt of [0.42, 0.78]) {
            const u = 1 - tt;
            const px = u * u * u * ax + 3 * u * u * tt * c1x + 3 * u * tt * tt * c2x + tt * tt * tt * bx;
            const py = u * u * u * ay + 3 * u * u * tt * c1y + 3 * u * tt * tt * c2y + tt * tt * tt * by;
            if (!dim) {
              const ds = Math.max(3, 5 * s);
              dotEls.push(div().absolute().left(px - ds / 2).top(py - ds / 2).w(ds).h(ds).rounded_full().bg(t.foreground || "#fff0c7")
                .loop("opacity", { from: 0.45, to: 1, period: 1700 }));
            }
          }
          const mx = (ax + 3 * c1x + 3 * c2x + bx) / 8;
          const my = (ay + 3 * c1y + 3 * c2y + by) / 8;
          const dur = w.createdMs ? fmtDur(now - w.createdMs) : "";
          const text = dur ? `派活 ${dur}` : "派活";
          if (!dim) {
            const lh = Math.max(13, 15 * s), lf = Math.max(8, 10 * s);
            const lw = Math.max(54, 88 * s);
            labelEls.push(h_flex().absolute().left(mx - lw / 2).top(my - (23 * s)).w(lw).justify_center()
              .child(div().h(lh).px(Math.max(3, 4 * s)).rounded(4).bg((t.background || "#17191d") + "d9").flex().items_center()
                .child(div().text_size(lf).text_color(gold).child(text))));
          }
        } else {
          const pathD = PathBuilder.stroke(Math.max(0.8, 1.3 * s)).move_to(ax, ay).cubic_bezier_to(bx, by, c1x, c1y, c2x, c2y)
            .dash_array([Math.max(1.5, 3 * s), Math.max(2.5, 5 * s)]).build();
          g = g.child(globalThis.window.paint_path(pathD, gold + "55").absolute().left(0).top(0).w(gw).h(gh).opacity(dim ? 0.1 : 1));
        }
      } catch {}
    }
    for (const el of dotEls) g = g.child(el);
    for (const el of labelEls) g = g.child(el);

    const nodeSize = 2 * (WORKER_R + 9) * s;
    const leaderSize = 2 * (LEADER_R + 12) * s;
    if (d.leader) {
      g = g.child(this.hexNode(d.leader, true, LEADER_R * s, leaderSize, t, s).absolute().left(lcx - leaderSize / 2).top(lcy - leaderSize / 2));
      const lt = "LEADER · " + (d.leader.name || d.leader.address);
      const lf = Math.max(8, 10.5 * s);
      const lw = Math.max(70, [...lt].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? lf * 0.72 : lf * 0.6), 0) + Math.max(14, 20 * s));
      const lh = Math.max(14, 20 * s);
      g = g.child(h_flex().absolute().left(lcx - lw / 2).top(lcy + LEADER_R * s + 7 * s).w(lw).h(lh).rounded(lh / 2)
        .bg(gold + "24").border(1).border_color(gold + "8c").items_center().justify_center()
        .child(div().text_size(lf).font_weight(700).text_color(gold).child(lt)));
    }
    for (const w of workers) {
      const pos = lay.pos.get(w.address);
      if (!pos) continue;
      g = g.child(this.hexNode(w, false, WORKER_R * s, nodeSize, t, s).absolute().left(pos.x * s - nodeSize / 2).top(pos.y * s - nodeSize / 2));
    }

    // task 胶囊 + 项目名
    for (const w of workers) {
      const pos = lay.pos.get(w.address);
      if (!pos) continue;
      const dim = !this.matches(w);
      const pillColor = statusColor(t, w.status);
      const text = shortTask(w.task, 12);
      const fs = Math.max(8, 10.5 * s);
      const tw = Math.min(Math.max(84, 122 * s), Math.max(Math.max(28, 34 * s), [...text].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? fs : fs * 0.57), 0) + Math.max(10, 16 * s)));
      const ph = Math.max(14, 18 * s);
      const py = pos.y * s + WORKER_R * s + 6 * s;
      g = g.child(h_flex().absolute().left(pos.x * s - tw / 2).top(py).w(tw).h(ph).rounded(ph / 2)
        .bg((t.background || "#17191d") + "d9").border(1).border_color(pillColor + "73").items_center().justify_center().opacity(dim ? 0.13 : 1)
        .child(div().max_w(tw - 8).truncate().text_size(fs).text_color(pillColor).child(text)));
    }
    for (const cl of lay.clusters) {
      const dim = !cl.members.some((m) => { const n = byAddr.get(m.address); return n && this.matches(n); });
      const pw = Math.max(90, 120 * s);
      const pf = Math.max(9, 11.5 * s);
      g = g.child(h_flex().absolute().left(cl.ax * s - pw / 2).top(cl.bottom * s + 26 * s).w(pw).justify_center().opacity(dim ? 0.35 : 1)
        .child(div().max_w(pw).truncate().text_size(pf).font_weight(600).text_color(t.foreground || "#eeeeef").child(cl.name)));
    }

    return root.child(g);
  }

  render(cx) {
    if (this.isPicker) return this.renderPicker(cx);
    if (this.isEntry) return this.renderEntry(cx);
    return this.renderPage(cx);
  }
}
