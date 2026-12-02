# EPHEMERA — PHASE 12 ANDROID RELEASE REPORT

- **Date:** 2026-12-03
- **Repository:** https://github.com/accelvivas/ephemera
- **Expo Project:** `@accelvivas/ephemera` (`818b1d85-07c5-4345-830a-c9ef99dd5165`)

---

## A. Release Information

- **Application Name:** `Ephemera`
- **Version:** `1.0.0`
- **Android Version Code:** `1`
- **Android Package Identifier:** `com.accelvivas.ephemera`
- **Initial Build Commit SHA:** `a974288c391071d43da3243c606f5dc888a57933` (`release: prepare Ephemera v1.0.0 Android APK`)
- **Post-Inspection Manifest Fix:** Pending commit on `main` (removes `"cameraPermission": false` from `expo-image-picker` in `app.json` so `android.permission.CAMERA` is not stripped from `expo-camera`)
- **Git Tag:** Not yet pushed (held pending rebuild with `CAMERA` permission fix and on-device verification)
- **Build Profile:** `release-apk` (`distribution: "internal"`, `developmentClient: false`, `android.buildType: "apk"`)
- **EAS Build ID (Build #1):** `0adb0f14-f592-40e0-9ed1-42dfc6d67058`
  - Build URL: https://expo.dev/accounts/accelvivas/projects/ephemera/builds/0adb0f14-f592-40e0-9ed1-42dfc6d67058
- **Build #1 Status:** `FINISHED` (held from publication due to `android.permission.CAMERA` manifest block defect caught in Step 11 inspection)

---

## B. Application Icon

- **Original Source Asset:** `assets/images/Ephemera APPICON.png` (`1254 × 1254 px`, `Format24bppRgb`, solid background `#0E0D10`, preserved untouched)
- **Generated Release Assets:**
  - `assets/images/icon.png` — `1024 × 1024 px` PNG (proportional high-quality bicubic resize of `Ephemera APPICON.png`)
  - `assets/images/adaptive-icon.png` — `1024 × 1024 px` 32-bit ARGB transparent PNG (extracted warm archival cream `ephemera` letterforms scaled to `588 × 172 px` at `x=218, y=426`, centered inside Android's 66% adaptive-icon safe zone)
  - `assets/images/monochrome-icon.png` — `1024 × 1024 px` 32-bit ARGB transparent PNG (pure `#FFFFFF` wordmark silhouette in the identical `588 × 172 px` safe zone for Android 13+ themed icons)
- **Adaptive Icon Configuration (`app.json`):**
  - `foregroundImage`: `./assets/images/adaptive-icon.png`
  - `monochromeImage`: `./assets/images/monochrome-icon.png`
  - `backgroundColor`: `#0E0D10`
- **Native Splash Preserved:** `expo-splash-screen` retains `#0D0D0F` with `./assets/splash/splash-transparent.png` (pure solid color, no duplicate logo).
- **Launcher-Mask Verification:** Visually inspected all three generated 1024 × 1024 PNGs; physical Android launcher mask inspection is **Pending** on-device installation.

---

## C. APK Information (Build #1 — `0adb0f14-f592-40e0-9ed1-42dfc6d67058`)

- **Filename:** `Ephemera-v1.0.0-android.apk` (stored outside Git in scratch release directory)
- **File Size:** `129,081,345 bytes` (`123.1 MB`)
- **SHA-256 Checksum (`Ephemera-v1.0.0-android.apk.sha256`):**
  `1aecaef04bcd6aef902d9e3a8c0740c1796bbc02ea68cf096515f431196782c2`
- **Embedded JS Bundle:** `assets/index.android.bundle` (`3,879,652 bytes` / `3.70 MB` Hermes bytecode — standalone, zero Expo Go / Metro dependency)
- **Supported Android Versions:** `minSdkVersion: 24` (Android 7.0+) to `targetSdkVersion: 36` (Android 16)
- **Supported CPU Architectures (ABIs):** `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`
- **Signing Verification:**
  - Managed Android release keystore generated and stored securely on EAS Credentials (`accelvivas` account).
  - Verified APK Signing Block v2 (`0x7109871a`) present in binary alongside Dependency Info (`0x504b4453`) and Verity Padding (`0x42726577`). (Because `minSdkVersion >= 24`, Android Gradle Plugin signs with APK Signature Scheme v2 rather than legacy v1 JAR signatures.)
  - Zero secret/keystore files (`secretFileMatches: []`) inside APK.

---

## D. Security Verification (Compiled `AndroidManifest.xml`)

Inspected directly from the compiled binary `AndroidManifest.xml` inside `Ephemera-v1.0.0-android.apk`:

- **Release Debug Status:** `android:debuggable="false"` (**PASS**)
- **Cleartext Traffic:** `android:usesCleartextTraffic="false"` (**PASS**)
- **Backup Configuration (`EPH-SEC-001`):**
  - `android:allowBackup="false"` (**PASS**)
  - `android:fullBackupContent="@0x7f150001"` (**PASS**)
  - `android:dataExtractionRules="@0x7f150002"` (**PASS**)
- **Exported Components:** Only `com.accelvivas.ephemera.MainActivity` (launcher) and `androidx.profileinstaller.ProfileInstallReceiver` are exported. All 6 `ContentProvider`s (`FileSystemFileProvider`, `SharingFileProvider`, `ImagePickerFileProvider`, `CropFileProvider`, `MlKitInitProvider`, `InitializationProvider`) have `exported="false"`. (**PASS**)
- **Merged Permissions (Build #1):**
  - Present: `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `INTERNET`, `READ_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `READ_MEDIA_VISUAL_USER_SELECTED`, `SYSTEM_ALERT_WINDOW`, `USE_BIOMETRIC`, `USE_FINGERPRINT`, `VIBRATE`, `WRITE_EXTERNAL_STORAGE`, `DETECT_SCREEN_CAPTURE`, `ACCESS_NETWORK_STATE`, `com.accelvivas.ephemera.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`.
  - **Defect Caught in Build #1:** `android.permission.CAMERA` was missing because `expo-image-picker` had `"cameraPermission": false` in `app.json`, which injects `withBlockedPermissions(['android.permission.CAMERA'])` and overrides `expo-camera`. **Fixed in `app.json`** by removing `"cameraPermission": false` from `expo-image-picker` while keeping `"microphonePermission": false`.
- **Remaining Security Limitations (Honest Disclosure):**
  - Local SQLite database and permanent photographs are not application-level encrypted at rest (deferred; protected by OS sandbox, optional Application Lock, and backup exclusion).
  - `npm audit --omit=dev` reports 3 moderate transitive build-time advisories for `minimatch` under `expo -> @expo/fingerprint`; not bundled into the Android runtime.

---

## E. Functional Verification

### Passed Static & Automated Checks
- `npx tsc --noEmit` — **PASS** (0 errors)
- `npx expo lint` — **PASS** (0 errors, 0 warnings)
- `npx expo-doctor` — **PASS** (20/20 checks)
- `npx expo install --check` — **PASS** (Dependencies are up to date)
- `node scripts/verify-seal.cjs` — **PASS**
- Phase 11.4 responsive matrix & Phase 11.7 optimization suites — **PASS**
- Binary APK manifest, ABI, bundle, and v2 signing block inspection — **PASS** (with `CAMERA` defect caught & fixed in source)

### Passed Runtime / Emulator / Physical-Device Checks
- **None yet** — no physical Android device or emulator was attached in this environment (`adb` could not connect to a device).

### Failed Checks
- Build #1 compiled manifest check: `android.permission.CAMERA` was stripped by `expo-image-picker`'s `"cameraPermission": false` (fixed in `app.json`; requires one clean EAS rebuild before publishing `v1.0.0`).

### Pending Checks
1. Trigger Build #2 via EAS (`npx eas-cli@latest build --platform android --profile release-apk`) from the fixed commit on `main`.
2. Re-run `inspect-apk.mjs` on Build #2 to confirm `android.permission.CAMERA` is present and generate the final `Ephemera-v1.0.0-android.apk.sha256`.
3. Install Build #2 on a physical Android device and verify installation, launcher icon, solid `#0D0D0F` splash, Tear to Begin intro, Camera capture, Gallery import, Tear-to-Seal, offline relaunch, persistence, PNG export, and Application Lock.
4. Publish the verified APK + checksum to GitHub Releases (`v1.0.0`) via GitHub web UI or `gh release create` (note: `gh` CLI is not currently installed on this machine).

---

## F. GitHub Release

- **Repository URL:** https://github.com/accelvivas/ephemera
- **Target Release Version:** `v1.0.0`
- **Release Status:** **Not published yet** (blocked by Build #1 `CAMERA` permission fix requiring rebuild, physical-device verification, and `gh` CLI not being installed locally)
- **Planned Release URL:** https://github.com/accelvivas/ephemera/releases/tag/v1.0.0
- **Planned APK Download URL:** https://github.com/accelvivas/ephemera/releases/download/v1.0.0/Ephemera-v1.0.0-android.apk
- **Planned Checksum URL:** https://github.com/accelvivas/ephemera/releases/download/v1.0.0/Ephemera-v1.0.0-android.apk.sha256

---

## G. Files Created / Modified in Phase 12

- `assets/images/icon.png` *(new — 1024 × 1024 standard icon)*
- `assets/images/adaptive-icon.png` *(new — 1024 × 1024 transparent safe-zone adaptive foreground)*
- `assets/images/monochrome-icon.png` *(new — 1024 × 1024 transparent monochrome themed icon)*
- `app.json` *(updated — display name, package `com.accelvivas.ephemera`, `versionCode: 1`, icons, EAS `projectId`, and `CAMERA` permission fix)*
- `eas.json` *(new — `development`, `preview`, `release-apk`, `production` build profiles)*
- `.gitignore` *(updated — blocks `*.apk`, `*.aab`, `*.apk.sha256`, `*.keystore`, `credentials.json`)*
- `RELEASE_NOTES.md` *(new — v1.0.0 release notes)*
- `README.md` *(updated — icon, features, APK download & install guide, privacy notice, tech stack)*
- `docs/release/FUTURE_RELEASES.md` *(new — repeatable release & signing-key retention guide)*
- `docs/release/EPHEMERA_RELEASE_REPORT.md` *(new — this report)*

---

## H. Remaining Limitations

1. **Rebuild Required for `CAMERA` Permission:** Build #1 (`0adb0f14-f592-40e0-9ed1-42dfc6d67058`) is a valid signed standalone APK, but lacks `android.permission.CAMERA` due to `expo-image-picker`'s config plugin blocking it. The fix is committed in `app.json` and ready for Build #2 upon user authorization.
2. **GitHub CLI (`gh`) Not Installed:** `gh` is not installed on PATH in this environment; creating the GitHub Release requires installing `gh` + `gh auth login` or uploading the final Build #2 APK and `.sha256` file on GitHub's Releases page.
3. **No Physical Device Attached:** Standalone Android runtime verification (Section E) must be performed on an Android device before publishing `v1.0.0` as latest.

---

## I. Final Release Status

**Blocked by a manifest permission issue caught during APK inspection (fixed in source; awaiting authorization to run Build #2 on EAS, physical-device verification, and GitHub Release upload).**
