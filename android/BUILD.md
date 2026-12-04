# APK Build – ARM64 Host

**Umgebung:** Debian 13 (trixie), aarch64, OpenJDK 21, kein Docker, kein binfmt_misc.

## SSOT-Prinzip

Web-Assets (`index.html`, `css/`, `js/`) leben im Projektroot.
`build-android/app/src/main/assets/` enthält **nur** `android-bridge.js`.
Der Build kopiert die Web-Dateien zur Build-Zeit und injiziert den Bridge-Skript-Tag.

```
markdown-editor/            ← SSOT (Web)
├── index.html
├── css/style.css
├── js/*.js
├── VERSION                 ← semver, z.B. "0.1.15"
└── build-android/
    ├── build.sh            ← einziger Einstiegspunkt
    ├── BUILD.md
    └── app/src/main/
        ├── AndroidManifest.xml
        ├── java/...
        ├── res/...
        └── assets/
            └── android-bridge.js   ← einzige Datei die hier persistiert
```

## Build

```bash
cd build-android && bash build.sh
```

Output: `MarkdownEditor-v<VERSION>.apk` im selben Verzeichnis.

## Voraussetzungen

```bash
# System-Pakete (einmalig)
sudo apt-get install -y openjdk-21-jdk-headless unzip wget zip qemu-user-static
sudo dpkg --add-architecture amd64
sudo apt-get update && sudo apt-get install -y libc6:amd64 libstdc++6:amd64

# Android SDK (Pfad: ~/android-sdk)
sdkmanager "platforms;android-34" "build-tools;35.0.0"

# aapt2-Binary (einmalig)
mkdir -p ~/aapt2 && cd ~/aapt2
wget -q "https://dl.google.com/android/maven2/com/android/tools/build/aapt2/8.5.0-11315950/aapt2-8.5.0-11315950-linux.jar"
jar xf aapt2-8.5.0-11315950-linux.jar aapt2
```

## Workarounds (Warum kein Gradle?)

| Komponente | Fehler | Lösung |
|---|---|---|
| `aapt2` | Exec format error (x86_64-Binary auf ARM64) | `qemu-x86_64` mit `QEMU_LD_PREFIX=/usr` |
| `d8` (BT 34) | NPE Crash mit JDK 21 | Build-Tools **35** verwenden |
| Gradle Daemon | Scheitert an aapt2-Startup | Manuelle Pipeline in `build.sh` |

## Gotchas

- **Keine Brace-Expansion** (`{a,b,c}`) in `mkdir` – diese Shell unterstützt sie nicht.
- `zipalign` ist x86_64 (BT 35) – wird übersprungen. v2-Signing funktioniert ohne.
- Manifest braucht `package="..."`-Attribut (aapt2 8.5 akzeptiert kein namespace-only).
- Theme: natives `@android:style/Theme.NoTitleBar` (kein AppCompat).
- `minSdk 26` = Android 8.0+. WebView + SAF + DOM Storage sind ab dann stabil.
- `.lock`-Dateien vor Build entfernen (stören aapt2) – `build.sh` macht das automatisch.
