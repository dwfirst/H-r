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

Hor runs entirely on your machine. No data is sent to any server.
Full details: [PRIVACY.md](PRIVACY.md).

## Controls

Top bar buttons:
- ALLOW / LEARN - marks the current site as trusted; its detection threshold becomes more tolerant over time.
- BLOCK API - marks the current site as suspicious; its detection threshold becomes stricter.
- `-` - hide the HUD to the system tray.
- `x` - hide the HUD (same as double-click or Esc).

Window:
- Drag: hold the top bar.
- Hide: Esc, double-click, `-`, `x`, or the tray icon.
- Show / hide from anywhere: Ctrl+Shift+H (global hotkey).
- Quit: Ctrl+Q or tray menu -> Quit.

## One instance only

Hor binds a local port (127.0.0.1:8765). Do not start `run.bat` twice - the second instance will fail with "address already in use". If that happens, close the running Hor (tray -> Quit, or Ctrl+Q), then start again.

## Troubleshooting

If something does not work, a log file `hor.log` is written next to `main.py`. It is plain text and can be pasted into any chat or AI assistant for analysis.

- HUD does not appear: check `hor.log` for errors; make sure no other instance of Hor is running (port 8765 must be free).
- Extension does not connect: open `chrome://extensions`, click Service worker, check the console; make sure Hor is running.
- Reset stored data: close Hor, delete `hor.db` (and `hor.db-wal`, `hor.db-shm` if present), start Hor again.

## Layout
- core/ - local WebSocket server (127.0.0.1:8765)
- brain/ - SQLite memory + streaming analyzer
- hud/ - frameless 2x2 overlay widget
- extension/ - Chrome MV3: inject.js -> content.js -> background.js -> WS
- main.py - qasync bootstrap

## Support

Hor is built and maintained independently. If it turned out useful to you and you would like to say thanks, you can send a small tip. No obligation, no subscription, no strings attached.

- BTC (Bitcoin mainnet only): `bc1qqy8h89ptfxsvnaxtzgjlj0rhdq8x4rph20m9he`
- ETH (Ethereum mainnet only): `0x8cBbafc63B9462164229174467aC7735eA5FE870`

Sending on any other network may result in permanent loss. Please double-check the network before sending.

## License
CC BY-NC 4.0
