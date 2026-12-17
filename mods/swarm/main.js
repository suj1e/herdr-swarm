// swarm · Herdr overlay + 侧栏入口（合并为一个 mod）
// - props.part === "entry"：侧栏 30px 入口行（图标 + "swarm"；rail 只留图标），点击 mod.open swarm。
// - 默认：swarm 总览 overlay——筛选 chips（all / working / blocked / done / idle / error）、leader 六边形、
//   项目簇 worker 六边形（真实程序图标、Herdr 主题状态色、task 胶囊、项目名）、父子连线 + 派活时长、蜂窝网格。
// - 点击任意六边形：Herdr 原生 terminal.peek 弹窗（自带 peek 顶栏与 ↗ go to / ↗ keep）。
// - 数据：Herdr live terminals()/agents()/panes() + hc ls/get 每 1.2s 补齐状态/cwd/created_ms。

import { View, div, svg, image, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, terminals, agents, panes, focused, run, hc, window, checking, props, layout } from "herdr";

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
// Herdr 主题状态色：working / blocked / done / idle / unknown；error 在 Herdr 里按 blocked 处理（主题无 error 色）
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

let latticeCache = null;
function latticePath() {
  if (latticeCache) return latticeCache;
  try {
    const r = 25;
    const w = Math.sqrt(3) * r;
    const v = 1.5 * r;
    let b = PathBuilder.stroke(1);
    for (let row = -1; row < H / v + 2; row++) {
      for (let col = -1; col < W / w + 2; col++) {
        const cx = col * w + (row % 2 ? w / 2 : 0);
        const cy = row * v;
        b = b.add_polygon(hexPoints(cx, cy, r), true);
      }
    }
    latticeCache = b.build();
  } catch { latticeCache = null; }
  return latticeCache;
}

function programIcon(p, size) {
  if (!p || !p.icon) {
    return div().size(size).flex().items_center().justify_center()
      .child(div().text_size(Math.max(10, size - 10)).text_color("#98999b").child("◇"));
  }
  if (p.tint) {
    return div().size(size).flex().items_center().justify_center()
      .child(svg(p.icon).size(Math.max(12, size - 6)).text_color(p.color || "#eeeeef"));
  }
  return image(p.icon).w(size).h(size).flex_none();
}

export default class Swarm extends View {
  init(_props, cx) {
    this.isEntry = props()?.part === "entry";
    this.width = null;
    if (this.isEntry) return;
    this.filter = "all";
    this.fetching = false;
    this.hcMap = {};
    this.detailMap = {};
    if (!checking()) this.enrich(cx);
    // 实时刷新：1.2s 轮询 hc ls（状态/turn/cwd）+ 子 worker 状态变化时立即 hc get；
    // Herdr live 模型（terminals/agents/panes）变化也会触发重绘。
    cx.timer.every(1200, (cx) => {
      const w = window();
      if (w && w.visible === false) return;
      this.enrich(cx);
      cx.notify();
    });
  }

  enrich(cx) {
    if (checking() || this.isEntry || this.fetching) return;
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
      // 有 pane 的 agent 用 Herdr agents() 的规范化状态；无 pane 的子 worker 用 hc/terminal 原始状态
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

  // 点击六边形：不切走当前标签页，用 Herdr 原生 terminal.peek 在 swarm 之上叠加 peek 弹窗。
  // 之后若点 peek 顶栏的『↗ go to / ↗ keep』切到标签页，watchPeek 会关闭 swarm overlay。
  jump(n, cx) {
    // 先启动 watchPeek（记录打开前的焦点基线），再打开原生 peek
    try { this.watchPeek(n, cx); } catch {}
    run("terminal.peek", { terminal: n.address });
  }

  watchPeek(n, cx) {
    if (checking()) return;
    const base = focused();
    const baseRef = base ? { space: base.space, tab: base.tab, pane: base.pane, terminal: base.terminal } : null;
    const target = {
      address: n.address,
      pane: n.pane || null,
      at: Date.now(),
      base: baseRef,
    };
    this.peekTarget = target;
    // peek 弹窗的『↗ go to / ↗ keep』由 Herdr shipped peek mod 处理（pane.focus / terminal.keep 后关掉 peek），
    // Herdr 没有 overlay 状态事件/回调，所以这里用 focused() 轮询检测目标 pane 是否已成为焦点来关闭 swarm overlay
    // （closeOverlay 仍是原生 API）；若 peek 被普通关闭则停止监听、保留 swarm。
    cx.spawn(async (cx2) => {
      let sawOpen = false;
      while (this.peekTarget === target) {
        await cx2.sleep(140);
        if (this.peekTarget !== target) break;
        if (Date.now() - target.at > 30000) { this.peekTarget = null; break; }
        const f = focused();
        if (!f) continue;
        const ag = (agents() || []).find((x) => x.address === target.address) || null;
        const paneNow = (ag && ag.pane) || null;
        const paneMatches = Boolean(paneNow && f.pane === paneNow);
        const changedFromBase = !baseRef || f.pane !== baseRef.pane || f.space !== baseRef.space || f.tab !== baseRef.tab;
        // go to / keep 生效：目标终端的 pane 成为焦点 pane，且相对打开 peek 前发生了切换
        if (paneMatches && changedFromBase) {
          this.peekTarget = null;
          // 此刻 shipped peek 已自行 closeOverlay(peek) 并切到目标 pane，栈顶就是 swarm overlay → 原生 overlay.close 关掉它
          try { run("overlay.close"); } catch {}
          break;
        }
        // 普通关闭 peek（✕ / Esc）：焦点回到打开前 → 结束监听，不关 swarm
        const backToBase = baseRef && f.pane === baseRef.pane && f.space === baseRef.space && f.tab === baseRef.tab && (!target.address || f.terminal !== target.address);
        if (backToBase) {
          if (sawOpen) { this.peekTarget = null; break; }
        } else {
          sawOpen = true;
        }
      }
    });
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

  hexNode(n, isLeader, r, size, t) {
    const c0 = size / 2;
    const color = statusColor(t, n.status);
    const dim = !isLeader && !this.matches(n);
    const fill = hexFill(hexPoints(c0, c0, r));
    const ring = hexStroke(hexPoints(c0, c0, r), isLeader ? 2.4 : 2);
    const inner = hexStroke(hexPoints(c0, c0, r - 7), 1);
    const pulse = hexStroke(hexPoints(c0, c0, r + 6), 5);
    const halo = hexStroke(hexPoints(c0, c0, r + 11), 8);
    const working = n.status === "working";
    const blockedPulse = n.status === "blocked" || n.status === "error";
    const iconSize = isLeader ? 37 : 24;
    const badgeText = n.status === "blocked" ? "!" : n.status === "error" ? "×" : n.status === "done" ? "✓" : "";

    let el = div().id("swarm-hex-" + n.address).relative().w(size).h(size).flex().items_center().justify_center().cursor_pointer()
      .opacity(dim ? 0.13 : 1)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        this.jump(n, cx);
        cx.notify();
      });

    const fillBg = isLeader ? Background.linear_gradient(90, "#3b2b0f", "#1a160c") : Background.linear_gradient(90, t.raised || "#2c2e31", t.surface || "#17191d");
    el = el.child(globalThis.window.paint_path(fill, fillBg).absolute().left(0).top(0).w(size).h(size));
    el = el.child(globalThis.window.paint_path(inner, "#ffffff12").absolute().left(0).top(0).w(size).h(size));
    // working 呼吸：参考 Herdr working spinner 的 900ms 节奏；透明度 loop 必须放在外层 div 上
    // （paint_path 自身不驱动 opacity 动画），外晕(halo)+内圈(pulse)+主环(ring)三层同步呼吸。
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
    el = el.child(programIcon(n.program, iconSize));
    if (badgeText) {
      const bs = isLeader ? 18 : 15;
      el = el.child(div().absolute().right(isLeader ? 24 : 15).bottom(isLeader ? 27 : 17).w(bs).h(bs).rounded_full()
        .bg(t.background || "#17191d").border(1).border_color(color).flex().items_center().justify_center()
        .text_size(isLeader ? 11 : 9.5).font_weight(700).text_color(color).child(badgeText));
    } else if (n.status === "working") {
      const bs = isLeader ? 10 : 8;
      el = el.child(div().absolute().right(isLeader ? 27 : 19).bottom(isLeader ? 30 : 21).w(bs).h(bs).rounded_full().bg(color)
        .loop("opacity", { from: 0.45, to: 1, period: 900 }));
    }
    if (isLeader) {
      el = el.child(div().absolute().left(17).top(17).w(18).h(18).rounded_full().bg("#1b1508").border(1).border_color(t.working || "#e5c07b")
        .flex().items_center().justify_center().child(div().text_size(10).text_color(t.working || "#e5c07b").child("★")));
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
    const t = theme();
    const side = findNode(layout(), "sidebar");
    const px = this.width != null ? this.width : (side?.size?.px ?? 268);
    const rail = px < 140;
    const open = () => run("mod.open", { name: "swarm" });
    const measure = (size, cx) => { if (this.width !== size.width) { this.width = size.width; cx.notify(); } };

    // 与 Herdr 侧栏原生行同规格：
    // 普通行：容器 px(8) + 行 h(30).px(8).gap(9).rounded(7)；图标槽宽 15 居中；文字 <=13px、常规字重、t.muted；hover t.hover
    if (rail) {
      return h_flex().id("swarm-entry-root").size_full().pt(1).flex_none().justify_center().items_center().bg(t.chrome)
        .on_size_change(measure)
        .child(h_flex().id("swarm-entry-cell").w(32).h(26).flex_none().rounded(6).justify_center().items_center()
          .hover((s) => s.bg(t.hover)).cursor_pointer().tooltip("打开 swarm 总览")
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => { cx.stop_propagation(); open(); })
          .child(svg("mods/swarm/hex.svg").size(16).text_color(t.working || "#e5c07b")));
    }

    // 与 shipped sheet-side 的 Spaces 标题块同规格：上 1px margin（mt(1)）+ 30px 行高；
    // 行内 px(8) 与外层 px(8) 叠加等于原生列表的 16px 左缩进，gap(9)、图标槽 w(15)、13px 常规字重、t.muted。
    return v_flex().id("swarm-entry-root").size_full().pt(1).justify_center().px(8).bg(t.chrome)
      .on_size_change(measure)
      .child(h_flex().id("swarm-entry-row").size_full().h(30).px(8).gap(9).items_center().rounded(7)
        .hover((s) => s.bg(t.hover)).cursor_pointer().tooltip("打开 swarm 总览")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => { cx.stop_propagation(); open(); })
        .child(h_flex().w(15).flex_none().items_center().justify_center()
          .child(svg("mods/swarm/hex.svg").size(15).text_color(t.working || "#e5c07b")))
        .child(div().flex_none().text_size(13).text_color(t.muted).child("swarm")));
  }

  render(cx) {
    if (this.isEntry) return this.renderEntry(cx);
    const t = theme();
    const d = this.collect();
    const c = d.counts;
    const now = d.now;
    const gold = t.working || "#e5c07b";

    const chips = h_flex().flex_none().h(28).gap(6).items_center()
      .children(CHIPS.map((f) => this.chip(t, f, c[f.id] ?? 0, this.filter === f.id)));

    if (!d.nodes.length) {
      return v_flex().id("swarm-root").size_full().bg(t.background || "#17191d").p(12).gap(6)
        .child(chips)
        .child(div().id("swarm-empty").w(W).h(H).relative().flex().items_center().justify_center()
          .child(v_flex().items_center().gap(8)
            .child(div().text_size(46).text_color(gold).opacity(0.5).child("⬡"))
            .child(div().text_size(16).font_weight(600).text_color(t.foreground).child("swarm 暂时空着"))
            .child(div().text_size(12).text_color(t.muted).child("没有发现任何有状态的终端（working / blocked / done / idle / error）。"))));
    }

    const lay = this.layout(d);
    const byAddr = new Map(d.nodes.map((n) => [n.address, n]));
    let g = div().id("swarm-graph").relative().w(W).h(H).flex_none();

    const lp = latticePath();
    if (lp) g = g.child(globalThis.window.paint_path(lp, gold + "12").absolute().left(0).top(0).w(W).h(H));

    const workers = d.workers || [];
    let linkIndex = 0;
    const dotEls = [];
    const labelEls = [];
    for (const w of workers) {
      const pos = lay.pos.get(w.address);
      if (!pos) continue;
      const i = linkIndex++;
      const ax = CX, ay = CY, bx = pos.x, by = pos.y;
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const primary = Boolean(w.childOfLeader);
      const curv = (primary ? 32 : 26) * (i % 2 === 0 ? 1 : -1);
      const c1x = ax + dx * 0.28 + nx * curv, c1y = ay + dy * 0.28 + ny * curv;
      const c2x = ax + dx * 0.72 + nx * curv, c2y = ay + dy * 0.72 + ny * curv;
      const dim = !this.matches(w);
      try {
        if (primary) {
          const blocked = w.status === "blocked" || w.status === "error";
          const col = blocked ? (t.blocked || "#f0705f") : gold;
          const glow = PathBuilder.stroke(6).move_to(ax, ay).cubic_bezier_to(bx, by, c1x, c1y, c2x, c2y).build();
          const main = PathBuilder.stroke(2.2).move_to(ax, ay).cubic_bezier_to(bx, by, c1x, c1y, c2x, c2y).build();
          g = g.child(globalThis.window.paint_path(glow, col + "2e").absolute().left(0).top(0).w(W).h(H).opacity(dim ? 0.12 : 1));
          g = g.child(globalThis.window.paint_path(main, col).absolute().left(0).top(0).w(W).h(H).opacity(dim ? 0.12 : 0.92));
          for (const tt of [0.42, 0.78]) {
            const u = 1 - tt;
            const px = u * u * u * ax + 3 * u * u * tt * c1x + 3 * u * tt * tt * c2x + tt * tt * tt * bx;
            const py = u * u * u * ay + 3 * u * u * tt * c1y + 3 * u * tt * tt * c2y + tt * tt * tt * by;
            if (!dim) {
              dotEls.push(div().absolute().left(px - 2.5).top(py - 2.5).w(5).h(5).rounded_full().bg("#fff0c7")
                .loop("opacity", { from: 0.45, to: 1, period: 1700 }));
            }
          }
          const mx = (ax + 3 * c1x + 3 * c2x + bx) / 8;
          const my = (ay + 3 * c1y + 3 * c2y + by) / 8;
          const dur = w.createdMs ? fmtDur(now - w.createdMs) : "";
          const text = dur ? `派活 ${dur}` : "派活";
          if (!dim) {
            labelEls.push(h_flex().absolute().left(mx - 44).top(my - 23).w(88).justify_center()
              .child(div().h(15).px(4).rounded(4).bg((t.background || "#17191d") + "d9").flex().items_center()
                .child(div().text_size(10).text_color(gold).child(text))));
          }
        } else {
          const pathD = PathBuilder.stroke(1.3).move_to(ax, ay).cubic_bezier_to(bx, by, c1x, c1y, c2x, c2y).dash_array([3, 5]).build();
          g = g.child(globalThis.window.paint_path(pathD, gold + "55").absolute().left(0).top(0).w(W).h(H).opacity(dim ? 0.1 : 1));
        }
      } catch {}
    }
    for (const el of dotEls) g = g.child(el);
    for (const el of labelEls) g = g.child(el);

    const nodeSize = 2 * (WORKER_R + 9);
    const leaderSize = 2 * (LEADER_R + 12);
    if (d.leader) {
      g = g.child(this.hexNode(d.leader, true, LEADER_R, leaderSize, t).absolute().left(CX - leaderSize / 2).top(CY - leaderSize / 2));
      const lt = "LEADER · " + (d.leader.name || d.leader.address);
      const lw = Math.max(84, [...lt].reduce((s, ch) => s + (ch.charCodeAt(0) > 255 ? 7.4 : 6.1), 0) + 20);
      g = g.child(h_flex().absolute().left(CX - lw / 2).top(CY + LEADER_R + 7).w(lw).h(20).rounded(10)
        .bg(gold + "24").border(1).border_color(gold + "8c").items_center().justify_center()
        .child(div().text_size(10.5).font_weight(700).text_color(gold).child(lt)));
    }
    for (const w of workers) {
      const pos = lay.pos.get(w.address);
      if (!pos) continue;
      g = g.child(this.hexNode(w, false, WORKER_R, nodeSize, t).absolute().left(pos.x - nodeSize / 2).top(pos.y - nodeSize / 2));
    }

    for (const w of workers) {
      const pos = lay.pos.get(w.address);
      if (!pos) continue;
      const dim = !this.matches(w);
      const pillColor = statusColor(t, w.status);
      const text = shortTask(w.task, 12);
      const tw = Math.min(122, Math.max(34, [...text].reduce((s, ch) => s + (ch.charCodeAt(0) > 255 ? 10.5 : 6.0), 0) + 16));
      const py = pos.y + WORKER_R + 6;
      g = g.child(h_flex().absolute().left(pos.x - tw / 2).top(py).w(tw).h(18).rounded(9)
        .bg((t.background || "#17191d") + "d9").border(1).border_color(pillColor + "73").items_center().justify_center().opacity(dim ? 0.13 : 1)
        .child(div().max_w(tw - 8).truncate().text_size(10.5).text_color(pillColor).child(text)));
    }
    for (const cl of lay.clusters) {
      const dim = !cl.members.some((m) => { const n = byAddr.get(m.address); return n && this.matches(n); });
      g = g.child(h_flex().absolute().left(cl.ax - 60).top(cl.bottom + 26).w(120).justify_center().opacity(dim ? 0.35 : 1)
        .child(div().max_w(120).truncate().text_size(11.5).font_weight(600).text_color(t.foreground || "#eeeeef").child(cl.name)));
    }

    return v_flex().id("swarm-root").size_full().bg(t.background || "#17191d").p(12).gap(6)
      .child(chips)
      .child(g);
  }
}
