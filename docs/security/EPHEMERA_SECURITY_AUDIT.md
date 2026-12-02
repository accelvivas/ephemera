# Ephemera — Comprehensive Mobile Application Security Audit (Phase 11.5)

**Audit Date:** 2026-12-02  
**Target Application:** Ephemera (`ephemera`, v1.0.0)  
**Framework / SDK:** React Native `0.88.1` · Expo SDK `~58.1.0` (Managed Workflow / CNG) · Strict TypeScript `~6.0.3`  
**Primary Platform:** Android (Secondary: iOS)  
**Reviewed Git Commit:** `7a46e91` (`feat(ticket): implement classic ticket component and related functionalities`) + uncommitted Phase 06–11.4 working tree  
**Assessment Type:** Evidence-based static source, configuration, dependency, and architectural security audit (no application code modified)

---

## A. Executive Summary

Ephemera demonstrates **strong foundational engineering** for an offline-first personal memory application in the areas of **SQL injection prevention, transactional serial-number integrity, filesystem path-traversal/ownership validation, permission minimization, zero network telemetry, and sensitive-log suppression**.

However, because Ephemera stores sensitive personal photographs, private reverse-side notes (`back_note`), and location names locally on-device, the audit identified **0 Critical**, **0 High**, **3 Medium**, **4 Low**, and **1 Informational** findings, along with **pending runtime/binary verification** items that require a standalone Android development or preview APK.

### Severity Summary

| Severity | Confirmed | Pending verification |
|---|---:|---:|
| Critical | 0 | 0 |
| High | 0 | 0 |
| Medium | 3 | 0 |
| Low | 4 | 0 |
| Informational | 1 | 1 |

### Findings Overview

| Finding ID | Vulnerability | Severity | Status | Affected component | Recommended action |
|---|---|---|---|---|---|
| `EPH-SEC-001` | Android Auto Backup & D2D transfer enabled by default | Medium | Configuration weakness | `app.json` | Disable `allowBackup` (or exclude `ephemera.db` and `images/`) via Expo config plugin in Phase 11.6 |
| `EPH-SEC-002` | Unencrypted local SQLite database & private photographs | Medium | Privacy concern | `src/database/provider.tsx`, `src/services/imageStorage.ts` | Document sandbox/FBE model or evaluate SQLCipher + EncryptedFile/AES-GCM with Android Keystore |
| `EPH-SEC-003` | No app lock, app-switcher privacy mask, or sensitive-screen capture option | Medium | Privacy concern | `src/app/_layout.tsx`, `src/app/stub/[id].tsx` | Add optional biometric/PIN lock (`expo-local-authentication`) and `FLAG_SECURE` / switcher blur on sensitive views |
| `EPH-SEC-004` | Unbounded `back_note` / `location_name` in SQLite & OS geocoder call | Low | Security enhancement opportunity | `src/database/migrations.ts`, `src/services/locationStamp.ts` | Add SQLite `CHECK` length bounds (`<= 280` / `<= 100`) and disclose OS geocoder behavior |
| `EPH-SEC-005` | Reverse-side PNG exports & thermal derivatives persist in `Paths.cache` until close/restart | Low | Privacy concern | `src/services/ticketExportStorage.ts`, `src/services/archivePhoto.ts` | Purge reverse-side export cache immediately after share/save completion or modal dismiss |
| `EPH-SEC-006` | Non-CSPRNG `Math.random()` fallback in UUID helper | Low | Security enhancement opportunity | `src/database/ticketRepository.ts` | Remove `Math.random()` fallback and fail closed or use `expo-crypto` if `crypto.getRandomValues` is absent |
| `EPH-SEC-007` | Transitive `minimatch` advisories (`GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`) | Low | Potential vulnerability (build-time only) | `expo` → `@expo/fingerprint` → `minimatch` | Update `expo` when an official SDK 58 patch bumps `@expo/fingerprint`; do not force-downgrade |
| `EPH-SEC-008` | Missing `android.package`, `eas.json`, and standalone APK manifest verification | Informational | Pending verification | `app.json`, Phase 12 build | Define `android.package`, inspect merged `AndroidManifest.xml`, and verify `debuggable=false` in Phase 12 |

---

## B. Audit Scope

- **Inspected Source Files:** Full `src/` tree (`src/app/*`, `src/components/*`, `src/database/*`, `src/services/*`, `src/features/*`, `src/hooks/*`, `src/navigation/*`, `src/types/*`, `src/utils/*`, `src/theme/*`).
- **Inspected Configurations:** `package.json`, `package-lock.json`, `app.json`, `tsconfig.json`, `eslint.config.js`, `.gitignore`.
- **Automated Scans Executed (Read-Only):**
  - `Select-String` scans for logging, network APIs, dynamic code execution, and raw SQL `execAsync`.
  - `git ls-files` and filesystem checks for `.env*`, keystores, `.pem`, `.db`, or personal media.
  - `npm audit --omit=dev --json` and `npm audit --json`.
  - Existing verification suites: `scripts/verify-seal.cjs`, `verify-phase05.mjs`, `verify-phase09.mjs`, `verify-phase10.mjs`, `verify-phase11-4.mjs`.
- **Out of Scope / Unavailable in Environment:** Live physical Android device, Android emulator, and compiled standalone `.apk`/`.aab` binary (no `android/` or `ios/` directories exist because the project uses Expo CNG).

---

## C. Methodology

1. **Architecture & Data-Flow Mapping:** Traced all entry points (camera, gallery, location, text inputs, deep-link route params) to destinations (cache drafts, `Paths.document/images/`, `ephemera.db`, thermal cache, export cache, OS share sheet, MediaStore gallery).
2. **Threat Modeling (STRIDE):** Evaluated realistic threats for an offline personal-memory app (unlocked-device access, co-installed apps, crafted intents, Android backups, debugging/ADB, supply-chain dependencies, and repository hygiene).
3. **OWASP MASVS / MASTG Assessment:** Assessed applicable controls across all 8 MASVS domains (`STORAGE`, `CRYPTO`, `AUTH`, `NETWORK`, `PLATFORM`, `CODE`, `RESILIENCE`, `PRIVACY`).
4. **Manual Code & SQL/FS Audit:** Verified every SQL statement, transaction boundary, filesystem path validator, and error/log handler line-by-line.
5. **Supply-Chain & Static Analysis:** Audited direct and transitive dependencies via `npm audit` and verified reachability in Ephemera's runtime.

---

## D. Application Architecture & Data Flows

### Sensitive Data Inventory & Storage Locations
- **Structured Metadata (`ephemera.db` in SQLite app-private directory):** `stubs` (`id`, `serial_number`, `title`, `caption`, `back_note`, `template_type`, `image_uri`, `location_name`, `moment_at`, `created_at`, `validated_at`) and `serial_sequences`.
- **Permanent Photographs (`Paths.document/images/<ticketId>.<ext>`):** Copied on Tear-to-Seal from prepared cache drafts; referenced by relative `images/<id>.<ext>`.
- **Durability Intent Markers (`Paths.document/seal-intents/` & `delete-intents/`):** Crash-recovery markers reconciled on startup.
- **Temporary Drafts (`Paths.cache/ephemera-drafts/draft-*.<ext>`):** Ephemeral camera/gallery selections prior to sealing.
- **Thermal Derivatives (`Paths.cache/ephemera-thermal-thumbnails-v1/`):** 800px downsampled JPEGs for Thermal Receipt rendering.
- **Exported PNGs (`Paths.cache/exports/ephemera-<serial>-<side>-*.png`):** High-resolution (`1080px` / `2160px`) captures for preview, native sharing, and explicit user-initiated gallery saving.

### Trust Boundaries
1. **External Media → App Cache (`photoPreparation.ts`, `photoPicker.ts`):** Validates image type (`['images']`), `exif: false`, decodable dimensions (`>= 16px`), and supported extensions before copying into `Paths.cache/ephemera-drafts/`.
2. **Draft → Permanent Archive (`ticketPersistence.ts`):** Requires `isPreparedDraftImage`, `verifyPhotoReadable`, `saveTicketImage` with `seal-intents/` marker, and atomic `SQLite` transaction (`createTicket` + `allocateNextSerialInTransaction`).
3. **App Private Storage → Public Gallery / External Apps (`ticketExportActions.ts`):** Occurs **only** on explicit user tap (`Save to Gallery` or `Share`), with an explicit confirmation alert when exporting the Reverse side.
4. **Expo Router Deep Links (`stub/[id].tsx`, `stub/edit/[id].tsx`, `seal.tsx`):** Guarded by `getValidTicketId` (`^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$`) and draft validation (`validateTicketDraft`).

---

## E. Security Controls Inventory

| Security Control | Status | Supporting Evidence | Recommendation |
|---|---|---|---|
| Parameterized SQL | **Implemented** | All queries in `ticketRepository.ts` & `serialRepository.ts` use `?` bindings; `LIKE` wildcards escaped; allowlisted sort/filter | Maintain |
| Database constraints | **Partially implemented** | `CHECK` constraints on `serial_number`, `title`, `caption`, `template_type`, timestamps; `back_note` & `location_name` lack SQLite `CHECK` length caps | Add `CHECK` length limits for `back_note` and `location_name` |
| Transactional serial allocation | **Implemented** | `allocateNextSerialInTransaction` inside `withExclusiveTransactionAsync` (`serialRepository.ts`) | Maintain |
| Duplicate-save prevention | **Implemented** | `inFlightTicketSaves` map, `seal.tsx` `snapshot` + phase lock, `stubs.id` PK, `serial_number` UNIQUE | Maintain |
| Database encryption | **Not implemented** | Standard `expo-sqlite` (`provider.tsx`); protected only by OS sandbox & device FBE | Evaluate SQLCipher if unlocked-device/root threat is in scope |
| Photograph encryption | **Not implemented** | Plaintext files in `Paths.document/images/` (`imageStorage.ts`) | Evaluate AES-GCM file encryption paired with DB encryption |
| Secure key storage | **Not applicable** | No encryption keys currently used | Use `expo-secure-store` / Android Keystore if encryption is added |
| Biometric / PIN authentication | **Not implemented** | No `expo-local-authentication` or PIN screen | Add optional app lock in Phase 11.6 |
| Automatic application relocking | **Not implemented** | No app lock present | Tie to app lock on `AppState` background |
| Screenshot protection | **Not implemented** | No `expo-screen-capture` / `FLAG_SECURE` | Consider optional `FLAG_SECURE` on `Private Note` reader/editor |
| App-switcher protection | **Not implemented** | Sensitive views remain visible in recent-apps thumbnail | Add privacy blur/overlay on `AppState !== 'active'` |
| Android backup protection | **Not implemented** | `android.allowBackup` not disabled in `app.json` | Set `allowBackup: false` (or exclude DB/images) via config plugin |
| Permission minimization | **Implemented** | `microphonePermission: false`, `photosPermission: false` (MediaLibrary), `isAndroidBackgroundLocationEnabled: false`, `exif: false` | Maintain |
| Filesystem ownership validation | **Implemented** | `SAFE_IMAGE_REF_PATTERN`, `isAppOwnedDraftUri`, `isAppOwnedExportUri` (`imageStorage.ts`, `ticketExportStorage.ts`) | Maintain |
| Temporary-file cleanup | **Partially implemented** | Startup cleanup (`cleanupStaleExportFiles`), modal close cleanup, deletion cache cleanup; reverse PNGs remain if app force-killed mid-export | Purge reverse exports immediately after share/save or backgrounding |
| Export privacy | **Implemented** | Separate `TicketExportSurface` per side; explicit Alert warning before exporting Reverse side (`ticket-export-modal.tsx:184-191`) | Maintain |
| Deep-link validation | **Implemented** | `getValidTicketId` regex check (`route-params.ts`); `seal.tsx` shows `UnavailableState` if draft invalid | Maintain |
| Sensitive-log protection | **Implemented** | Single `__DEV__`-gated `console.error` in `errors.ts:77` logging only error code/name/message | Maintain |
| Dependency vulnerability mgmt | **Partially implemented** | `expo-doctor` 20/20 pass; `npm audit` shows 3 moderate build-time `minimatch` entries via `@expo/fingerprint` | Track Expo SDK 58 patch releases |
| Secret protection | **Implemented** | Zero `.env`, keystores, `.pem`, or hardcoded secrets in repo; `.gitignore` excludes `*.jks`, `*.keystore`, `.env*.local` | Maintain |
| Release-build security | **Not verified** | No `eas.json` or standalone APK built yet | Verify `android:debuggable=false` and merged manifest in Phase 12 |
| Offline privacy | **Implemented** | Zero `fetch`/network libraries; fonts & intro vectors bundled locally; location falls back gracefully offline | Maintain |
| Error handling | **Implemented** | `EphemeraStorageError` + `getUserFacingStorageMessage` + `DatabaseErrorBoundary` never expose raw SQL/paths | Maintain |
| Interrupted-operation recovery | **Implemented** | `seal-intents/` & `delete-intents/` reconciled on startup; `recoverPendingGalleryPhoto` on Android Activity kill | Maintain |

---

## F. OWASP MASVS Assessment

- **MASVS-STORAGE:**
  - `MASVS-STORAGE-1` (Secure Storage): **Partial** — Files are isolated in app-private `Paths.document` / `Paths.cache` with strict ownership checks, but neither `ephemera.db` nor `images/` are encrypted at rest beyond OS FBE.
  - `MASVS-STORAGE-2` (Prevent Data Leakage): **Fail (Config)** — Android Auto Backup is not explicitly disabled in `app.json`; app-switcher thumbnails are not obscured; `__DEV__`-gated logging passes.
- **MASVS-CRYPTO:**
  - `MASVS-CRYPTO-1` / `MASVS-CRYPTO-2`: **Not applicable** (no custom or weak cryptography implemented; `Math.random()` fallback in `generateTicketUuid` noted in `EPH-SEC-006`).
- **MASVS-AUTH:**
  - `MASVS-AUTH-1` / `MASVS-AUTH-2`: **Not implemented** (no local app lock/biometric gate; anyone holding an unlocked device can view/edit/delete/export memories).
- **MASVS-NETWORK:**
  - `MASVS-NETWORK-1` / `MASVS-NETWORK-2`: **Pass (Offline-First)** — Zero app-initiated HTTP/HTTPS/WebSocket traffic (`Location.reverseGeocodeAsync` delegates to OS Geocoder when online).
- **MASVS-PLATFORM:**
  - `MASVS-PLATFORM-1` (Permissions & IPC): **Pass (Source)** — Minimal permissions declared in `app.json`; final merged `AndroidManifest.xml` **Not verified** until standalone build.
  - `MASVS-PLATFORM-2` (WebViews): **Not applicable** — No `WebView` components exist.
  - `MASVS-PLATFORM-3` (UI / Screenshots): **Partial** — No screen-capture or recent-apps privacy protection on private notes.
- **MASVS-CODE:**
  - `MASVS-CODE-1`–`4`: **Pass** — Strict TypeScript, parameterized SQL, strict path regexes, and clean error boundaries (`minimatch` build-time advisory tracked under `EPH-SEC-007`).
- **MASVS-RESILIENCE:**
  - `MASVS-RESILIENCE-1`–`4`: **Not verified / Low priority for threat model** — Standalone release binary not yet generated to verify `debuggable=false` and Hermes bytecode bundling.
- **MASVS-PRIVACY:**
  - `MASVS-PRIVACY-1`–`4`: **Pass (with `EPH-SEC-001` caveat)** — Zero analytics/telemetry, `exif: false` on camera/gallery acquisition, raw GPS coordinates never stored or logged, explicit user confirmation for Reverse PNG export.

---

## G. Confirmed & Potential Vulnerabilities (Detailed Findings)

### `EPH-SEC-001` — Android Auto Backup & Device Transfer Enabled by Default
- **Severity:** Medium · **Status:** Configuration weakness · **Confidence:** High
- **MASVS / CWE:** `MASVS-STORAGE-2` · `CWE-530` (Exposure of Backup File to an Unauthorized Control Sphere)
- **Affected Component:** `app.json` (`expo.android`, lines 11–13)
- **Technical Description:** `app.json` does not set `allowBackup: false` or configure `android:fullBackupContent` / `android:dataExtractionRules`. By Android default, `android:allowBackup="true"`, allowing Google Drive Auto Backup and USB/D2D transfers to copy `ephemera.db` and `Paths.document/images/` off the device.
- **Attack Preconditions:** User has Android cloud backup enabled or an attacker gains access to device backup / D2D transfer.
- **Security Impact:** Confidentiality & Privacy — private notes, titles, locations, and personal photographs may leave the device unencrypted despite Ephemera's offline-only promise.
- **Recommended Remediation:** Add a persistent Expo config plugin in Phase 11.6 setting `android:allowBackup="false"` and `dataExtractionRules` exclusions (and clearly document in UI/docs that uninstalling or losing the device permanently removes local memories unless exported).

### `EPH-SEC-002` — Unencrypted Local SQLite Database & Private Photographs
- **Severity:** Medium · **Status:** Privacy concern · **Confidence:** High
- **MASVS / CWE:** `MASVS-STORAGE-1` · `CWE-312` (Cleartext Storage of Sensitive Information)
- **Affected Component:** `src/database/provider.tsx:94`, `src/services/imageStorage.ts:244-318`
- **Technical Description:** `ephemera.db` and `Paths.document/images/*` are stored as plaintext files inside app-private internal storage, relying on Android app sandboxing and device-level File-Based Encryption (FBE) rather than application-managed encryption.
- **Attack Preconditions:** Rooted device, ADB backup/shell on debuggable build, or physical forensic extraction on an unlocked/compromised OS.
- **Security Impact:** Confidentiality — all titles, captions, private `back_note` entries, locations, and photos are readable directly from SQLite/filesystem.
- **Recommended Remediation:** Evaluate whether SQLCipher + AES-GCM encrypted image storage (keyed via `expo-secure-store` / Android Keystore) is warranted vs. key-loss recovery trade-offs.

### `EPH-SEC-003` — Absence of App Lock, App-Switcher Privacy Overlay & Note Screen-Capture Option
- **Severity:** Medium · **Status:** Privacy concern · **Confidence:** High
- **MASVS / CWE:** `MASVS-AUTH-1`, `MASVS-PLATFORM-3` · `CWE-287`, `CWE-200`
- **Affected Component:** `src/app/_layout.tsx`, `src/app/stub/[id].tsx`, `src/app/stub/edit/[id].tsx`
- **Technical Description:** Anyone handed an unlocked phone can open Ephemera, browse all memories, read private `backNote`s, delete records, or export PNGs. Backgrounding the app leaves sensitive photos/notes visible in Android's recent-apps switcher.
- **Attack Preconditions:** Physical access to an already-unlocked device or shoulder-surfing / recent-apps inspection.
- **Security Impact:** Confidentiality & Availability (destructive deletion on unlocked device).
- **Recommended Remediation:** Add an opt-in biometric/PIN lock (`expo-local-authentication`) with background relocking, an `AppState` privacy curtain when inactive, and optional `FLAG_SECURE` (`expo-screen-capture`) for the `Private Note` reader (preserving `captureRef` for intentional PNG export).

### `EPH-SEC-004` — Unbounded `back_note` / `location_name` in SQLite & OS Geocoder External Lookup
- **Severity:** Low · **Status:** Security enhancement opportunity · **Confidence:** High
- **MASVS / CWE:** `MASVS-CODE-4`, `MASVS-PRIVACY-1` · `CWE-20`, `CWE-359`
- **Affected Component:** `src/database/migrations.ts:17,20`, `src/services/locationStamp.ts:127-133`
- **Technical Description:** `stubs.back_note` and `stubs.location_name` lack SQLite `CHECK (length(...) <= ...)` constraints (enforced only in UI `TextField`s). Separately, `Location.reverseGeocodeAsync` invokes Android's OS Geocoder (Google Play Services), which performs an external network lookup when online.
- **Recommended Remediation:** Add SQLite `CHECK` length caps (`back_note <= 280`, `location_name <= 100`) in a non-destructive migration or repository guard, and note in privacy copy that automatic location lookup uses device geocoding services when online.

### `EPH-SEC-005` — Reverse-Side PNG Exports & Thermal Caches Persist in `Paths.cache` Until Close/Restart
- **Severity:** Low · **Status:** Privacy concern · **Confidence:** High
- **MASVS / CWE:** `MASVS-STORAGE-2` · `CWE-459` (Incomplete Cleanup)
- **Affected Component:** `src/services/ticketExportStorage.ts:117-193`, `src/services/archivePhoto.ts:32-36`
- **Technical Description:** Exported PNGs (including reverse-side PNGs containing private `back_note` text) remain in `Paths.cache/exports/` until the export modal closes or the next cold launch (`cleanupStaleExportFiles`). If the app is swiped closed while an export preview is open, the PNG remains in cache until the next launch.
- **Recommended Remediation:** Clean up `Paths.cache/exports/` on `AppState` backgrounding (when not actively sharing) and keep reverse-side export retention minimal.

### `EPH-SEC-006` — Non-CSPRNG `Math.random()` Fallback in `generateTicketUuid()`
- **Severity:** Low · **Status:** Security enhancement opportunity · **Confidence:** Medium
- **MASVS / CWE:** `MASVS-CRYPTO-2` · `CWE-338`
- **Affected Component:** `src/database/ticketRepository.ts:61-81`
- **Technical Description:** If `globalThis.crypto.randomUUID` and `globalThis.crypto.getRandomValues` are both missing, `generateTicketUuid()` falls back to `Math.random()`. On Hermes/Android `crypto.getRandomValues` is present, so the fallback is dormant, but non-CSPRNG fallbacks should be avoided.
- **Recommended Remediation:** Use `expo-crypto` (`Crypto.randomUUID()`) or throw rather than falling back to `Math.random()`.

### `EPH-SEC-007` — Transitive `minimatch` Moderate Advisories (`GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`)
- **Severity:** Low · **Status:** Potential vulnerability (build-time only) · **Confidence:** High
- **MASVS / CWE:** `MASVS-CODE-2` · `CWE-405`, `CWE-116`
- **Affected Component:** `expo` (`~58.1.0`) → `@expo/fingerprint` → `minimatch` (`7.0.0 - 11.0.7`)
- **Technical Description:** `npm audit --omit=dev --json` flagged 3 moderate entries rooted in `minimatch` inside `@expo/fingerprint`. Because `@expo/fingerprint` runs in Expo CLI/build tooling rather than processing untrusted runtime inputs inside Ephemera's Android app, runtime exploitability is negligible. `npm audit fix` suggests a breaking downgrade to `expo@52.0.49` — **do not run**.
- **Recommended Remediation:** Update `expo` cleanly when an SDK 58 patch updates `@expo/fingerprint`.

### `EPH-SEC-008` — Missing `android.package`, `eas.json`, and Merged Manifest / APK Verification
- **Severity:** Informational · **Status:** Pending verification · **Confidence:** High
- **MASVS:** `MASVS-RESILIENCE`, `MASVS-PLATFORM-1`
- **Affected Component:** `app.json`
- **Technical Description:** `app.json` does not yet define `android.package` or `eas.json` profiles, and no standalone APK/AAB exists to inspect the merged `AndroidManifest.xml`, `android:debuggable`, or `FileProvider` `<paths>`.
- **Recommended Remediation:** Configure `android.package` and `eas.json` and inspect the merged manifest + APK in Phase 12.

---

## I. Dependency Vulnerability Report
Executed `npm.cmd audit --omit=dev --json` and `npm.cmd audit --json` (read-only):
- **Total dependencies:** 849 (`547` prod, `258` dev, `44` optional)
- **Critical / High:** **0**
- **Moderate:** **3** (`minimatch` `7.0.0 - 11.0.7` via `@expo/fingerprint` → `expo`; advisories `GHSA-g3hv-75wg-m249` [CWE-405] and `GHSA-c859-jr93-m5j4` [CWE-116, CVSS 5.4 `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N`]). Build-time Expo tooling only; not reachable from Ephemera app runtime.

---

## J–L. Privacy, Native Android & Data Integrity Summary
- **Privacy:** Camera & gallery capture set `exif: false` (`camera.tsx:138`, `photoPicker.ts:43`), stripping GPS/device EXIF metadata before draft storage. `stampCurrentLocation` never persists or logs raw lat/lon coordinates (`locationStamp.ts`). Users are explicitly warned before exporting Reverse PNGs (`ticket-export-modal.tsx:184-191`), and gallery saves require explicit user action. Deletion warns that external gallery/shared copies are not removed.
- **Native Android:** Permissions in `app.json` follow least privilege (`microphonePermission: false`, `recordAudioAndroid: false`, `isAndroidBackgroundLocationEnabled: false`, `photosPermission: false` for MediaLibrary write-only). Final merged manifest requires a standalone build (`EPH-SEC-008`).
- **Data Integrity:** `saveValidatedTicket` (`ticketPersistence.ts`) enforces `isPreparedDraftImage`, `verifyPhotoReadable`, `seal-intents/` durability, `runExclusiveWriteTransaction`, monotonic `serial_sequences`, `stubs` constraints, and immutable identity fields during `updateTicket`. Deletion runs DB-first inside a transaction, checks `isImageStillReferenced`, and reconciles `delete-intents/` on restart.

---

## M. Prioritized Remediation Roadmap (For Phase 11.6)
- **Priority 0 (Immediate):** None (0 Critical findings).
- **Priority 1 (High):** None (0 High findings).
- **Priority 2 (Security Hardening — Medium Findings):**
  1. `EPH-SEC-001`: Configure `android:allowBackup="false"` and `dataExtractionRules` exclusions via Expo config plugin in `app.json` (Low complexity, requires native rebuild; trade-off: uninstall/device loss erases local memories).
  2. `EPH-SEC-003`: Add opt-in biometric/PIN app lock (`expo-local-authentication`) + `AppState` recent-apps privacy curtain + optional `FLAG_SECURE` on `Private Note` reader (Medium complexity; verify `captureRef` export still works when `FLAG_SECURE` is off on Export modal).
  3. `EPH-SEC-002`: Decide whether to add SQLCipher + AES-GCM image encryption (High complexity, requires key-management & non-destructive migration of existing plaintext records, plus clear key-loss documentation).
- **Priority 3 (Optional Enhancements — Low / Informational):**
  4. `EPH-SEC-004`, `EPH-SEC-005`, `EPH-SEC-006`: Add SQLite `CHECK` length caps on `back_note`/`location_name`, clean reverse export cache on backgrounding, remove `Math.random()` UUID fallback.
  5. `EPH-SEC-007` & `EPH-SEC-008`: Upgrade Expo SDK 58 patch when `@expo/fingerprint` updates `minimatch`; define `android.package` and verify merged manifest in Phase 12.

---

## N. Pending Verification
- Standalone Android APK/AAB build inspection (merged `AndroidManifest.xml`, `android:debuggable=false`, `FileProvider` paths, `android:allowBackup`).
- Physical Android runtime verification of `AppState` recent-apps preview, screenshot behavior, scoped-storage gallery saving, and interrupted-operation recovery.

---

## O. Final Security Readiness Recommendation

**CONDITIONAL — No confirmed Critical or High vulnerabilities, but significant verification remains incomplete.**

Ephemera's SQLite integrity, filesystem ownership boundaries, permission minimization, and offline-first isolation are well-implemented. Before public release, address `EPH-SEC-001` (Android backup exclusion), `EPH-SEC-003` (app-switcher privacy curtain & optional app lock), and complete standalone APK manifest verification in Phase 12.
