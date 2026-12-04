# Privacy Policy - Hor

Last updated: 2026-12-04

Hor is a local, open-source browser behavioral visualizer. This document explains exactly what Hor does with data.

## Summary
Hor runs entirely on your machine. No data is transmitted to any server. No analytics, no telemetry, no third parties.

## What is stored locally
Hor writes a single SQLite database, `hor.db`, in the project folder. It contains:
- The domain of the visited site (e.g. `example.com`)
- The event type (fetch, xhr, cookie access, storage access, localhost probe, port probe, worker, webrtc, webgl, media, fingerprint)
- A behavioral vector: four numeric values representing activity intensity per channel (scan / storage / net / ai)
- Timestamps
- Your own feedback clicks (ALLOW / BLOCK) per domain

## What is NOT stored
- Cookie values
- localStorage / sessionStorage values
- Clipboard content
- Request or response bodies
- Keystrokes
- Screenshots or page content
- IP addresses or any network identifiers

## Where data goes
Nowhere. Hor does not open outbound connections except the local WebSocket between your browser extension and `127.0.0.1`. There is no remote server.

## How to delete your data
Delete the file `hor.db` from the project folder. All stored data is removed. No backups are made by Hor.

## Your rights
Because all processing is local and under your control, you can inspect, modify, or delete the database at any time with any SQLite tool.

## Children
Hor is not directed at children under 13.

## Changes
This policy may be updated. The date at the top reflects the latest revision.

## Contact
Open an issue at the project repository: https://github.com/dwfirst/H-r/issues
