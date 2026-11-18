#!/usr/bin/env bash
# Build, package, install and launch on the TV registered in ares as "tv".
set -euo pipefail
cd "$(dirname "$0")/.."
IPTV_PREFILL=1 npm run build
rm -rf build && mkdir -p build
ares-package dist -o build
ares-install --device "${TV:-tv}" build/com.alex.iptv_*.ipk
ares-launch --device "${TV:-tv}" com.alex.iptv
