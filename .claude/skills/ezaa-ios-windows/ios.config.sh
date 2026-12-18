# What the iOS-on-Windows scripts need to know about THIS repo. A sync never touches this file.
# Plain KEY="value" lines: bash sources it, and check.ps1 reads WSL_DISTRO from it.

APP_NAME="CHANGE-ME"             # the app's product name: <APP_NAME>.app
IOS_DIR="ios"                    # the folder with Package.swift and xtool.yml, from the repo's root
CLONE_URL=""                     # git address of this repo, for the clone inside Ubuntu
WSL_DISTRO="Ubuntu"              # wsl -l -v names it
WSL_CLONE="$HOME/CHANGE-ME"      # the clone inside Ubuntu that build.sh builds in (WSL reads /mnt/c slowly)

# Optional. Empty means: not used.
BUILD_COPY="$HOME/ezaa-ios-build"   # where compile.sh builds, away from WSL_CLONE
TEST_COPY="$HOME/ezaa-ios-test"     # where test.sh tests
INFO_PLIST="Info.plist"          # in IOS_DIR; build.sh stamps it for one build and puts it back
TEST_ENV=""                      # set for test.sh only, e.g. "MYAPP_CORE_ONLY=1" (Package.swift then leaves the SwiftUI targets out)
LINK_SDK_VAR=""                  # e.g. "MYAPP_LINK_SDK": set to the SDK's version for Package.swift (references/ios-on-windows.md, "The current design")
STAMP_COMMIT_KEY=""              # an Info.plist key that gets the commit, e.g. "MyAppGitCommit"
STAMP_DATE_KEY=""                # an Info.plist key that gets the build time
