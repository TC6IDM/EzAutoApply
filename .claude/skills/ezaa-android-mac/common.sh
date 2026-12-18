# Shared by check.sh, setup.sh and run.sh: this repo's values, the SDK and a JDK. Sourced, never run.
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
# Values first, without a Windows checkout's line endings.
conf=$(mktemp); tr -d '\r' < "$here/android.config.sh" > "$conf"; . "$conf"; rm -f "$conf"
android_dir="$repo/$ANDROID_DIR"
case "$(uname -s)" in
  Darwin) os=mac; sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}" ;;
  Linux)  os=linux; sdk="${ANDROID_HOME:-$HOME/Android/Sdk}" ;;
  *) echo "These scripts are for a Mac (or Linux)." >&2; exit 1 ;;
esac
# Apple Silicon (and ARM Linux) runs an ARM phone image; Intel runs x86_64.
case "$(uname -m)" in arm64|aarch64) abi=arm64-v8a; jdk_arch=aarch64 ;; *) abi=x86_64; jdk_arch=x64 ;; esac
image="system-images;$IMAGE_API;google_apis;$abi"
adb="$sdk/platform-tools/adb"

# A JDK 17 or newer: JAVA_HOME, the Mac's java_home, Android Studio's own, one unpacked into
# ~/.local/jdk (no password needed), or java on PATH. Empty when there is none.
find_java() {
  if [ -n "${JAVA_HOME:-}" ]; then echo "$JAVA_HOME"
  elif [ "$os" = mac ] && /usr/libexec/java_home -v 17+ >/dev/null 2>&1; then /usr/libexec/java_home -v 17+
  elif [ -d "/Applications/Android Studio.app/Contents/jbr/Contents/Home" ]; then echo "/Applications/Android Studio.app/Contents/jbr/Contents/Home"
  elif [ -n "$(ls -d "$HOME"/.local/jdk/jdk-*/Contents/Home "$HOME"/.local/jdk/jdk-*/bin 2>/dev/null | tail -1)" ]; then ls -d "$HOME"/.local/jdk/jdk-*/Contents/Home "$HOME"/.local/jdk/jdk-*/bin 2>/dev/null | sort | tail -1 | sed 's|/bin$||'
  elif [ "$os" = linux ] && command -v java >/dev/null 2>&1; then dirname "$(dirname "$(readlink -f "$(command -v java)")")"
  fi
}
