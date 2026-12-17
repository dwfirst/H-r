# Hōr

[![Download Latest](https://img.shields.io/github/v/release/dwfirst/=for-the-badge&label=Download%20Latest&color=brightgreen)](https://github.com/dwfirst/H-r/releases/latest) [![Downloads](https://img.shields.io/github/downloads/dwfirst/H-r/total?style=for-the-badge&color=blue)](https://github.com/dwfirst/H-r/releases/latest)

A lightweight, Windows Game Bar-style browser overlay that tracks how aggressively websites probe your environment and local data—so you can spot data-hungry services over time and switch to cleaner alternatives.

## The Idea

Most websites quietly touch your cookies, local storage, clipboard, WebGL/canvas fingerprints, and background endpoints every time you open them. Individually these calls look harmless, so you never notice which everyday service is actually the most intrusive.

Hōr acts as a quiet personal ledger and visual HUD:
- **See the noise in real time:** Watch four tactile spheres react whenever a tab probes your hardware, reads local storage/cookies, or fires background network requests.
- **Accumulate per-site baselines:** Over repeated visits, Hōr tracks each domain's habits locally in IndexedDB and raises red flags when a service behaves abnormally aggressively or drifts from its baseline.
- **Make your own call:** Hōr doesn't block scripts or break sites—it gives you a clear signal that a service is too invasive and it might be time to replace it with a better alternative.

## Install

1. Open `chrome://extensions` in Chrome, Brave, or Edge.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this repository's root folder.

## Open and use the HUD

Open the Side Panel with **Ctrl+Shift+H** or the Hōr toolbar icon. Monitoring is off by default. Choose **START MONITORING** in the panel to observe the active tab; the indicator shows when monitoring is on. Monitoring remains active for that tab across page reloads until you stop it or close the tab.

The four spheres visualize:

- **SCAN / PROBE** — canvas, WebGL, media-device, and WebRTC API use.
- **COOKIE / STORAGE** — cookie, local/session storage, and clipboard API operations. Hōr records operation names only, never cookie data, clipboard contents, or storage keys and values.
- **NET / TRAFFIC** — fetch, XHR, WebSocket, and Worker requests, summarized to host and port.
- **PATTERN / AI** — local EWMA baseline drift and short-window signal correlations.

**ALLOW / LEARN** makes the site's alert sensitivity more tolerant. **BLOCK API** makes it stricter; it records feedback and does not block or modify page APIs. **RESET DB** deletes locally stored profiles and recent events.

The in-page observer is injected only after you explicitly start monitoring for a tab. Its hooks are not hidden or disguised. Browser-internal pages and other restricted URLs cannot be monitored.

## Development

The repository root is the unpacked extension directory. `src/` contains the isolated bridge, opt-in page observer, service worker, and IndexedDB wrapper; `ui/` contains the Side Panel interface.

## License

CC BY-NC 4.0
