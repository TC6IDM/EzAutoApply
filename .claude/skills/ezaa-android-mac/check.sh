#!/bin/sh
# Read-only check of what Android work needs on a Mac (or Linux). One line per item: OK, or FIX with the
# command that fixes it. Changes nothing.
set -u
. "$(dirname "$0")/common.sh"
fixes=0
ok()  { printf 'OK   %s\n' "$1"; }
fix() { printf 'FIX  %s\n     -> %s\n' "$1" "$2"; fixes=$((fixes + 1)); }
S=.claude/skills/$(basename "$here")

ok "$(uname -s) $(uname -m): $abi phone image"
if [ -f "$android_dir/gradlew" ]; then ok "Gradle project $ANDROID_DIR"; else fix "no gradlew in $ANDROID_DIR" "set ANDROID_DIR in $S/android.config.sh"; fi
if [ "$APP_ID" = com.example.app ]; then fix "android.config.sh still holds the template's app id" "fill in $S/android.config.sh"; else ok "app $APP_ID"; fi

java_home=$(find_java)
if [ -n "$java_home" ] && [ -x "$java_home/bin/java" ]; then ok "JDK: $java_home"; else
  fix "No JDK 17+ (Gradle needs one)" "mkdir -p ~/.local/jdk && curl -fsSL https://api.adoptium.net/v3/binary/latest/21/ga/$os/$jdk_arch/jdk/hotspot/normal/eclipse | tar xz -C ~/.local/jdk   (Temurin 21, no password; these scripts find it there. Or on a Mac: brew install --cask temurin@21, which asks for the password)"
fi

if [ -x "$sdk/cmdline-tools/latest/bin/sdkmanager" ] && [ -x "$adb" ] && [ -d "$sdk/platforms/$PLATFORM" ] \
   && [ -x "$sdk/emulator/emulator" ] && [ -d "$sdk/system-images/$IMAGE_API/google_apis/$abi" ]; then
  ok "Android SDK, $PLATFORM, emulator and phone image in $sdk"
else
  fix "Android SDK incomplete in $sdk" "sh $S/setup.sh   (once; about 2.5 GB; safe to run again)"
fi
if [ -x "$sdk/emulator/emulator" ] && "$sdk/emulator/emulator" -list-avds 2>/dev/null | grep -qx "$AVD"; then ok "emulator phone $AVD"; else
  fix "emulator phone $AVD not created" "sh $S/setup.sh"
fi
if grep -qx "sdk.dir=$sdk" "$android_dir/local.properties" 2>/dev/null; then ok "$ANDROID_DIR/local.properties points at this SDK"; else
  fix "$ANDROID_DIR/local.properties missing or pointing elsewhere (it is per machine, never committed)" "sh $S/setup.sh   (writes it)"
fi

if [ -n "$DEV_PORT" ]; then
  if curl -fsS -m 3 "http://127.0.0.1:$DEV_PORT$DEV_HEALTH" >/dev/null 2>&1; then ok "development server answering on $DEV_PORT"
  else
    holder=$(lsof -nP -iTCP:"$DEV_PORT" -sTCP:LISTEN 2>/dev/null | awk 'NR == 2 { print $1 }')
    if [ -n "$holder" ]; then fix "port $DEV_PORT is held by $holder, not answering as the server" "start the server on another port, then: SERVER_PORT=<port> sh $S/run.sh"
    else fix "no development server on $DEV_PORT" "${DEV_START:-start it (DEV_START in android.config.sh names no command)}"; fi
  fi
fi

if [ -x "$adb" ]; then
  devices=$("$adb" devices 2>/dev/null | awk 'NR > 1 && $2 == "device" { print $1 }' | tr '\n' ' ')
  if [ -n "$devices" ]; then ok "phone or emulator connected: $devices"; else ok "no phone or emulator running yet (run.sh starts the emulator)"; fi
fi
echo
if [ "$fixes" -eq 0 ]; then echo "All set: sh $S/run.sh"; else echo "$fixes to fix (above), then run this check again."; exit 1; fi
