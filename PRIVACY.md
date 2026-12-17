# Privacy Policy — Hōr

Last updated: 2026-12-17

Hōr is a local browser behavior visualizer. Monitoring starts only when you activate it for the current tab in the Side Panel.

## What Hōr observes

While monitoring is active, Hōr records API operation names for canvas/WebGL, media and WebRTC, cookie access, local/session storage, clipboard operations, and network/load APIs. Network summaries may include a host, port, and broad destination classification. Clipboard contents, cookie data, storage keys and values, request/response bodies, page text, and keystrokes are not collected.

## Local storage and network

Per-domain EWMA profiles and trust settings are stored in the browser's IndexedDB database, `HorTelemetryDB`. Recent sanitized events are held in memory for the HUD and are not written as an event history. The extension itself opens no network connections and sends no data to a remote service.

## Control and deletion

Use **STOP MONITORING** in the HUD to stop observation for the active tab. Use **RESET DB** to delete all Hōr profiles. You can also remove the extension's local data using your browser's extension storage/site-data controls.

## Scope

Hōr does not block page APIs. Its page hooks are installed only after the user activates monitoring for a tab, and it does not disguise those hooks. Browser-internal and restricted pages cannot be monitored.
