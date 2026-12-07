// Shared: fetch Claude plan usage using your logged-in claude.ai session.
const WINDOWS = {
  five_hour:        { label: "Current session (5 h)", hours: 5 },
  seven_day:        { label: "Weekly – all models",   hours: 168 },
  seven_day_opus:   { label: "Weekly – Opus",         hours: 168 },
  seven_day_sonnet: { label: "Weekly – Sonnet",       hours: 168 },
};

async function getOrgId() {
  try {
    const c = await chrome.cookies.get({ url: "https://claude.ai", name: "lastActiveOrg" });
    if (c && c.value) return c.value;
  } catch (e) {}
  const r = await fetch("https://claude.ai/api/organizations", { credentials: "include" });
  if (!r.ok) throw new Error(`claude.ai returned ${r.status}. Log in to claude.ai in this browser.`);
  const orgs = await r.json();
  const o = orgs.find(o => (o.capabilities || []).includes("chat")) || orgs[0];
  if (!o) throw new Error("No Claude organisation found.");
  return o.uuid;
}

async function getUsage() {
  const org = await getOrgId();
  const r = await fetch(`https://claude.ai/api/organizations/${org}/usage`, { credentials: "include" });
  if (!r.ok) throw new Error(`Usage request failed (${r.status}). Log in to claude.ai in this browser.`);
  const j = await r.json();
  const out = [];
  for (const [key, v] of Object.entries(j)) {
    if (!v || typeof v.utilization !== "number") continue;
    const def = WINDOWS[key] || (key.startsWith("seven_day") ? { label: key, hours: 168 }
              : key.startsWith("five_hour") ? { label: key, hours: 5 } : null);
    if (!def) continue;
    const used = Math.max(0, Math.min(100, v.utilization));
    const resets = v.resets_at ? new Date(v.resets_at) : null;
    let timeLeft = null;
    if (resets) {
      const ms = resets - Date.now();
      timeLeft = Math.max(0, Math.min(100, (ms / (def.hours * 3600e3)) * 100));
    }
    out.push({ key, label: def.label, usedPct: used, leftPct: 100 - used,
               timeLeftPct: timeLeft, resets: resets ? resets.toISOString() : null });
  }
  // Always show the 5-hour session, even when no session is active yet.
  if (!out.some(w => w.key === "five_hour"))
    out.push({ key: "five_hour", label: WINDOWS.five_hour.label, usedPct: 0, leftPct: 100, timeLeftPct: null, resets: null });
  const order = k => (k === "seven_day" ? 0 : k === "five_hour" ? 1 : 2);
  out.sort((a, b) => order(a.key) - order(b.key));
  return { fetched: new Date().toISOString(), windows: out };
}

// Two concentric rings: outer = weekly, inner = 5-hour session.
// Arc = usage left (green under pace, red over pace); yellow tick = time left.
function drawRings(g, s, wk, ses) {
  g.clearRect(0, 0, s, s);
  const c = s / 2, lw = s * 0.17, TAU = Math.PI * 2, st = -Math.PI / 2;
  const ring = (r, w) => {
    g.lineWidth = lw; g.lineCap = "butt";
    g.strokeStyle = "rgba(128,128,128,.35)";
    g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke();
    if (!w) return;
    const ok = w.timeLeftPct == null || w.leftPct >= w.timeLeftPct;
    g.strokeStyle = ok ? "#2e9d3a" : "#d32f2f";
    g.beginPath(); g.arc(c, c, r, st, st + TAU * w.leftPct / 100); g.stroke();
    if (w.timeLeftPct != null) {
      const a = st + TAU * w.timeLeftPct / 100;
      g.strokeStyle = "#ffcc00"; g.lineWidth = Math.max(1.5, s * 0.06);
      g.beginPath();
      g.moveTo(c + Math.cos(a) * (r - lw / 2), c + Math.sin(a) * (r - lw / 2));
      g.lineTo(c + Math.cos(a) * (r + lw / 2), c + Math.sin(a) * (r + lw / 2));
      g.stroke();
    }
  };
  const rOut = s / 2 - lw / 2;
  ring(rOut, wk);
  ring(rOut - lw - s * 0.05, ses);
}

function pick(data) {
  return { wk: data.windows.find(x => x.key === "seven_day"), ses: data.windows.find(x => x.key === "five_hour") };
}
function summary(data) {
  const { wk, ses } = pick(data), f = n => (n == null ? "—" : Math.round(n) + "%");
  return `W ${wk ? f(wk.leftPct) : "—"}/${wk ? f(wk.timeLeftPct) : "—"} · 5h ${ses ? f(ses.leftPct) : "—"}/${ses ? f(ses.timeLeftPct) : "—"}`;
}
