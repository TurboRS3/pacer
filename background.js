importScripts("usage.js");

async function refresh() {
  try {
    const data = await getUsage();
    await chrome.storage.local.set({ data, error: null });
    const { wk, ses } = pick(data), imageData = {};
    for (const n of [16, 32]) {
      const cv = new OffscreenCanvas(n, n), g = cv.getContext("2d");
      drawRings(g, n, wk, ses); imageData[n] = g.getImageData(0, 0, n, n);
    }
    chrome.action.setIcon({ imageData });
    chrome.action.setBadgeText({ text: "" });
    chrome.action.setTitle({ title: `Usage left / time left
${summary(data)}` });
  } catch (e) {
    await chrome.storage.local.set({ error: String(e.message || e) });
    chrome.action.setBadgeText({ text: "!" });
    chrome.action.setBadgeBackgroundColor({ color: "#777" });
  }
}

chrome.runtime.onInstalled.addListener(() => { chrome.alarms.create("refresh", { periodInMinutes: 5 }); refresh(); });
chrome.runtime.onStartup.addListener(refresh);
chrome.alarms.onAlarm.addListener(a => a.name === "refresh" && refresh());
chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m === "refresh") refresh().then(() => reply(true)); return true; });

// Toolbar click: open or focus the dashboard tab.
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL("dashboard.html");
  const [tab] = await chrome.tabs.query({ url });
  if (tab) { chrome.tabs.update(tab.id, { active: true }); chrome.windows.update(tab.windowId, { focused: true }); }
  else chrome.tabs.create({ url, pinned: true });
});
