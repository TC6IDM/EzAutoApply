#!/usr/bin/env bash
# Read-only, inside Ubuntu (WSL): can xtool reach the iPhone and sign for it?
# check.ps1 runs this after its Windows checks. Changes nothing.
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
ok()  { echo "OK    $*"; }
fix() { echo "FIX   $*"; }
guide="references/ios-on-windows.md"
ok "USBMUXD_SOCKET_ADDRESS=$USBMUXD_SOCKET_ADDRESS"

if command -v xtool >/dev/null; then
  v=$(xtool --version 2>/dev/null)
  latest=$(curl -m 15 -fsSI https://github.com/xtool-org/xtool/releases/latest 2>/dev/null | tr -d '\r' | awk -F/ 'tolower($1) ~ /^location/ {print $NF}')
  if [ -n "$latest" ] && [ "${v##* }" != "$latest" ]; then fix "$v installed, $latest is out: $guide, 'Updating xtool'"
  else ok "$v"; fi
else fix "xtool is not installed: $guide, 'First time on a laptop'"; fi

if swift sdk list 2>/dev/null | grep -qx darwin; then ok "iOS SDK (darwin) installed"
else fix "No iOS SDK: run xtool setup and give it the Xcode .xip"; fi

auth=$(timeout 30 xtool auth status </dev/null 2>&1 | head -1)
case "$auth" in
  *"Logged out"*|"") fix "xtool is logged out: run 'xtool auth login' yourself (it asks for the Apple ID password and a code)" ;;
  *) ok "xtool auth: $auth" ;;
esac

udid=$(timeout 15 idevice_id -l 2>/dev/null | head -1)
if [ -z "$udid" ]; then fix "Ubuntu cannot see the iPhone: fix the Windows lines above first (Apple service, port forward, firewall)"
else
  name=$(timeout 15 ideviceinfo -k DeviceName 2>&1)
  if echo "$name" | grep -qi error; then fix "iPhone found but not paired: unlock it and tap Trust (then run this again)"
  else
    ok "iPhone: $name, iOS $(timeout 15 ideviceinfo -k ProductVersion 2>/dev/null)"
    dm=$(timeout 15 idevicedevmodectl list 2>/dev/null | awk -v u="$udid" '$1==u {print $2}')
    if [ "$dm" = enabled ]; then ok "Developer Mode on"
    else fix "Developer Mode is ${dm:-unknown}: 'idevicedevmodectl reveal', then on the phone Settings > Privacy & Security > Developer Mode, restart"; fi
  fi
fi

if [ -d "$WSL_CLONE/.git" ]; then
  git -C "$WSL_CLONE" fetch -q origin 2>/dev/null
  ok "$WSL_CLONE on $(git -C "$WSL_CLONE" rev-parse --abbrev-ref HEAD), $(git -C "$WSL_CLONE" rev-list --count 'HEAD..@{u}' 2>/dev/null || echo '?') behind GitHub, $(git -C "$WSL_CLONE" status --porcelain | wc -l) local changes"
else fix "No clone at $WSL_CLONE: git clone ${CLONE_URL:-<this repo>} \"$WSL_CLONE\""; fi
