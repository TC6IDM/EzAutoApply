#!/bin/sh
# Installs what building and running the Android app needs, without Android Studio: the SDK's command-line
# tools, adb, the platform, the emulator and one phone image. Everything goes where Android Studio puts it,
# so installing Studio later reuses it. Safe to run again: what is there is skipped.
set -eu
. "$(dirname "$0")/common.sh"
JAVA_HOME=$(find_java)
[ -n "$JAVA_HOME" ] || { echo "No JDK 17 or newer found: check.sh prints the line that installs one." >&2; exit 1; }
export JAVA_HOME ANDROID_HOME="$sdk" ANDROID_SDK_ROOT="$sdk"
# Java 22+ warns about native access on every sdkmanager run; this quiets it.
export SDKMANAGER_OPTS="--enable-native-access=ALL-UNNAMED" AVDMANAGER_OPTS="--enable-native-access=ALL-UNNAMED"
echo "Java: $JAVA_HOME"
echo "SDK:  $sdk ($abi)"

sdkmanager="$sdk/cmdline-tools/latest/bin/sdkmanager"
if [ ! -x "$sdkmanager" ]; then
  echo "Downloading the Android command-line tools..."
  tmp=$(mktemp -d)
  for build in 13114758 11076708; do
    if curl -fsSL --retry 3 -o "$tmp/tools.zip" "https://dl.google.com/android/repository/commandlinetools-$os-${build}_latest.zip" \
      && unzip -q "$tmp/tools.zip" -d "$tmp"; then break; fi
    rm -rf "$tmp/cmdline-tools"
  done
  [ -d "$tmp/cmdline-tools" ] || { echo "Could not download the command-line tools." >&2; exit 1; }
  mkdir -p "$sdk/cmdline-tools"
  rm -rf "$sdk/cmdline-tools/latest"
  mv "$tmp/cmdline-tools" "$sdk/cmdline-tools/latest"
  rm -rf "$tmp"
fi

echo "Accepting SDK licences..."
yes | "$sdkmanager" --licenses >/dev/null 2>&1 || true
# The small part first, so the app can be built while the phone image (the big download) is still to come.
echo "Installing platform tools and $PLATFORM..."
"$sdkmanager" --install "platform-tools" "platforms;$PLATFORM"
printf 'sdk.dir=%s\n' "$sdk" > "$android_dir/local.properties"
echo "Installing the emulator and a phone image (about 2 GB the first time)..."
"$sdkmanager" --install "emulator" "$image"
if ! "$sdk/emulator/emulator" -list-avds 2>/dev/null | grep -qx "$AVD"; then
  echo "Creating the emulator phone '$AVD'..."
  echo no | "$sdk/cmdline-tools/latest/bin/avdmanager" create avd -n "$AVD" -k "$image" -d "$AVD_DEVICE"
  printf 'hw.keyboard=yes\nhw.gpu.enabled=yes\nhw.gpu.mode=auto\n' >> "$HOME/.android/avd/$AVD.avd/config.ini"
fi
echo
echo "Done. Next: run.sh builds the app and opens it in the emulator."
