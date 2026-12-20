#!/bin/bash
# Сборка APK: копирует веб-часть в assets и собирает подписанный release-APK в папку apk/
set -e
cd "$(dirname "$0")"
VER=$(grep -oP "versionName '\K[^']+" android/app/build.gradle)
rm -rf android/app/src/main/assets/www && mkdir -p android/app/src/main/assets
cp -r web android/app/src/main/assets/www
[ -f android/local.properties ] || echo "sdk.dir=${ANDROID_HOME:-/opt/android-sdk}" > android/local.properties
(cd android && ./gradlew --no-daemon -q assembleRelease)
mkdir -p apk
cp android/app/build/outputs/apk/release/app-release.apk "apk/ChessTrainer-v$VER.apk"
echo "Готово: apk/ChessTrainer-v$VER.apk"
