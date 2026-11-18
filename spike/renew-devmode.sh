#!/usr/bin/env bash
# Reset the LG Developer Mode session timer using the TV's session token.
# Token: ares-novacom --device tv --run "cat /var/luna/preferences/devmode_enabled"
set -euo pipefail
: "${DEVMODE_TOKEN:?set DEVMODE_TOKEN to the TV dev mode session token}"
echo "Renewing dev mode session (token ${DEVMODE_TOKEN:0:4}...)"
curl -sS -w '\nHTTP %{http_code}\n' "https://developer.lge.com/secure/ResetDevModeSession.dev?sessionToken=${DEVMODE_TOKEN}" | sed "s/${DEVMODE_TOKEN}/***/g"
