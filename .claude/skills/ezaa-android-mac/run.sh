#!/bin/sh
# Builds the debug app, starts the emulator phone if nothing is connected, installs the app and opens it.
# A real phone on USB with debugging on is used instead when there is one. SERVER_PORT=<port> when the
# development server is not on DEV_PORT.
set -eu
. "$(dirname "$0")/common.sh"
[ -x "$adb" ] || { echo "The Android SDK is not installed: run setup.sh." >&2; exit 1; }
JAVA_HOME=$(find_java); export JAVA_HOME ANDROID_HOME="$sdk"
echo "Building..."
(cd "$android_dir" && sh ./gradlew "$BUILD_TASK" --console=plain)
"$adb" start-server >/dev/null 2>&1
connected() { "$adb" devices | awk 'NR > 1 && $2 == "device" { found = 1 } END { exit !found }'; }
if ! connected; then
  echo "Starting the emulator '$AVD'..."
  nohup "$sdk/emulator/emulator" -avd "$AVD" -no-snapshot-save -no-boot-anim >/dev/null 2>&1 &
  waited=0
  until connected && [ "$("$adb" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do
    sleep 2; waited=$((waited + 2))
    [ "$waited" -lt 300 ] || { echo "The emulator did not start in 5 minutes: adb kill-server, close its window, and run this again." >&2; exit 1; }
  done
fi
echo "Installing..."
if [ -n "$DEV_PORT" ]; then "$adb" reverse "tcp:$DEV_PORT" "tcp:${SERVER_PORT:-$DEV_PORT}" >/dev/null; fi
"$adb" install -r "$android_dir/$APK"
"$adb" shell am start -n "$APP_ID/$ACTIVITY" >/dev/null
echo "OPENED: $APP_NAME is open on the phone."
