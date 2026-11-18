#!/usr/bin/env bash
# Relaunch the app N times and print the perf measures after each launch (dev tool).
set -uo pipefail
cd "$(dirname "$0")/.."
for i in $(seq 1 "${1:-3}"); do
  pkill -f "ares-inspect" 2>/dev/null
  ares-launch --device tv --close com.alex.iptv >/dev/null 2>&1; sleep 2
  ares-launch --device tv com.alex.iptv >/dev/null 2>&1; sleep "${WAIT:-6}"
  (ares-inspect --device tv com.alex.iptv >/dev/null 2>&1 &); sleep 3
  node scripts/tv-cdp.mjs eval "JSON.stringify(window.__iptvPerf.measures().map(m => m.name + '=' + m.ms))"
done
pkill -f "ares-inspect" 2>/dev/null
