#!/usr/bin/env bash
# Package, install and launch the spike app on the TV registered as "tv" in ares.
set -euo pipefail
cd "$(dirname "$0")"
[ -f playback/config.local.json ] || { echo "Missing spike/playback/config.local.json (copy config.example.json)"; exit 1; }
rm -rf dist && mkdir -p dist
ares-package playback -o dist
ares-install --device tv dist/*.ipk
ares-launch --device tv com.alex.iptvspike
