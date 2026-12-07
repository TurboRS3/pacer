# Pacer

A Chrome extension that shows how much of your Claude plan usage is left against how much time is left in each limit window: the **weekly** limit and the **5-hour session**.

![Ring preview](preview.png)

## How to read the rings
- **Outer ring:** weekly limit. **Inner ring:** 5-hour session.
- **Coloured arc:** usage left. Green = under pace, red = over pace.
- **Yellow tick:** time left in that window. If the arc ends past the tick, you're fine.

The rings appear on the toolbar icon and the pinned tab's icon. Hover for the numbers. Click the toolbar icon to open the dashboard.

## Install
> ⚠️ **Only install from this repo: https://github.com/TurboRS3/pacer.** This extension can read your claude.ai login cookies, so a modified copy from anywhere else could steal your session. If someone sends you a zip, download a fresh copy from here instead.

1. Download this repo (Code → Download ZIP) and unzip it.
2. Go to `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.
4. Pin the extension and click it.

You must be logged in to claude.ai in the same Chrome profile.

## Privacy
It runs only in your browser and talks only to `https://claude.ai`, using your own login. Nothing is sent anywhere else, and the repo contains no account data. It reads an unofficial claude.ai endpoint (the one behind Settings → Usage), so it may break if Anthropic changes it.
