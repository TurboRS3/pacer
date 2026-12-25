# Pacer

Shows how much of your Claude plan usage is left against how much time is left, for the **weekly** limit and the **5-hour session**.

![Pacer's rings and panel, with sample figures](preview-script.png)

## How to read the rings
- **Outer ring:** weekly limit. **Inner ring:** 5-hour session.
- **Coloured arc:** usage left. Green = under pace, red = over pace.
- **Yellow mark:** time left in that window. If the arc ends past the mark, you're fine.

> ⚠️ **Only install from this repo: https://github.com/TurboRS3/pacer.** Pacer runs while you're signed in to claude.ai, so a modified copy from anywhere else could steal your session or read your chats. If someone sends you a file, get a fresh copy from here instead.

## Install the script (recommended)
The rings sit in a corner of claude.ai.

1. Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome.
2. Right-click its icon, choose **Manage Extension** and switch on **Allow User Scripts**.
3. Open **[pacer.user.js](https://raw.githubusercontent.com/TurboRS3/pacer/main/pacer.user.js)** and click **Install**.
4. Open or reload claude.ai. The rings appear at the bottom right.

Hover over the rings for the numbers, click to keep the panel open, or drag to move them. Tampermonkey checks this repo for newer versions.

## Or install the Chrome extension
The rings sit on the toolbar and on a pinned tab's icon.

1. Download this repo (Code → Download ZIP) and unzip it somewhere permanent. Chrome drops the extension if the folder is moved or deleted.
2. Go to `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the folder that contains `manifest.json`.
4. Pin the extension and click it.

You must be signed in to claude.ai in the same Chrome profile.

## Privacy
Both versions run only in your browser and talk only to `https://claude.ai`, using your own login. Nothing is sent anywhere else, and this repo contains no account data. The script doesn't read your login cookie. The extension has permission to read claude.ai cookies, which it uses only to see which account is selected.

Both read an unofficial claude.ai endpoint (the one behind Settings → Usage), so they may break if Anthropic changes it.
