#!/usr/bin/env bash
# Build script for MarkdownEditor APK (ARM64 host, no Gradle).
# SSOT: web assets come from the parent directory. Only android-bridge.js lives here.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
WEB_SRC="$SCRIPT_DIR/.."
ASSETS="$SCRIPT_DIR/app/src/main/assets"
SRC="$SCRIPT_DIR/app/src/main"

export AAPT2="env QEMU_LD_PREFIX=/usr qemu-x86_64 /home/ai-agent/aapt2/aapt2"
export BT=/home/ai-agent/android-sdk/build-tools/35.0.0
export PLATFORM=/home/ai-agent/android-sdk/platforms/android-34

VERSION=$(cat "$WEB_SRC/VERSION" 2>/dev/null || echo "0.1.0")
OUT="$SCRIPT_DIR/MarkdownEditor-v${VERSION}.apk"

echo "=== MarkdownEditor v${VERSION} ==="

# --- Sync web assets from SSOT ---
echo "[sync] Copying web assets from $WEB_SRC ..."
rm -rf "$ASSETS/css" "$ASSETS/js" "$ASSETS/index.html"
cp "$WEB_SRC/index.html" "$ASSETS/index.html"
cp -r "$WEB_SRC/css" "$ASSETS/css"
cp -r "$WEB_SRC/js" "$ASSETS/js"

# Inject android-bridge.js into index.html (after <link rel="stylesheet">)
if ! grep -q 'android-bridge.js' "$ASSETS/index.html"; then
  sed -i 's|<link rel="stylesheet" href="css/style.css">|<link rel="stylesheet" href="css/style.css">\n  <script src="android-bridge.js"></script>|' "$ASSETS/index.html"
fi

# --- Build ---
rm -rf /tmp/apk-build
mkdir -p /tmp/apk-build/gen
mkdir -p /tmp/apk-build/classes
mkdir -p /tmp/apk-build/dex

find "$SCRIPT_DIR" -name "*.lock" -delete

echo "[1/7] aapt2 compile"
$AAPT2 compile --dir "$SRC/res/" -o /tmp/apk-build/flat.zip

echo "[2/7] aapt2 link"
$AAPT2 link \
  -o /tmp/apk-build/base.apk \
  -I "$PLATFORM/android.jar" \
  --manifest "$SRC/AndroidManifest.xml" \
  --java /tmp/apk-build/gen \
  --min-sdk-version 26 --target-sdk-version 34 \
  --version-code "$(echo "$VERSION" | tr -d '.' | sed 's/^0//')" \
  --version-name "$VERSION" \
  /tmp/apk-build/flat.zip

echo "[3/7] javac"
javac --release 11 -classpath "$PLATFORM/android.jar" \
  -d /tmp/apk-build/classes \
  "$SRC/java/com/neuhaus/markdowneditor/MainActivity.java" \
  /tmp/apk-build/gen/com/neuhaus/markdowneditor/R.java

echo "[4/7] d8"
$BT/d8 --lib "$PLATFORM/android.jar" --min-api 26 \
  --output /tmp/apk-build/dex/ \
  $(find /tmp/apk-build/classes -name "*.class")

echo "[5/7] assemble"
cp /tmp/apk-build/base.apk /tmp/apk-build/unsigned.apk
zip -j /tmp/apk-build/unsigned.apk /tmp/apk-build/dex/classes.dex > /dev/null
(cd "$SRC" && zip -r /tmp/apk-build/unsigned.apk assets/) > /dev/null

echo "[6/7] sign"
if [ ! -f /tmp/apk-build/debug.keystore ]; then
  keytool -genkeypair -keystore /tmp/apk-build/debug.keystore \
    -storepass android -alias androiddebugkey -keypass android \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US" > /dev/null 2>&1
fi
$BT/apksigner sign \
  --ks /tmp/apk-build/debug.keystore \
  --ks-pass pass:android --key-pass pass:android \
  --out "$OUT" /tmp/apk-build/unsigned.apk

echo "[7/7] verify"
$BT/apksigner verify "$OUT" > /dev/null

echo "=== Done: $OUT ($(du -h "$OUT" | cut -f1)) ==="
