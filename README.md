<p align="center">
  <img src="assets/images/icon.png" alt="Ephemera App Icon" width="120" height="120" />
</p>

<h1 align="center">ephemera</h1>

<p align="center">
  An offline-first Android memory archive that transforms ordinary photographs into collectible digital tickets inspired by physical cinema stubs and thermal receipts.
</p>

<p align="center">
  <strong>Current Release:</strong> <code>v1.0.1</code> · <strong>Package:</strong> <code>com.accelvivas.ephemera</code>
</p>

---

## Download Android APK

Download the signed standalone Android APK from GitHub Releases (no Expo Go or computer required):

- **Release Page:** [github.com/accelvivas/ephemera/releases/tag/v1.0.1](https://github.com/accelvivas/ephemera/releases/tag/v1.0.1)
- **Direct APK Download:** [Ephemera-v1.0.1-android.apk](https://github.com/accelvivas/ephemera/releases/download/v1.0.1/Ephemera-v1.0.1-android.apk)
- **SHA-256 Checksum:** [Ephemera-v1.0.1-android.apk.sha256](https://github.com/accelvivas/ephemera/releases/download/v1.0.1/Ephemera-v1.0.1-android.apk.sha256)

> **Note:** If this repository is private, authorized GitHub access is required to download release assets.

### Android Installation Instructions

1. Download `Ephemera-v1.0.1-android.apk` from the release page above.
2. Open the downloaded file on your Android device (installs directly over `v1.0.0` without losing saved memories).
3. If Android prompts you, allow app installation from the trusted browser or file manager used to open the APK.
4. Complete the installation and launch **Ephemera**.

---

## Key Features

- **Four Collectible Templates:** Classic Stub, Thermal Receipt, Boarding Pass, and Polaroid Memory Stub — each with distinct physical paper styling, serrated or instant-film edges, barcodes/stamps, and custom reverse cards.
- **Camera & Photo Library Capture:** Built-in camera viewfinder with 4:3 print framing and gallery import.
- **Signature Tear-to-Seal Ritual:** Tactile perforation tearing gesture (with accessible hold/tap alternatives) to permanently seal a memory into your archive.
- **Local Archive & Adaptive Navigation:** Collapsible editorial header, title/location search, template filters, and Grid/Stack views.
- **Interactive Inspection & Editing:** 3D front/back ticket flipping, private reverse-side notes, metadata editing, and safe permanent deletion.
- **High-Resolution PNG Export:** Export front or reverse sides at 1080 px or 2160 px (transparent or dark canvas) to share or save to your device gallery.
- **Privacy & Security Controls:** Optional biometric/device-credential Application Lock, screen-capture and recent-app preview protection, and excluded Android Auto Backup / device-transfer rules.

---

## Offline-First Architecture & Privacy Notice

- **100% On-Device Storage:** All tickets, photographs, and private notes are stored locally in Expo SQLite and private app storage (`Paths.document/images/`). No Ephemera account, cloud backend, or telemetry is used.
- **Backup Exclusion:** Android automatic cloud backup and device-to-device transfer are disabled in standalone builds (`allowBackup="false"`) to prevent private memories from being uploaded unexpectedly. Uninstalling the app or clearing its data permanently deletes unexported memories.
- **Security Limitations:** Local SQLite records and stored photographs rely on Android OS app-sandbox isolation, device encryption, optional Application Lock, and backup exclusion; application-level SQLCipher/file encryption is not currently implemented.
- **Independent Exports:** PNG files saved to your gallery or shared externally become independent copies and are not removed if you later delete the memory inside Ephemera.

---

## Technology Stack

- **Framework:** React Native `0.88.1` with Expo SDK `58` & Expo Router
- **Language:** Strict TypeScript
- **Animations & Gestures:** React Native Reanimated `4`, React Native Gesture Handler, `react-native-svg`
- **Local Storage:** `expo-sqlite` (WAL mode) & `expo-file-system`
- **Security & Hardware:** `expo-local-authentication`, `expo-secure-store`, `expo-screen-capture`, `expo-crypto`, `expo-camera`, `expo-image-picker`, `expo-media-library`, `expo-sharing`, `react-native-view-shot`

---

## Local Development

### Requirements

- Node.js 22.13+, 24.3+, or 26+
- npm
- Expo Go (SDK 58) or an Android emulator / development build

### Setup & Run

```bash
npm install
npm start
```

Press `a` in the Expo terminal UI for Android, or run:

```bash
npm run android
```

### Verification Commands

```bash
npm run typecheck
npm run lint
npx expo-doctor
node scripts/verify-seal.cjs
```

### Documentation

- Architecture: [docs/architecture.md](docs/architecture.md)
- Security Audit & Remediation: [docs/security/EPHEMERA_SECURITY_AUDIT.md](docs/security/EPHEMERA_SECURITY_AUDIT.md), [docs/security/EPHEMERA_SECURITY_REMEDIATION.md](docs/security/EPHEMERA_SECURITY_REMEDIATION.md)
- Performance Optimization: [docs/performance/EPHEMERA_PERFORMANCE_OPTIMIZATION.md](docs/performance/EPHEMERA_PERFORMANCE_OPTIMIZATION.md)
- Release & Update Guide: [docs/release/FUTURE_RELEASES.md](docs/release/FUTURE_RELEASES.md)
