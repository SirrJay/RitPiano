#!/usr/bin/env bash
# Installs the app on a running emulator, opens it, and fails if it crashes or never draws its page.
set -e
mkdir -p shots
adb install -r out/RitPiano-Android.apk
adb logcat -c
adb shell am start -W -n com.ritpiano.app/.MainActivity
sleep 20
adb exec-out screencap -p > shots/android.png
adb logcat -d > shots/logcat.txt
adb shell pidof com.ritpiano.app
if grep -E "FATAL EXCEPTION|Uncaught|Unable to open asset" shots/logcat.txt; then exit 1; fi
adb shell uiautomator dump /sdcard/ui.xml
adb shell cat /sdcard/ui.xml > shots/ui.xml
grep -q "Key finder" shots/ui.xml
