#!/bin/bash
# Installe l'APK en ligne sur le téléphone virtuel, puis vérifie : plein écran, connexion Google, lien d'invitation, ouverture sans réseau
S=essai-sortie; mkdir -p $S; D=$(dirname "$0"); APP=fr.naaxel.leqg; L=$APP/com.google.androidbrowserhelper.trusted.LauncherActivity
curl -sSfL -D - -o le-qg.apk https://naaxel.github.io/appli/le-qg.apk | grep -iE '^HTTP|content-(type|length)'
adb root; sleep 3; adb wait-for-device
echo 'chrome --disable-fre --no-first-run --no-default-browser-check' > cl; adb push cl /data/local/tmp/chrome-command-line; adb shell chmod 644 /data/local/tmp/chrome-command-line
adb shell am set-debug-app --persistent com.android.chrome
adb shell dumpsys package com.android.chrome | grep -m1 versionName
adb shell settings put global window_animation_scale 0
adb install le-qg.apk
photo() { adb exec-out screencap -p > $S/$1.png; adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1; adb shell cat /sdcard/u.xml > $S/$1.xml; echo "[$1] barre d'adresse : $(grep -c 'com.android.chrome:id/\(url_bar\|title_bar\|custom_tabs_toolbar\)' $S/$1.xml)"; }
page() { adb forward tcp:9222 localabstract:chrome_devtools_remote > /dev/null; node $D/page.mjs "$1"; }
sleep 8; adb shell pm get-app-links $APP
adb shell am start -W -n $L | grep -E 'Status|Activity'; sleep 3; adb exec-out screencap -p > $S/0-ouverture.png; sleep 15; photo 1-accueil; page etat
page google; photo 2-google; page fermer; sleep 3; photo 3-retour; page etat
adb shell input keyevent HOME; adb shell am start -W -a android.intent.action.VIEW -d 'https://naaxel.github.io/qg/#rejoindre=essai123' | grep -E 'Status|Activity'; sleep 6; page invitation; photo 4-invitation
adb shell cmd connectivity airplane-mode enable; sleep 3; adb shell am force-stop $APP; adb shell am force-stop com.android.chrome; sleep 2
adb shell am start -W -n $L | grep -E 'Status|Activity'; sleep 14; photo 5-hors-ligne; page etat
adb logcat -d | grep -iE 'digital.?asset|OriginVerif|TWAProvider|AndroidRuntime' | tail -20
exit 0
