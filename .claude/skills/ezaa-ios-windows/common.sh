# Sourced by the other scripts, inside Ubuntu (WSL): this repo's settings, the phone's route, and the
# iOS SDK's version. Shared: change it in claude-workflow; a repo's own values are in ios.config.sh.
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"          # .claude/skills/<prefix>-ios-windows -> the repo's root
# A Windows checkout may have given the settings CRLF line endings: read them without.
eval "$(tr -d '\r' < "$here/ios.config.sh")"
case "$APP_NAME$WSL_CLONE" in *CHANGE-ME*|"") echo "FIX   fill in $here/ios.config.sh (APP_NAME, WSL_CLONE)"; exit 2 ;; esac
: "${IOS_DIR:=ios}" "${INFO_PLIST:=Info.plist}" "${BUILD_COPY:=$HOME/$APP_NAME-ios-build}" "${TEST_COPY:=$HOME/$APP_NAME-ios-test}"

# The phone is reached through Apple's own service on Windows, never through usbipd.
export USBMUXD_SOCKET_ADDRESS="$(ip route list default | awk '{print $3}' | head -1):27015"

# Copies the checkout's iOS folder to $1, leaving build output alone on both sides.
copy_ios() {
  [ -f "$repo/$IOS_DIR/Package.swift" ] || { echo "No $IOS_DIR/Package.swift in $repo (IOS_DIR in ios.config.sh)"; return 1; }
  mkdir -p "$1" && rsync -a --delete --exclude .build --exclude xtool --exclude .swiftpm --exclude .bsp "$repo/$IOS_DIR/" "$1/"
}

# The iOS SDK's version, for Package.swift to record in the app. xtool's linker records the
# deployment target otherwise, and iOS then draws the app in that older version's look. Read from
# the SDK xtool installed, so a newer Xcode needs no change. Not readable: the build still works.
link_sdk() {
  [ -n "$LINK_SDK_VAR" ] || return 0
  local settings version
  settings="$(find ~/.swiftpm/swift-sdks -path '*iPhoneOS.platform/Developer/SDKs/iPhoneOS*.sdk/SDKSettings.json' 2>/dev/null | head -1)"
  version="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["Version"])' "$settings" 2>/dev/null)"
  if [ -n "$version" ]; then export "$LINK_SDK_VAR=$version"
  else unset "$LINK_SDK_VAR"; echo "warning: could not read the iOS SDK version; the app will have the older look" >&2; fi
}
