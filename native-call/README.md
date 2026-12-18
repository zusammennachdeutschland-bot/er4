# ER4 native call (Android, no WebView)

A small separate Android app whose only job is a real call: camera, microphone and
participants, plus screen sharing through Android's MediaProjection.

Why it exists: browsers and the WebView cannot capture the screen on Android
(`getDisplayMedia` is missing there), so screen sharing is impossible in the current
Capacitor build. This app is native, so MediaProjection works.

What it is not: it does not replace ER4. No students, schedule, worship, payments or
games, and no board. Those stay where they are.

## Flow

- `مكالمة جديدة` → `POST https://er4-push.er4-mgr.workers.dev/call/new` gives a room id and
  its host key, then `POST /livekit/token` trades the key for a LiveKit url + token.
  The app also opens the worker's websocket lobby as host and lets every guest in.
- `انضم بالكود` → websocket `/ws/<room>`, sends `{t:"hello", name}`, and joins as soon as
  the worker sends `{t:"livekit", url, token}`.
- Web guests use the same rooms through https://er4-ota.pages.dev/call.html#<code>, so a
  browser and this app meet in the same LiveKit room.

## Build

Toolchain: JDK 17, Android SDK with `platforms;android-35` and `build-tools;35.0.0`,
Gradle 8.11.1, AGP 8.7.2, Kotlin 1.9.25, LiveKit Android 2.18.2.

```
ER4_KEYSTORE_PATH=/workspace/secrets/er4-call.jks \
ER4_STORE_PASSWORD=… ER4_KEY_ALIAS=er4call ER4_KEY_PASSWORD=… \
gradle :app:assembleRelease
```

The release APK is split per ABI (`arm64-v8a`, `armeabi-v7a`) so each download stays
under the static host's 25 MB file limit.

Signing uses a keystore kept outside the repository at `/workspace/secrets/er4-call.jks`
with its passphrase in `/workspace/secrets/er4-call.pass`. Keep both: a lost keystore
means every future build is a new install instead of an update.

## Hosting

`er4-call-<version>-<abi>.apk` is published under `/call/` on the er4-ota Pages site,
with `SHA256SUMS.txt` next to it. The GitHub token in use cannot write to
`er4-releases` and cannot push workflow files, so CI publishing is not wired up yet.

## Package

`com.er4.call` — a separate application id, so it installs next to ER4.
