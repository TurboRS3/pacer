// ==UserScript==
// @name         Pacer
// @namespace    pacer-claude-usage
// @version      1.2
// @description  Claude usage left against time left, for the weekly limit and the 5-hour session, shown on claude.ai.
// @homepageURL  https://github.com/TurboRS3/pacer
// @updateURL    https://raw.githubusercontent.com/TurboRS3/pacer/main/pacer.user.js
// @downloadURL  https://raw.githubusercontent.com/TurboRS3/pacer/main/pacer.user.js
// @match        https://claude.ai/*
// @exclude      https://claude.ai/api/*
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==

/*
 * Reads the same figures as Settings > Usage, using the login already in this browser.
 * It talks only to claude.ai, never touches your login cookie and sends nothing anywhere else.
 * claude.ai does not officially support this data feed, so a change there can break Pacer.
 */
(() => {
  "use strict";

  const HOST_ID = "pacer-widget";
  if (document.getElementById(HOST_ID)) return;

  const REFRESH_MS = 60_000;          // only while the tab is visible
  const MAX_BACKOFF_MS = 15 * 60_000; // longest wait after repeated failures
  const HOUR_MS = 3_600_000;
  const SIZE = 52;                    // ring button, px
  const EDGE = 8;                     // smallest gap to the window edge, px
  const POSITION_KEY = "pacer.position";

  const WINDOWS = {
    seven_day: { label: "Weekly limit", hours: 168 },
    five_hour: { label: "5-hour session", hours: 5 },
    seven_day_opus: { label: "Weekly, Opus", hours: 168 },
    seven_day_sonnet: { label: "Weekly, Sonnet", hours: 168 },
  };
  const ORDER = Object.keys(WINDOWS);
  const COLOUR = { ok: "#3fb950", bad: "#e5484d", time: "#ffcc00", track: "#55544f", back: "#262624" };

  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  // ---------- Data ----------

  class UsageError extends Error {}

  async function getJSON(path) {
    const r = await fetch(path, { credentials: "same-origin" });
    if (r.status === 401 || r.status === 403) throw new UsageError("Can't read usage. Check you're signed in to claude.ai.");
    if (r.status === 429) throw new UsageError("claude.ai is limiting requests. Trying again shortly.");
    if (!r.ok) throw new UsageError(`claude.ai returned error ${r.status}. Trying again shortly.`);
    return r.json();
  }

  async function findOrg() {
    const orgs = (await getJSON("/api/organizations")).filter(o => o.capabilities?.includes("chat"));
    // Only matters with more than one account: use the one currently selected.
    const active = document.cookie.match(/(?:^|;\s*)lastActiveOrg=([^;]+)/)?.[1];
    const org = orgs.find(o => o.uuid === active) || orgs[0];
    if (!org) throw new UsageError("No Claude plan found on this account.");
    return org.uuid;
  }

  function toWindow(key, used, resetsAt) {
    const known = WINDOWS[key] || { label: `Weekly, ${key.slice("seven_day_".length).replaceAll("_", " ")}`, hours: 168 };
    return {
      key,
      label: known.label,
      lengthMs: known.hours * HOUR_MS,
      left: Math.round(clamp(100 - used, 0, 100)),
      resets: resetsAt ? Date.parse(resetsAt) : null,
    };
  }

  function readUsage(json) {
    const found = new Map();
    for (const [key, v] of Object.entries(json)) {
      if ((key in WINDOWS || key.startsWith("seven_day_")) && typeof v?.utilization === "number") {
        found.set(key, toWindow(key, v.utilization, v.resets_at));
      }
    }
    // claude.ai also sends the limits as a list. Used only if the named fields go away.
    for (const l of Array.isArray(json.limits) ? json.limits : []) {
      const key = { weekly_all: "seven_day", session: "five_hour" }[l.kind];
      if (key && !found.has(key) && typeof l.percent === "number") found.set(key, toWindow(key, l.percent, l.resets_at));
    }
    if (!found.size) throw new UsageError("claude.ai has changed its usage data, so Pacer needs an update.");
    if (!found.has("five_hour")) found.set("five_hour", toWindow("five_hour", 0, null));
    const rank = k => (ORDER.includes(k) ? ORDER.indexOf(k) : ORDER.length);
    return [...found.values()].sort((a, b) => rank(a.key) - rank(b.key));
  }

  // Percent of the window still to run, or null when no window is running.
  const timeLeft = w => (w.resets == null ? null : Math.round(clamp((w.resets - Date.now()) / w.lengthMs * 100, 0, 100)));
  const onTrack = w => timeLeft(w) == null || w.left >= timeLeft(w);

  let data = null, error = null, orgId = null;
  let loading = false, fails = 0, lastTry = 0, nextTry = 0;

  async function load() {
    if (loading) return;
    loading = true;
    lastTry = Date.now();
    try {
      orgId ||= await findOrg();
      data = { windows: readUsage(await getJSON(`/api/organizations/${orgId}/usage`)), at: Date.now() };
      error = null;
      fails = 0;
    } catch (e) {
      error = e instanceof UsageError ? e.message : "Can't reach claude.ai. Trying again shortly.";
      orgId = null;
      fails++;
    } finally {
      loading = false;
      nextTry = Date.now() + Math.min(REFRESH_MS * 2 ** fails, MAX_BACKOFF_MS);
      render();
    }
  }

  // ---------- Drawing ----------

  function el(tag, props = {}, ...kids) {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  }

  function svgEl(tag, attrs, ...kids) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  }

  // Outer ring = week, inner ring = 5-hour session. Arc = usage left, yellow mark = time left.
  function rings(week, session) {
    const width = 17;
    const ring = (r, w) => {
      const base = { cx: 50, cy: 50, r, fill: "none", "stroke-width": width };
      const parts = [svgEl("circle", { ...base, stroke: COLOUR.track })];
      if (!w) return parts;
      parts.push(svgEl("circle", {
        ...base, stroke: onTrack(w) ? COLOUR.ok : COLOUR.bad,
        pathLength: 100, "stroke-dasharray": `${w.left} 100`, transform: "rotate(-90 50 50)",
      }));
      const t = timeLeft(w);
      if (t != null) {
        const a = (t / 100) * Math.PI * 2 - Math.PI / 2;
        const at = d => [50 + Math.cos(a) * d, 50 + Math.sin(a) * d];
        const [x1, y1] = at(r - width / 2), [x2, y2] = at(r + width / 2);
        parts.push(svgEl("line", { x1, y1, x2, y2, stroke: COLOUR.back, "stroke-width": 11 }));
        parts.push(svgEl("line", { x1, y1, x2, y2, stroke: COLOUR.time, "stroke-width": 6 }));
      }
      return parts;
    };
    return svgEl("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, ...ring(41.5, week), ...ring(19.5, session));
  }

  const clock = (ms, opts) => new Date(ms).toLocaleString("en-NZ", { hour: "numeric", minute: "2-digit", ...opts });

  function until(ms) {
    const min = Math.max(0, Math.round(ms / 60_000));
    const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
    return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
  }

  function card(w) {
    const t = timeLeft(w), ok = onTrack(w);
    const gap = t == null ? 0 : Math.abs(w.left - t);
    const verdict = t == null ? "Not started" : gap === 0 ? "On pace" : `${ok ? "Under" : "Over"} pace by ${gap} pts`;

    const fill = el("div", { className: "fill" });
    fill.style.width = `${w.left}%`;
    fill.style.background = ok ? COLOUR.ok : COLOUR.bad;
    const bar = el("div", { className: "bar" }, fill);
    if (t != null) {
      const mark = el("div", { className: "mark" });
      mark.style.left = `${t}%`;
      bar.append(mark);
    }

    return el("section", {},
      el("div", { className: "row" },
        el("strong", { textContent: w.label }),
        el("span", { className: ok ? "ok" : "bad", textContent: verdict })),
      bar,
      el("div", { className: "row" },
        el("span", { textContent: `${w.left}% usage left` }),
        el("span", { textContent: t == null ? "" : `${t}% time left` })),
      el("div", {
        className: "dim",
        textContent: w.resets == null ? "Starts with your next message."
          : `Resets ${clock(w.resets, { weekday: "short" })}, in ${until(w.resets - Date.now())}`,
      }));
  }

  const CSS = `
    :host { all: initial; position: fixed; z-index: 2147483000; width: ${SIZE}px; height: ${SIZE}px; }
    * { box-sizing: border-box; }
    button { all: unset; box-sizing: border-box; display: block; width: 100%; height: 100%; padding: 4px;
      border-radius: 50%; background: ${COLOUR.back}; border: 1px solid #ffffff2e; box-shadow: 0 2px 10px #0006;
      cursor: pointer; touch-action: none; user-select: none; }
    button:focus-visible { outline: 2px solid #ffffffd0; outline-offset: 2px; }
    svg { display: block; width: 100%; height: 100%; pointer-events: none; }
    .stale svg { opacity: .35; }
    .pop { position: absolute; padding: 8px 0; }
    .pop[hidden] { display: none; }
    :host([data-v="up"]) .pop { bottom: 100%; }
    :host([data-v="down"]) .pop { top: 100%; }
    :host([data-h="right"]) .pop { right: 0; }
    :host([data-h="left"]) .pop { left: 0; }
    .panel { width: 290px; padding: 14px 16px; border-radius: 12px; background: ${COLOUR.back}; color: #faf9f5;
      border: 1px solid #ffffff2e; box-shadow: 0 6px 24px #0008; font: 13px/1.5 system-ui, "Segoe UI", sans-serif;
      font-variant-numeric: tabular-nums; }
    section { padding-bottom: 14px; }
    .row { display: flex; justify-content: space-between; gap: 12px; }
    strong { font-weight: 600; }
    .bar { position: relative; height: 10px; margin: 6px 0 5px; border-radius: 5px; background: ${COLOUR.track}; }
    .fill { height: 100%; border-radius: 5px; }
    .mark { position: absolute; top: -3px; bottom: -3px; width: 4px; margin-left: -2px; border-radius: 2px;
      background: ${COLOUR.time}; box-shadow: 0 0 0 1.5px ${COLOUR.back}; }
    .ok { color: #7ee08a; } .bad { color: #ff9a94; } .dim { color: #b8b5a9; }
    .foot { padding-top: 10px; border-top: 1px solid #ffffff24; font-size: 12px; }
    .error { padding-bottom: 12px; color: #ff9a94; }
    @media print { :host { display: none; } }
  `;

  const host = el("div", { id: HOST_ID });
  const root = host.attachShadow({ mode: "open" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);
  root.adoptedStyleSheets = [sheet];

  const button = el("button", { type: "button" });
  const panel = el("div", { className: "panel" });
  const pop = el("div", { className: "pop", hidden: true }, panel);
  root.append(button, pop);

  function render() {
    const get = key => data?.windows.find(w => w.key === key);
    const week = get("seven_day"), session = get("five_hour");
    button.replaceChildren(rings(week, session));
    button.classList.toggle("stale", !data || !!error);

    const say = w => {
      const t = timeLeft(w);
      return `${w.label}: ${w.left}% usage left${t == null ? "" : `, ${t}% time left`}`;
    };
    button.setAttribute("aria-label", `Pacer. ${data ? data.windows.map(say).join(". ") : error || "Loading"}`);

    panel.replaceChildren(
      ...(error ? [el("div", { className: "error", textContent: error })] : []),
      ...(data ? data.windows.map(card) : error ? [] : [el("div", { className: "error dim", textContent: "Loading usage…" })]),
      el("div", { className: "foot dim" },
        el("div", { textContent: "Outer ring: week. Inner ring: 5-hour session." }),
        el("div", { textContent: "Yellow mark: time left. Drag to move." }),
        ...(data ? [el("div", { textContent: `Updated ${clock(data.at)}` })] : [])));
  }

  // ---------- Position, dragging and opening ----------

  let pos = { right: 16, bottom: 16 };
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY));
    if (Number.isFinite(saved?.right) && Number.isFinite(saved?.bottom)) pos = saved;
  } catch { /* storage unavailable: use the default corner */ }

  // Keeps the rings on screen however small the window gets.
  function place() {
    const right = clamp(pos.right, EDGE, Math.max(EDGE, innerWidth - SIZE - EDGE));
    const bottom = clamp(pos.bottom, EDGE, Math.max(EDGE, innerHeight - SIZE - EDGE));
    host.style.right = `${right}px`;
    host.style.bottom = `${bottom}px`;
    host.dataset.v = bottom + SIZE / 2 > innerHeight / 2 ? "down" : "up";
    host.dataset.h = right + SIZE / 2 > innerWidth / 2 ? "left" : "right";
    return { right, bottom };
  }

  let pinned = false, hovered = false, drag = null, justDragged = false;

  function syncPanel() {
    const open = (pinned || hovered) && !drag?.moved;
    if (open && pop.hidden) {
      render();
      if (!fails && Date.now() - lastTry > 15_000) load();
    }
    pop.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  }

  host.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") { hovered = true; syncPanel(); } });
  host.addEventListener("pointerleave", () => { hovered = false; syncPanel(); });

  button.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    justDragged = false;
    drag = { x: e.clientX, y: e.clientY, from: place(), moved: false };
    button.setPointerCapture(e.pointerId);
  });
  button.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    pos = { right: drag.from.right - dx, bottom: drag.from.bottom - dy };
    place();
    syncPanel();
  });
  const endDrag = () => {
    if (drag?.moved) {
      justDragged = true;
      pos = place();
      try { localStorage.setItem(POSITION_KEY, JSON.stringify(pos)); } catch { /* not remembered */ }
    }
    drag = null;
    syncPanel();
  };
  button.addEventListener("pointerup", endDrag);
  button.addEventListener("pointercancel", endDrag);
  button.addEventListener("click", () => {
    if (justDragged) { justDragged = false; return; }
    pinned = !pinned;
    if (!pinned) hovered = false;
    syncPanel();
  });
  button.addEventListener("keydown", e => { if (e.key === "Escape") { pinned = hovered = false; syncPanel(); } });

  // ---------- Run ----------

  function tick() {
    if (!host.isConnected) document.documentElement.append(host); // claude.ai redraws can remove it
    if (document.hidden) return;
    if (Date.now() >= nextTry) load(); else render();
  }

  addEventListener("resize", place);
  document.addEventListener("visibilitychange", tick);
  place();
  render();
  tick();
  setInterval(tick, 15_000);
})();
