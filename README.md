# Hor

Adaptive Behavioral Browser Sentinel & Tactical HUD - a lightweight local overlay that watches what sites do to your browser and flags anomalies.

## Why Hōr

Every day, thousands of services pass through your browser. Cookies, fingerprinting, environment probes, background requests - most of it is routine, disclosed, and harmless.

But some sites cross the line: they probe your hardware, read what they should not, or quietly change their behavior once they think no one is watching.

Hōr is not an antivirus. It is not a firewall. It does not block anything on its own.

Hōr is a real-time behavioral visualizer. It shows you, in plain sight, what a given site is actually doing with your device - and raises a flag when that behavior drifts from the norm.

If you believe you have the right to know what algorithms do with your machine, Hōr is built for you.

## What Hōr is not

- Not a security product and not a substitute for antivirus, EDR, or a privacy browser.
- Not a blocker: it observes and reports. Blocking is a decision you make, not one it makes for you.
- Not a cloud service: all analysis runs locally on your machine.

## What it does
- Tracks environment probes (WebRTC, WebGL, media devices, canvas fingerprint), local data access (cookies, localStorage, sessionStorage, clipboard), and network/internal load (fetch, XHR, WebSocket, workers).
- Local SQLite (WAL) stores per-site behavioral vectors; a streaming analyzer computes z-score anomalies and concept drift.
- Frameless 2x2 HUD overlay (PyQt6): SCAN / STORAGE / NET / PATTERN spheres + status bar with ALLOW/LEARN and BLOCK API feedback.

## Requirements
- Windows 10/11
- Python 3.11+ (from python.org, with Add to PATH)
- Google Chrome or Chromium-based browser

## Install (Windows)
1. Clone: `git clone https://github.com/dwfirst/H-r` then `cd H-r`
2. Double-click `install.bat` (creates .venv, installs dependencies).
3. Double-click `run.bat` (starts HUD + local WS on 127.0.0.1:8765).

## Chrome extension
1. Open `chrome://extensions`
2. Enable Developer mode (top-right)
3. Load unpacked -> select the `extension/` folder
4. Open any site; HUD switches from simulator to live events

## Manual install (any OS)
```
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe main.py
```

## HUD controls
- Drag: top bar
- Hide: Esc / double-click / X / tray icon
- Quit: Ctrl+Q or tray menu

## Data & privacy
HÅr runs fully locally. No data is sent to remote servers.
- Collected: visited domain, event type (cookie read/write, fetch, storage, probe), behavioral vector. Stored only in `hor.db` (SQLite WAL) on your machine.
- Clipboard content, cookie values, storage values, network payloads are NOT read - only the fact of access is recorded.
- ALLOW/LEARN and BLOCK API feedback stored locally to improve detection.

## Layout
- core/ - local WebSocket server (127.0.0.1:8765)
- brain/ - SQLite memory + streaming analyzer
- hud/ - frameless 2x2 overlay widget
- extension/ - Chrome MV3: inject.js -> content.js -> background.js -> WS
- main.py - qasync bootstrap

## License
CC BY-NC 4.0
