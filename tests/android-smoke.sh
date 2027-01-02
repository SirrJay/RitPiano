#!/usr/bin/env bash
# Installs the app on a running emulator, opens it, and fails if it crashes or never draws its page.
set -e
mkdir -p shots
adb install -r out/RitPiano-Android.apk
# The emulator's own apps sometimes freeze at boot, and their pop-ups would cover the page.
adb shell settings put global hide_error_dialogs 1
adb logcat -c
adb shell am start -W -n com.ritpiano.app/.MainActivity
sleep 20
adb exec-out screencap -p > shots/android.png
adb logcat -d > shots/logcat.txt
pid=$(adb shell pidof com.ritpiano.app | tr -d '\r')
# Only this app's own messages count; Android's system processes log unrelated errors.
adb logcat -d --pid="$pid" > shots/app.txt
if grep -E "FATAL EXCEPTION|Uncaught" shots/app.txt; then exit 1; fi
if grep -E "ANR in com.ritpiano.app" shots/logcat.txt; then exit 1; fi
# Android exposes a web page's text only some time after it's first asked for, so ask more than once.
for i in $(seq 1 12); do
  adb shell uiautomator dump /sdcard/ui.xml || true
  adb shell cat /sdcard/ui.xml > shots/ui.xml || true
  if grep -Eq "Key finder|Practice" shots/ui.xml; then echo "The page is showing."; exit 0; fi
  if grep -q "RitPiano isn't responding" shots/ui.xml; then echo "RitPiano froze."; exit 1; fi
  # Another app's pop-up that opened before the setting above: tap its Wait button.
  at=$(sed -nE 's/.*text="Wait"[^>]*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/p' shots/ui.xml)
  if [ -n "$at" ]; then set -- $at; echo "Closing another app's pop-up."; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); fi
  sleep 5
done
echo "The page never appeared."; exit 1
