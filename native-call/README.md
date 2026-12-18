# ER4 native call (Android, no WebView)

A small, separate Android app whose only job is a real call: a LiveKit room with camera,
microphone and participant tiles, plus screen sharing through Android's MediaProjection.

Why it exists: browsers and the WebView cannot do screen capture on Android
(`getDisplayMedia` is not implemented there), so screen sharing is impossible in the
current Capacitor build. This app is native, so MediaProjection works.

What it is not: it does not replace ER4. It has no students, schedule, worship, payments
or games screens, and no board. Those stay where they are.

## Flow

1. The app asks for camera and microphone permission.
2. You paste the LiveKit server URL (`wss://er4-rb44glt0.livekit.cloud`) and a token.
   Tokens come from the ER4 Worker (the same one the web call page uses) and expire
   after two hours.
3. Joining publishes the camera and the microphone and shows the other participants.
4. "شارك الشاشة" asks Android for capture permission, starts the foreground service the
   platform requires for a media projection, and publishes the screen as a video track.

## Build

CI builds it on every push that touches this folder:
`.github/workflows/build-native-call.yml` → release `call-<run>` on
`zusammennachdeutschland-bot/er4-releases`, signed with the ER4 release key.

Locally: `gradle :app:assembleRelease` with `ER4_KEYSTORE_PATH`, `ER4_STORE_PASSWORD`,
`ER4_KEY_ALIAS`, `ER4_KEY_PASSWORD` in the environment.

## Package

`com.er4.call` — a separate application id, so it installs next to ER4 instead of
replacing it.
