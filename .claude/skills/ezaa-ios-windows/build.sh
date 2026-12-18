#!/usr/bin/env bash
# Inside Ubuntu (WSL): build the iOS app and put it on the plugged-in iPhone with xtool.
#   build.sh          build WSL_CLONE as it is
#   build.sh --pull   git pull --ff-only first (what is on GitHub)
#   build.sh --sync   copy this checkout's iOS folder over WSL_CLONE's first (to try changes not
#                     pushed yet; overwrites edits made there)
#   NO_GLASS=1 build.sh --sync
#                     the app as iOS 18 and older draw it, without Liquid Glass; build again
#                     without it to get the glass back
# Full log: $WSL_CLONE/../xtool-dev.log (watch it with tail -f)
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
set -o pipefail
source_repo="$WSL_CLONE"
case "$1" in
  --pull) git -C "$WSL_CLONE" pull --ff-only || exit 1 ;;
  --sync)
    case "$repo" in /mnt/*) ;; *) echo "--sync needs this script run from the Windows checkout (/mnt/c/...)"; exit 1 ;; esac
    copy_ios "$WSL_CLONE/$IOS_DIR" || exit 1
    source_repo="$repo"; echo "Copied $repo/$IOS_DIR into $WSL_CLONE/$IOS_DIR" ;;
  "") ;;
  *) echo "usage: build.sh [--pull|--sync]"; exit 2 ;;
esac
cd "$WSL_CLONE/$IOS_DIR" || exit 1
link_sdk
log="$(dirname "$WSL_CLONE")/xtool-dev.log"

# Keys added to Info.plist for this build only: the top-level </dict> alone (nested ones are
# indented), with or without a Windows \r. The file is put back when the script ends.
plist="$PWD/$INFO_PLIST"
if [ -f "$plist" ]; then
  kept="$(mktemp)"; cp "$plist" "$kept"
  trap 'cp "$kept" "$plist"; rm -f "$kept"' EXIT
  add_key() { sed -i "s#^</dict>\r\?\$#\t<key>$1</key>\n\t$2\n</dict>#" "$plist"; }
  [ -n "$STAMP_COMMIT_KEY" ] && add_key "$STAMP_COMMIT_KEY" "<string>$(git -C "$source_repo" rev-parse --short HEAD 2>/dev/null || echo unknown)</string>"
  [ -n "$STAMP_DATE_KEY" ] && add_key "$STAMP_DATE_KEY" "<string>$(date -u +%Y-%m-%dT%H:%M:%SZ)</string>"
  if [ "$NO_GLASS" = 1 ]; then
    add_key UIDesignRequiresCompatibility "<true/>"
    echo "This build: without Liquid Glass (UIDesignRequiresCompatibility). Build again without NO_GLASS for the current look."
  fi
elif [ "$NO_GLASS" = 1 ]; then echo "NO_GLASS needs $INFO_PLIST in $IOS_DIR"; exit 1; fi

# The full log keeps xtool's progress counters; the terminal gets the steps and the errors.
timeout 900 xtool dev </dev/null 2>&1 | tee "$log" \
  | tr '\r' '\n' | sed 's/\x1b\[[0-9;]*m//g' | grep -vE '^$|[0-9]+%$' \
  | grep -E '^(/[^ ]+: )?error:|^Error:|Build complete|Installing to device|\[(Signing|Packaging|Connecting|Installing|Verifying)'
status=${PIPESTATUS[0]}
# A pipe hides the exit code, and xtool can end 0 without installing: the last step is the proof.
if tr '\r' '\n' < "$log" | grep -q '\[Verifying\] 100%'; then
  echo "INSTALLED on the phone (open $APP_NAME there; a free Apple ID's build stops opening after 7 days)"
  exit 0
fi
[ "$status" = 124 ] && echo "TIMED OUT: the phone probably dropped off; run check.ps1"
[ "$status" = 0 ] && status=1
echo "NOT INSTALLED; see $log"
exit "$status"
