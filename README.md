# IPTV for LG webOS

A fast, remote-friendly player for Xtream Codes IPTV providers, built for LG webOS TVs (tested on webOS 6 / Chromium 79).
SolidJS + Vite, packaged as a sideloaded webOS app. No content and no credentials are included.

## Setup

1. Install the webOS CLI: `npm i -g @webos-tools/cli`
2. Turn on **Developer Mode** on the TV (LG developer account), then register it:
   `ares-setup-device -a tv -i "host=<TV_IP>" -i "port=9922" -i "username=prisoner"` and `ares-novacom --device tv --getkey`
3. `cp config.example.json config.local.json` and fill it in. It's git-ignored:
   - `server`, `username`, `password`: your provider. They prefill the login screen in **your local builds only**.
   - `tvHost`: the TV's IP, used by the dev scripts.
4. `npm install`, then `npm run tv` to build, install and launch on the TV.

> Builds made with a `config.local.json` present contain your credentials. Never publish `dist/`, `build/` or the `.ipk`.

## Scripts

- `npm test`: unit and component tests (Vitest)
- `npm run typecheck`
- `npm run tv`: build, package, install and launch on the TV
- `node scripts/tv-cdp.mjs eval|shot|keys …`: talk to the running app over the remote debugger
- `scripts/tv-launch-perf.sh [n]`: relaunch and print startup timings
