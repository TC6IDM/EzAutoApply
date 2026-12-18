#!/usr/bin/env bash
# Inside Ubuntu (WSL): compile the whole iOS app, screens included, with no iPhone plugged in.
# `xtool dev build` builds <APP_NAME>.app for the phone without installing it, so it proves the
# SwiftUI views compile; test.sh proves the logic. How it looks still needs the phone (build.sh).
# Builds a copy in BUILD_COPY, so it never disturbs WSL_CLONE. Full log: $BUILD_COPY/build.log
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
set -o pipefail
copy_ios "$BUILD_COPY/$IOS_DIR" || exit 1
# The first build reuses WSL_CLONE's own cache when there is one, to save minutes.
if [ ! -d "$BUILD_COPY/$IOS_DIR/.build" ] && [ -d "$WSL_CLONE/$IOS_DIR/.build" ]; then cp -r "$WSL_CLONE/$IOS_DIR/.build" "$BUILD_COPY/$IOS_DIR/.build"; fi
cd "$BUILD_COPY/$IOS_DIR" || exit 1
link_sdk
log="$BUILD_COPY/build.log"
timeout 1500 xtool dev build </dev/null > "$log" 2>&1
status=$?
# Compiler errors only (a property named `error` in the sources is not one).
grep -E '^/.*: error: |^error: ' "$log" | head -20
if [ $status -eq 0 ] && grep -q 'Build complete' "$log"; then
  echo "iOS app compiles ($(grep -o 'Build complete![^)]*)' "$log" | tail -1))"
else echo "iOS build FAILED (exit $status); see $log"; exit 1; fi
