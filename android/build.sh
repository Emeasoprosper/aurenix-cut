#!/usr/bin/env bash
# Usage: android/build.sh out.apk [debug]. Needs ANDROID_HOME, KEYSTORE, KEY_PASS. Run "TARGET=apk node build.mjs" first.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=$(realpath -m "$1"); W=$(mktemp -d); export KEY_PASS
BT=$(ls -d "$ANDROID_HOME"/build-tools/3[4-9]* | grep -v rc | sort -V | tail -1)
JAR=$(ls -d "$ANDROID_HOME"/platforms/android-3[4-9]/android.jar | sort -V | tail -1)
V=$(node -p "require('./package.json').version"); IFS=. read -r a b c <<< "$V"
mkdir -p "$W/assets" "$W/gen" "$W/cls" "$W/dex"; cp -r public "$W/assets/www"; cp -r android/res "$W/res"; mkdir -p "$W/res/drawable-nodpi"; mv "$W/assets/www/icon-fg.png" "$W/res/drawable-nodpi/icon_fg.png"
"$BT/aapt2" compile --dir "$W/res" -o "$W/res.zip"
"$BT/aapt2" link -o "$W/a.apk" -I "$JAR" --manifest android/AndroidManifest.xml -A "$W/assets" --java "$W/gen" --min-sdk-version 26 --target-sdk-version 34 --version-code $((a*10000+b*100+c)) --version-name "$V" ${2:+--debug-mode} "$W/res.zip"
javac -nowarn -source 11 -target 11 -classpath "$JAR" -d "$W/cls" $(find android/java "$W/gen" -name '*.java')
"$BT/d8" --release --lib "$JAR" --min-api 26 --output "$W/dex" $(find "$W/cls" -name '*.class')
(cd "$W/dex" && zip -q "$W/a.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$W/a.apk" "$W/b.apk"
"$BT/apksigner" sign --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --ks "$KEYSTORE" --ks-pass env:KEY_PASS --out "$OUT" "$W/b.apk"
"$BT/apksigner" verify --print-certs "$OUT" | head -3; ls -la "$OUT"
