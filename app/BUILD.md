# ER4 Android source | 1.14.364 (version code 323)

The native project is in `android/`. It includes the Gradle wrapper, manifest, Java sources, Android resources and audio, Capacitor configuration, and the packaged web assets in `android/app/src/main/assets/public/`. The editable web sources are in `src/` and `public/`, with a lockfile, Vite configuration and build scripts. No signing keys, passwords, API keys, private account data, dependency caches or build outputs are shipped.

## Release checklist (do this with every release)

Two numbers in `android/app/build.gradle` and the first line of this file must match the version being
released, or the repository reads as an older release than the code it holds:

- `versionName` = the released version, e.g. `1.14.349`.
- `versionCode` = the patch number minus 41, e.g. `1.14.349` -> `308`, `1.14.350` -> `309`. It has to
  increase with every release the phone can install.
- The first line of this file: `# ER4 Android source | <versionName> (version code <versionCode>)`.

The web bundle's own version comes from `VITE_BUILD_ID` at build time, so a build can be newer than
these markers; that is exactly what this checklist prevents from being committed.

## Build locally

Use a UTF-8 locale (for example `export LANG=C.UTF-8 LC_ALL=C.UTF-8` on Linux) so Gradle can read the German filenames. Install Node.js 22.23.5 (or a compatible newer release), JDK 21, and Android SDK Platform 36 with Android Studio or command-line SDK tools. Set `JAVA_HOME` and `ANDROID_HOME` or let Android Studio create `android/local.properties` with your SDK path. From the project root run `npm ci`. Then run `cd android` and `./gradlew assembleDebug` (`gradlew.bat assembleDebug` on Windows). This builds using the bundled web assets and Android's normal debug signing key. The debug build cannot update an installed production-signed copy.

To rebuild after editing the web source, run these from the project root in a POSIX shell:

```sh
VITE_OTA=1 VITE_BUILD_ID=1.14.339 VITE_OTA_BASE=https://er4-ota.pages.dev npx vite build
npx cap copy android
```

`cap copy` copies all generated web assets; a fresh copy can be larger than the distributed APK. If building for independent distribution, point the updater at your own release feed instead. External integrations are not provisioned by this archive. If enabling Firebase for another project, supply its own `android/app/google-services.json` separately. Google sign-in needs OAuth registration that matches your Android application ID and signing certificate; you may also need to configure your own public OAuth client ID and consent settings. Do not store a client secret in the app.

## Sign a release

To update an existing production ER4 installation in place, keep application ID `dev.emadrashad.er4`, use a higher version code for a new release, and sign using the same original production signing certificate (the original keystore and matching private key, or an authorized signing service that holds them). A new key produces a different signature and will not update the installed production app. To distribute an independent build without that key, use a distinct application ID and your own release keystore.

Copy `android/keystore.properties.example` to a private, untracked `android/keystore.properties`, and fill in `storeFile` (keystore path), `storePassword`, `keyAlias`, and `keyPassword`. Then run `./gradlew assembleRelease` from `android/`. Without signing properties the Gradle release output is unsigned. If building the optional guest variant, its matching local file is `android/keystore.guest.properties`. Do not upload or send signing materials with this source archive.
