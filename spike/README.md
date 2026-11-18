# Playback spike (throwaway)

Probes the provider and the TV's media pipeline from a packaged webOS app.
Results are POSTed to a small server on the Mac and land in `spike/results/<date>.jsonl`.

1. `cp spike/playback/config.example.json spike/playback/config.local.json` and fill it in (git-ignored).
2. `node spike/results-server.mjs` (port 8787; Mac and TV on the same network).
3. `spike/install.sh` installs and launches the app on the TV (`ares-setup-device` name: `tv`).
4. On the TV: pick a probe group with the arrows + OK (or number keys 1–3).

Renewal check: `DEVMODE_TOKEN=... spike/renew-devmode.sh`.
