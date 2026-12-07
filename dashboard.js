const $ = id => document.getElementById(id);
const pct = n => `${Math.round(n)}%`;

function fmtReset(iso) {
  if (!iso) return "—";
  const d = new Date(iso), ms = d - Date.now();
  const h = Math.floor(ms / 3600e3), m = Math.floor((ms % 3600e3) / 60e3);
  const rel = h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${m}m`;
  return `${d.toLocaleString("en-NZ", { weekday: "short", hour: "numeric", minute: "2-digit" })} (in ${rel})`;
}

function graphics(data) {
  const { wk, ses } = pick(data);
  const c = document.createElement("canvas"); c.width = c.height = 64;
  drawRings(c.getContext("2d"), 64, wk, ses);
  $("fav").href = c.toDataURL();
  drawRings($("big").getContext("2d"), 180, wk, ses);
  document.title = summary(data);
}

function render(data) {
  $("meta").textContent = `Updated ${new Date(data.fetched).toLocaleTimeString("en-NZ")}`;
  $("out").innerHTML = data.windows.map(w => {
    const hasTime = w.timeLeftPct != null;
    const diff = hasTime ? w.leftPct - w.timeLeftPct : null;
    const pace = !hasTime ? `<div class="pace">No active window. Full allowance available.</div>`
      : `<div class="pace ${diff >= 0 ? "ok" : "bad"}">${diff >= 0 ? "Under pace" : "Over pace"} by ${Math.abs(Math.round(diff))} pts</div>`;
    return `<div class="card"><h2>${w.label}</h2>
      <div class="row"><span>Usage left</span><div class="bar"><div style="width:${w.leftPct}%;background:var(--usage)"></div></div><span class="num">${pct(w.leftPct)}</span></div>
      <div class="row"><span>Time left</span><div class="bar"><div style="width:${hasTime ? w.timeLeftPct : 100}%;background:var(--time)"></div></div><span class="num">${hasTime ? pct(w.timeLeftPct) : "—"}</span></div>
      ${pace}<div class="meta" style="margin:6px 0 0">Resets ${fmtReset(w.resets)}</div></div>`;
  }).join("") || `<p>No usage windows returned.</p>`;

  graphics(data);
}

async function load() {
  $("meta").textContent = "Loading…";
  try { render(await getUsage()); }
  catch (e) { $("meta").textContent = ""; $("out").innerHTML = `<p class="err">${e.message}</p>`; }
  chrome.runtime.sendMessage("refresh"); // keep toolbar badge in sync
}

$("btn").onclick = load;
load();
setInterval(load, 60_000);
