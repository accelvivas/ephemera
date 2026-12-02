# Ephemera — Security Remediation & Privacy Hardening Report (Phase 11.6)

**Remediation Date:** 2026-12-02  
**Baseline Audit:** [EPHEMERA_SECURITY_AUDIT.md](./EPHEMERA_SECURITY_AUDIT.md) (Phase 11.5 — preserved unchanged as historical evidence)  
**Framework / SDK:** React Native `0.88.1` · Expo SDK `~58.1.0` · Strict TypeScript `~6.0.3`  
**Primary Platform:** Android (Secondary: iOS)

---

## 1. Required Findings Table

| Finding ID | Original severity | Remediation | Verification evidence | Final status |
|---|---|---|---|---|
| `EPH-SEC-001` | Medium | Created persistent Expo config plugin `plugins/withEphemeraBackupRules.js` registered in `app.json` setting `android:allowBackup="false"`, `android:fullBackupContent="@xml/ephemera_backup_rules"`, and `android:dataExtractionRules="@xml/ephemera_data_extraction_rules"` (excluding `database`, `file/images`, `file/seal-intents`, `file/delete-intents`, `sharedpref` from cloud backup and D2D transfer). Added clear data-loss disclosure in Security & Privacy settings. | Plugin load check, `expo-doctor` (20/20), `tsc --noEmit`, `expo lint`. Merged `AndroidManifest.xml` / device backup behavior pending Phase 12 native build. | **Implemented — native verification pending** |
| `EPH-SEC-002` | Medium | Evaluated SQLCipher + Keystore-backed AES-GCM photograph encryption vs. Android app sandboxing/FBE (see Section 9). No premature/irreversible encryption migration performed in Phase 11.6. | Architecture assessment completed; zero existing records or photos altered. | **Accepted residual risk** (deferred to dedicated future phase if higher threat model adopted) |
| `EPH-SEC-003` | Medium | Implemented opt-in system biometric/device-credential **Application Lock** (`expo-local-authentication` + `expo-secure-store`), centralized root `AppSecurityProvider` & `AppLockGate`, automatic background relocking with external-activity protection, matte charcoal (`#111114`) app-switcher privacy curtain, optional **Screen-Capture Protection** (`expo-screen-capture` `FLAG_SECURE` on Android / app-switcher blur on iOS), and minimal `Security & Privacy` settings screen (`src/app/settings.tsx`). | `tsc --noEmit`, `expo lint`, `expo-doctor` (20/20). Live biometric prompt, Android recent-apps snapshot, and screenshot blocking pending physical Android device testing. | **Implemented — native verification pending** |
| `EPH-SEC-004` | Low | Added `backNoteMaxLength: 280` and `locationNameMaxLength: 100` to `TICKET_CONSTRAINTS` and enforced consistently across `validateTicketDraft`, `persistTicket`, `createTicket`, `updateTicket`, and `EditStubScreen` while preserving legacy records untouched unless modified. Added concise device-location disclosure beneath `USE CURRENT LOCATION` in `create.tsx` and Settings. | `tsc --noEmit`, `expo lint`, `verify-seal.cjs`, `verify-phase05.mjs`, `verify-phase09.mjs`. | **Resolved — verified** |
| `EPH-SEC-005` | Low | Added `isReverseExportUri` & `cleanupReverseExportFiles` in `ticketExportStorage.ts`, automatic reverse-side PNG retirement on `AppState` backgrounding in `TicketExportModal` (protecting active share URIs), and startup `pruneThermalArchivePhotoCache` (14-day / 120-file cap) in `archivePhoto.ts` & `provider.tsx`. | `tsc --noEmit`, `expo lint`, `verify-phase10.mjs`. | **Resolved — verified** |
| `EPH-SEC-006` | Low | Replaced `Math.random()` fallback in `generateTicketUuid()` (`ticketRepository.ts`) with `expo-crypto` `Crypto.randomUUID()`, falling back only to `globalThis.crypto.randomUUID` / `getRandomValues` and failing closed with a recoverable `EphemeraStorageError` if no CSPRNG is available. | Static verification confirmed zero `Math.random` in `ticketRepository.ts`; `verify-seal.cjs` & `verify-phase09.mjs` passed. | **Resolved — verified** |
| `EPH-SEC-007` | Low | Revalidated via `npm ls minimatch` and `npm audit --omit=dev --json`: confirmed `expo@58.1.0 → @expo/fingerprint@0.22.0 → minimatch@10.2.6` (`GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`) is build/CLI-time tooling only, unreachable in Ephemera runtime, with no non-breaking SDK 58 patch currently published. Did not run `npm audit fix --force`. | `npm ls minimatch`, `npm audit --omit=dev --json`, `expo-doctor` (20/20). | **Open** (build-time only; track Expo SDK 58 patch) |
| `EPH-SEC-008` | Informational | Preserved for Phase 12 standalone build: documented checklist for `android.package`, `eas.json`, signing credentials, merged `AndroidManifest.xml`, `android:debuggable=false`, and native runtime verification. | Deferred by Phase 11.6 stop condition. | **Deferred** (Phase 12) |

---

## 2. Security Implementation Summary
- **Dependencies Added (all SDK 58.0.0 compatible via `npx expo install`):**
  - `expo-local-authentication` — system biometric / device-credential prompt (`EPH-SEC-003`)
  - `expo-secure-store` — hardware-backed/keychain preference storage (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`, `EPH-SEC-003`)
  - `expo-screen-capture` — optional OS screenshot/recording restriction & native Android `FLAG_SECURE` / iOS app-switcher blur (`EPH-SEC-003`)
  - `expo-crypto` — CSPRNG `Crypto.randomUUID()` (`EPH-SEC-006`)
- **Files Created:**
  - `plugins/withEphemeraBackupRules.js`
  - `src/services/securityPreferences.ts`
  - `src/features/security/app-security-context.tsx`
  - `src/components/security/AppLockGate.tsx`
  - `src/app/settings.tsx`
- **Files Modified:**
  - `app.json`, `package.json`, `package-lock.json`
  - `src/types/ticket.ts`, `src/database/ticketRepository.ts`, `src/database/provider.tsx`
  - `src/features/ticket-draft/validate-ticket-draft.ts`, `src/services/ticketPersistence.ts`
  - `src/services/ticketExportStorage.ts`, `src/services/archivePhoto.ts`
  - `src/components/ticket/ticket-export-modal.tsx`
  - `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/create.tsx`, `src/app/stub/edit/[id].tsx`
  - `scripts/verify-seal.cjs` (added 1-line `expo-crypto` Node test shim)

---

## 3. Application-Lock & Privacy Architecture (`EPH-SEC-003`)
- **Centralized Root Boundary:** `AppSecurityProvider` wraps the entire Expo Router `<Stack>` in `src/app/_layout.tsx`, and `AppLockGate` (`zIndex: 998`, matte charcoal `#111114`) sits directly beneath `EphemeraIntro` (`zIndex: 999`). While `initializing`, `locked`, `authenticating`, or `isAppInactive`, the underlying app container enforces `pointerEvents="none"`, `accessibilityElementsHidden`, and `importantForAccessibility="no-hide-descendants"`, preventing deep-link bypasses or private Archive flashes.
- **Cold-Launch Sequence (when App Lock is enabled):** Native `#0D0D0F` splash → Tear to Begin intro → `AppLockGate` → Archive/destination.
- **Enable / Disable Guards:** Default is `disabled`. Enabling checks device hardware/enrollment (`hasHardwareAsync`, `isEnrolledAsync`, `getEnrolledLevelAsync`) and requires successful system authentication before persisting `true` to SecureStore. Disabling also requires successful system authentication.
- **Background Relocking & External Activity Protection:** Genuine `background` transitions relock immediately when App Lock is enabled. Transient `inactive` states caused by the system auth prompt are ignored (`isAuthenticatingRef`), and `runWithExternalActivityProtection` wraps gallery picking and native sharing so returning from those flows never triggers an auth loop or loses a draft.
- **App-Switcher & Screen-Capture Protection:** `AppLockGate` displays a plain `#111114` curtain whenever `AppState !== 'active'`. Because Android's task snapshot can race JS `AppState` listeners, enabling **Screen-Capture Protection** invokes `ScreenCapture.preventScreenCaptureAsync('ephemera-privacy')` (native `FLAG_SECURE` on Android, blanking recent-apps previews and blocking OS screenshots/recording; iOS uses `enableAppSwitcherProtectionAsync`). Internal PNG export via `react-native-view-shot` remains available.

---

## 4. Android Backup Configuration (`EPH-SEC-001`)
- `plugins/withEphemeraBackupRules.js` configures both Android <= 11 (`android:fullBackupContent`) and Android 12+ (`android:dataExtractionRules`) alongside `android:allowBackup="false"`, explicitly excluding `database`, `file/images`, `file/seal-intents`, `file/delete-intents`, and `sharedpref` from cloud backup and device-to-device transfer.
- `src/app/settings.tsx` clearly discloses that disabling automatic backups means uninstalling, clearing app data, or losing the device permanently erases memories that have not been exported.

---

## 5. Input Validation, Cache Retention & Secure UUID (`EPH-SEC-004`, `005`, `006`)
- **Input Validation:** Consistent `280`-character `back_note` and `100`-character `location_name` limits enforced across draft validation, finalization, and repository writes. Legacy records exceeding limits remain readable, and `EditStubScreen` omits unmodified `backNote`/`locationName` from `updateTicket` so unrelated edits succeed without truncating legacy content.
- **Location Privacy:** Concise disclosure added beneath `USE CURRENT LOCATION` in `create.tsx` and in `settings.tsx`; raw GPS coordinates are never stored or logged.
- **Cache Retention:** Reverse-side PNGs (`ephemera-*-back*.png`) are retired on `AppState` backgrounding unless actively protected for native sharing (`isExportUriProtectedForSharing`). Thermal thumbnails in `Paths.cache/ephemera-thermal-thumbnails-v1/` are conservatively pruned on startup (`14 days` / `120 files` max). Permanent `Paths.document/images/` and user-saved gallery copies are never touched.
- **Secure UUIDs:** `generateTicketUuid()` uses `Crypto.randomUUID()` (`expo-crypto`) with CSPRNG-only fallbacks; `Math.random()` has been completely removed.

---

## 6. Encryption Architecture Assessment (`EPH-SEC-002` — No Implementation in Phase 11.6)
- **Current Protection:** Android app sandboxing (`MODE_PRIVATE` internal storage) + OS File-Based Encryption (FBE) protect `ephemera.db` and `Paths.document/images/` against other unprivileged apps and locked-device physical access. With `EPH-SEC-001` (backup exclusion) and `EPH-SEC-003` (optional App Lock + `FLAG_SECURE`), the primary personal-use privacy threats (unlocked-device snooping, cloud backup leakage, recent-apps exposure) are substantially mitigated.
- **SQLCipher + Photograph Encryption Trade-Offs:**
  - *Database (SQLCipher):* Requires custom native SQLite build (incompatible with Expo Go), Keystore-wrapped master key via `expo-secure-store`, careful WAL/journal migration, and irrecoverable data loss if the Keystore key is invalidated (e.g., OS reset/reinstall).
  - *Photographs (AES-GCM):* Requires per-file random nonces, Keystore key management, and streaming/temporary decryption for `<Image>`, `FilterImage`, thermal downsampling, and `captureRef` PNG export — introducing transient plaintext buffers and performance overhead on lower-end Android devices.
- **Recommendation:** **Retain sandbox + FBE storage for the current personal-use threat model** while keeping `EPH-SEC-002` documented as an accepted residual risk against rooted/forensic OS compromise. If high-threat adversary protection is required later, schedule a dedicated migration phase with verified encrypted-copy validation and explicit user key-loss warnings.

---

## 7. Verification Results & Updated MASVS Status
- **Static & Automated Checks Passed:**
  - `npx.cmd tsc --noEmit` — **PASS** (0 errors)
  - `npx.cmd expo lint` — **PASS** (0 errors, 0 warnings)
  - `npx.cmd expo-doctor` — **PASS** (20/20 checks passed)
  - `node scripts/verify-seal.cjs` — **PASS** (existing DB/serials/transactions preserved)
  - `verify-phase05.mjs`, `verify-phase09.mjs`, `verify-phase10.mjs`, `verify-phase11-4.mjs` — **ALL PASS**
  - Backup plugin load & zero `Math.random` check — **PASS**
- **Updated MASVS Controls:**
  - `MASVS-STORAGE-2`: Improved from Fail → **Implemented (native verification pending)** (backup exclusions + reverse export background cleanup + privacy curtain).
  - `MASVS-AUTH-1`: Improved from Not implemented → **Implemented (native verification pending)** (optional system biometric/device-credential App Lock).
  - `MASVS-PLATFORM-3`: Improved from Partial → **Implemented (native verification pending)** (optional `expo-screen-capture` `FLAG_SECURE` + app-switcher curtain).
  - `MASVS-CRYPTO-2`: Improved → **Pass** (removed `Math.random()` UUID fallback).
  - `MASVS-CODE-4`: Improved → **Pass** (bounded `back_note` / `location_name` with legacy safety).
- **Pending Runtime / Physical Android & Phase 12 Verification:**
  - Build a standalone Android development/preview binary (`android.package` + `eas.json` in Phase 12) to verify merged `AndroidManifest.xml` (`allowBackup=false`, `fullBackupContent`, `dataExtractionRules`, `debuggable=false`), live biometric/device-credential App Lock cold launch & background relocking, `FLAG_SECURE` recent-apps blanking + screenshot blocking alongside internal `Export PNG` capture, and offline end-to-end workflow with App Lock enabled and disabled.
