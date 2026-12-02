# Ephemera v1.0.0 — Initial Android Release

Ephemera is an offline-first personal memory archive that transforms ordinary photographs into collectible digital tickets inspired by physical cinema stubs and thermal receipts.

## Core Features

- **Two Collectible Templates:** Classic Stub (archival cardstock) and Thermal Receipt (monochrome thermal paper).
- **Camera & Gallery Capture:** Built-in camera viewfinder with 4:3 framing guide and photo library import.
- **Print Studio Customizer:** Customize titles, captions, dates/times, manual or automatic place-name stamps, and private reverse-side notes.
- **Signature Opening & Tear-to-Seal:** Pure-color native splash flowing into the Tear to Begin intro animation and tactile perforation tear-to-seal archiving.
- **Permanent Local Archive:** Local SQLite database with permanent sequential serial numbers, validation timestamps, title/location search, template filters, Grid and Stack views, and adaptive collapsible navigation.
- **Interactive Ticket Inspection:** Smooth 3D front/back ticket flipping, private back notes, metadata editing, and safe permanent deletion.
- **High-Resolution PNG Export:** Export front or reverse sides at 1080 px or 2160 px with transparent or dark opaque mat backgrounds, native sharing, and gallery saving.
- **Responsive & Accessible Layouts:** Adapts across compact phones, standard/large phones, tablets, split-screen windows, system font scaling, and reduced-motion preferences.
- **Privacy & Security Controls:** Optional biometric/device-credential Application Lock, screen-capture and recent-app preview protection, excluded Android Auto Backup / device-to-device transfer rules, cryptographic UUIDs, and automatic cleanup of sensitive reverse-side export caches.

## Installation Instructions (Android)

1. Download `Ephemera-v1.0.0-android.apk` (and optionally `Ephemera-v1.0.0-android.apk.sha256` to verify integrity) from the release assets below.
2. Open the downloaded APK on a compatible Android device.
3. If prompted by Android, allow installing unknown apps for the browser or file manager used to open the APK.
4. Tap **Install** and then open **Ephemera**.

## Privacy & Local Storage Notice

- Ephemera stores all memories, photographs, and private notes locally on your device. No Ephemera account or cloud synchronization is used.
- Local SQLite records and saved photographs are protected by OS sandboxing, optional Application Lock, and excluded Android cloud backups, but are **not** currently application-level encrypted at rest.
- Uninstalling Ephemera, clearing app data, or losing the device will permanently erase memories that have not been exported.
- PNG images deliberately exported to your gallery or shared with other apps become independent copies outside Ephemera.
