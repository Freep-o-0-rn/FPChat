#!/usr/bin/env bash
set -euo pipefail
# Only run on an ephemeral Linux worker. No access to phone or production server.
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_OS:-}" = Linux
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
work="$(mktemp -d)"
cp -r android-location "$work/test"
cp scripts/android-location-emulator.cjs "$work/test/"
cd "$work/test"
if [[ ! -w /dev/kvm ]]; then sudo chgrp "$(id -gn)" /dev/kvm; fi
image='system-images;android-35;google_apis;x86_64'
sdkmanager "emulator" "$image" >/dev/null
echo no | avdmanager create avd -n locationTest -k "$image" --force
emulator @locationTest -no-window -no-audio -gpu swiftshader_indirect -no-snapshot -no-boot-anim > "$work/emu.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
# Keep Android's TLS hostname validation in this isolated build. No HTTP fallback.
openssl req -x509 -newkey rsa:2048 -nodes -keyout test.key -out test.pem -days 1 \
  -subj /CN=10.0.2.2 -addext subjectAltName=IP:10.0.2.2 2>/dev/null
base=app/src/main
mkdir -p "$base/res/raw" "$base/res/xml"
cp test.pem "$base/res/raw/test.pem"
echo '<network-security-config><base-config><trust-anchors><certificates src="@raw/test"/></trust-anchors></base-config></network-security-config>' > "$base/res/xml/test_tls.xml"
sed -i 's#<application #<application android:networkSecurityConfig="@xml/test_tls" #' "$base/AndroidManifest.xml"
api="$base/java/ru/fpchat/location/LocationApi.java"
sed -i 's@https://fpchat.ru/@https://10.0.2.2:8843/@' "$api"
grep -Fq 'https://10.0.2.2:8843/api/location/android' "$api"
gradle --no-daemon :app:assembleDebug
timeout 180 bash -c 'until adb shell getprop sys.boot_completed 2>/dev/null | grep -q 1; do sleep 2; done' || { tail -40 "$work/emu.log"; exit 1; }
node android-location-emulator.cjs
