# What differs per repo for the Android scripts beside this file. Yours: a sync never touches it.
APP_ID=com.example.app                 # applicationId of the debug build
ACTIVITY=.MainActivity                 # the activity that opens first
APP_NAME="the app"                     # what the messages call it
ANDROID_DIR=android                    # the Gradle project, from the repo's root
APK=app/build/outputs/apk/debug/app-debug.apk   # from ANDROID_DIR
BUILD_TASK=assembleDebug
TEST_TASK=testDebugUnitTest
AVD=Phone                              # the emulator phone these scripts make and start
AVD_DEVICE=pixel_8
PLATFORM=android-36                    # the platform compileSdk names
IMAGE_API=android-36                   # the emulator image
# A development server on this computer, reached from the phone at 127.0.0.1:DEV_PORT. Empty: none.
DEV_PORT=
DEV_HEALTH=/                           # a path that answers when it is up
DEV_START=""                           # the command that starts it, for check.sh to print
