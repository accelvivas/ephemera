# EPHEMERA — PHASE 12.1 HOTFIX & FOUR-TEMPLATE RELEASE REPORT (`v1.0.1`)

- **Date:** 2026-12-08
- **Repository:** https://github.com/accelvivas/ephemera
- **Target Version:** `1.0.1` (`versionCode: 2`)
- **Android Package Identifier:** `com.accelvivas.ephemera` (preserved)

---

## 1. Confirmed Bugs & Root Causes (Phase 12.1 Hotfix)

### BUG-001 — Camera Permission Missing from Android Settings
- **Root Cause 1 (Manifest Merge):** In `v1.0.0` Build #1 (`0adb0f14-f592-40e0-9ed1-42dfc6d67058`), `expo-image-picker` had `"cameraPermission": false` in `app.json`, which passes `'android.permission.CAMERA'` to `withBlockedPermissions(...)` and strips `expo-camera`'s `CAMERA` permission from the merged `AndroidManifest.xml`.
- **Root Cause 2 (Runtime Permission Flow):** `CameraScreen` previously rendered a blank `<View>` while permission was loading, did not re-query `Camera.getCameraPermissionsAsync()` on foreground return from Android Settings, and did not wrap `Linking.openSettings()` in `runWithExternalActivityProtection(...)`.

### BUG-002 — Text Clipping & Incomplete Typography on Android
- **Root Cause:** `Instrument Serif` (`InstrumentSerif_400Regular` / `InstrumentSerif_400Regular_Italic`) requires ~`1.30×` `lineHeight` on Android Skia to preserve tall ascenders, deep descenders (`g, j, p, q, y`), and italic slant overhang. Prior `lineHeight` ratios (`1.04×–1.18×`) clipped descenders across `tokens.ts`, `ArchiveScreen`, `SecuritySettingsScreen`, `AppLockGate`, `EphemeraIntro`, `ClassicTicket`, and `StubDetailScreen`.

### BUG-003 — Inconsistent Mobile Responsiveness
- **Root Cause:** Tight flex rows lacking `flexWrap` / `flexShrink: 1` / `minWidth: 0` in `TextField`, `ArchiveScreen` masthead, `SecuritySettingsScreen` switch rows, `StubDetailScreen` side tabs, and compact template cards.

---

## 2. Phase 12.1 Addendum — Two New Premium Memory Stub Templates

Expanded Ephemera from 2 to **4 complete, distinct physical-paper templates**:

1. **`classic_stub` — Classic Stub** *(preserved)*
2. **`thermal_receipt` — Thermal Receipt** *(preserved)*
3. **`boarding_pass` — Boarding Pass** *(new — `src/components/ticket/boarding-pass.tsx`)*:
   - Warm ivory cardstock (`#F0EBDD`), deep aviation navy (`#263B46`), muted ink (`#676D68`), archival vermilion-oxide stamp (`#943F2C`), serrated paper edges, navy masthead band, destination-inspired serif heading, 4:3 mounted photograph window, structured `DATE / TIME / PLACE` ledger (works for both travel and non-travel memories without requiring airline fields), deterministic decorative archival barcode (zero private data), and measured perforation + detachable counterfoil integrated with `SealTear`.
   - Distinct ivory/navy travel-dossier reverse side in `src/components/ticket/ticket-back.tsx`.
4. **`polaroid_stub` — Polaroid Memory Stub** *(new — `src/components/ticket/polaroid-stub.tsx`)*:
   - Warm photographic paper (`#EEE9DE`), soft dark ink (`#3D3731`), muted supporting ink (`#81796E`), restrained vermilion stamp (`#A55B49`), quiet top `ephemera` + serial line, dominant `1:1` square instant-film photograph preserving natural colors, generous bottom margin with italic serif title, optional caption, date/location line, and perforated bottom archival strip integrated with `SealTear`.
   - Distinct handwritten-note-inspired reverse side in `src/components/ticket/ticket-back.tsx`.

### Architecture & Database Migration
- **Central Template Registry (`src/components/ticket/template-registry.ts`):** Single source of truth for all 4 templates' identifiers, display names, subtitles, empty-filter copy, thermal-photo flags (`requiresThermalPhoto` is `false` for Boarding Pass and Polaroid Stub), responsive widths, and independent PNG export logical widths.
- **Non-Destructive SQLite V1 → V2 Migration (`src/database/constants.ts`, `src/database/migrations.ts`):** Bumped `CURRENT_SCHEMA_VERSION = 2`. Rebuilds `stubs` inside `runExclusiveWriteTransaction` with `CHECK (template_type IN ('classic_stub', 'thermal_receipt', 'boarding_pass', 'polaroid_stub'))`, preserving 100% of legacy records, UUIDs, serial numbers, `serial_sequences`, `image_uri`s, `validated_at` timestamps, `back_note`s, and indexes.
- **UI & Workflow Integration:**
  - Responsive **2×2 Template Selector** in `src/app/create.tsx` with 4 proportional miniatures in `src/components/ticket/template-miniature.tsx` (stacks cleanly on `< 280 dp` or `>= 1.5×` font scale, preserving all draft fields & photo when switching templates).
  - **5-Option Scrollable Archive Filter Rail** (`All`, `Classic`, `Thermal`, `Boarding`, `Polaroid`) in `src/app/index.tsx` with per-template Grid/Stack sizing and empty-filter states.
  - Full integration in `TicketRenderer`, `TicketBack`, `ArchivedTicket`, `StubDetailScreen`, `EditStubScreen`, `SealScreen`, `useResponsiveLayout`, and `TicketExportSurface` (1080 px & 2160 px PNG export with transparent/opaque canvas).

---

## 3. Verification Results

### Passed Static & Automated Checks
- `npx tsc --noEmit` — **PASS** (0 errors)
- `npx expo lint` — **PASS** (0 errors, 0 warnings)
- `node scripts/verify-seal.cjs` — **PASS**
- Phase 11.4 Responsive Matrix (`verify-phase11-4.mjs`, 13 viewports × 5 font scales + split-screen) — **PASS**
- Phase 11.7 Optimization Suite (`verify-phase11-7-optimizations.mjs`) — **PASS**
- Phase 12.1 4-Template & V1 → V2 Migration Suite (`verify-phase12-1-templates.mjs`):
  - Verified legacy V1 DB with `classic_stub` + `thermal_receipt` rows migrates cleanly to `user_version = 2` with zero data loss.
  - Verified inserting `boarding_pass` (serial 3) and `polaroid_stub` (serial 4), filtering all 5 Archive filters, editing metadata with immutable `templateType` / `serialNumber` / `validatedAt`, safe deletion, and idempotent re-initialization — **PASS**.

### Security & Performance Regression Results
- Preserved `allowBackup="false"`, `fullBackupContent`, `dataExtractionRules`, `AppLockGate`, `ScreenCapture`, `Crypto.randomUUID`, reverse-export background cleanup, and `CAMERA` without microphone permissions.
- Preserved Phase 11.7 `useTicketDraftActions`, thermal LRU/deduplication cache (skipped for Boarding Pass and Polaroid Stub), deferred startup cache maintenance, and `FlippableTicket` unmount cancellation.

### APK Build & Physical-Device Status
- **EAS Build (`v1.0.1`, `versionCode: 2`):** Triggered from the combined Phase 12.1 commit on `main`.
- **Physical-Device Verification:** Pending installation of `Ephemera-v1.0.1-android.apk` over `v1.0.0` on a physical Android device (camera permission in Settings, typography rendering, in-place upgrade preservation, and end-to-end 4-template visual/export check).

---

## 4. Files Created / Modified

- `app.json`, `package.json`
- `src/types/ticket.ts`
- `src/database/constants.ts`, `src/database/migrations.ts`
- `src/components/ticket/template-registry.ts` *(new)*
- `src/components/ticket/boarding-pass.tsx` *(new)*
- `src/components/ticket/polaroid-stub.tsx` *(new)*
- `src/components/ticket/ticket-renderer.tsx`
- `src/components/ticket/ticket-back.tsx`
- `src/components/ticket/template-miniature.tsx`
- `src/components/ticket/classic-ticket.tsx`
- `src/components/ticket/ticket-export-surface.tsx`
- `src/features/archive/archived-ticket.tsx`
- `src/hooks/useResponsiveLayout.ts`
- `src/theme/tokens.ts`
- `src/components/ui/app-text.tsx`, `src/components/ui/text-field.tsx`
- `src/components/intro/EphemeraIntro.tsx`, `src/components/security/AppLockGate.tsx`
- `src/app/index.tsx`, `src/app/create.tsx`, `src/app/camera.tsx`, `src/app/settings.tsx`, `src/app/stub/[id].tsx`, `src/app/stub/edit/[id].tsx`
- `docs/release/EPHEMERA_V1.0.1_HOTFIX_REPORT.md`
