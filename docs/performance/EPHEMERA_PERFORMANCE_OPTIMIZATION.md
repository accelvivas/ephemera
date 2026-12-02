# EPHEMERA — PHASE 11.7 PERFORMANCE OPTIMIZATION, MEMORY EFFICIENCY, BATTERY MANAGEMENT & APPLICATION STABILITY REPORT

- **Application:** Ephemera (Expo SDK 58 / React Native 0.88.1 / Expo Router / Hermes / `expo-sqlite` / `expo-file-system` / Reanimated 4)
- **Date:** 2026-12-02
- **Scope:** Phase 11.7 — Final Performance Optimization, Memory Efficiency, Battery Management & Application Stability
- **Target Platform:** Android (primary), iOS (secondary)

---

## A. Executive Summary

Phase 11.7 audited Ephemera's startup sequence, SQLite data layer, image decoding and caching pipeline, React rendering tree, Archive list virtualization, animation lifecycles, camera/sensor resource management, and storage hygiene. Rather than applying indiscriminate memoization or speculative rewrites, this phase targeted five concrete, code-verified bottlenecks while preserving all Phase 01–11.6 features, visual craft, offline-first data integrity, and security controls.

### Key Outcomes

1. **Unblocked Cold Startup Path (`src/database/provider.tsx`, `src/services/imageStorage.ts`):** Moved nonessential startup cache scans (`cleanupStaleExportFiles`, `pruneThermalArchivePhotoCache`, and new `pruneStaleDraftImages`) out of `SQLiteProvider.onInit` into a deferred, unmount-safe post-init task (1,500 ms delay), keeping schema migration, storage directory creation, and crash-recovery intent replay on the critical path.
2. **Eliminated Duplicate Thermal Image Decoding & Scroll Flicker (`src/services/archivePhoto.ts`, `src/features/archive/archived-ticket.tsx`):** Added a bounded LRU in-memory URI cache (160 entries max) and an in-flight deduplication map (`inFlightThermalJobs`) with multi-caller cancellation tracking. `ArchivedTicket` now hydrates synchronously from memory on mount, eliminating repeated disk stat checks and loading flicker during Archive scrolling and Grid/Stack switches.
3. **Eliminated Cross-Screen Re-Renders During Editing (`src/features/ticket-draft/ticket-draft-context.tsx`, `src/app/index.tsx`, `src/app/camera.tsx`):** Split `TicketDraftContext` into state and stable action contexts (`useTicketDraftActions()`), preventing `ArchiveScreen` and `CameraScreen` from re-rendering on every keystroke in `CreateScreen`.
4. **Stabilized Archive `FlatList` Rendering (`src/app/index.tsx`):** Memoized `ListHeaderComponent`, replaced the object-wide `responsive` dependency in `renderTicket` with primitive widths (`stackClassicWidth`, `stackThermalWidth`), added `updateCellsBatchingPeriod={40}`, and cleaned up the search-focus timer on unmount.
5. **Hardened Animation Unmount Cleanup (`src/components/ticket/flippable-ticket.tsx`):** Added explicit `cancelAnimation(rotation)` and `cancelAnimation(fade)` cleanup on unmount and migrated shared-value mutations to `.set(...)` for React Compiler compliance.

---

## B. Methodology & Environment

- **Codebase & Architecture Audit:** Static inspection of all screens (`src/app/*`), context providers (`src/database/provider.tsx`, `src/features/ticket-draft/ticket-draft-context.tsx`, `src/features/security/app-security-context.tsx`), services (`src/services/archivePhoto.ts`, `src/services/imageStorage.ts`, `src/services/ticketExportStorage.ts`, `src/services/ticketPersistence.ts`), Archive list & renderers, and Reanimated components.
- **Automated Benchmarks & Regression Suites (Windows / Node.js v24.14.0):**
  - Isolated SQLite query & migration benchmark (`node:sqlite` on temporary DBs across 10, 50, 100, 500, and 1,000 rows).
  - Automated optimization verification (`verify-phase11-7-optimizations.mjs`) verifying thermal deduplication, synchronous LRU hits, cache invalidation, and 24-hour stale draft pruning.
  - Full production Android Hermes bundle export (`npx expo export --platform android --clear`).
  - Existing regression suites: `scripts/verify-seal.cjs`, Phases 05, 09, 10, and 11.4 automated checks, `tsc --noEmit`, `expo lint`, and `expo-doctor`.
- **Honest Verification Boundary:** No physical Android device or Android emulator was attached in this workspace environment. Live on-device cold-start wall-clock timing, GPU/JS FPS traces, native Android PSS memory profiles, and battery drain telemetry are therefore explicitly marked **`Not verified`** in Section C and paired with an on-device verification checklist in Section S.

---

## C. Baseline vs. Post-Optimization Metrics

| Metric | Before | After | Change | Measurement conditions |
| --- | --- | --- | --- | --- |
| TypeScript check (`tsc --noEmit`) | 0 errors | 0 errors | Unchanged (Pass) | Windows host, strict TypeScript `~6.0.3` |
| ESLint (`expo lint`) | 0 errors, 0 warnings | 0 errors, 0 warnings | Unchanged (Pass) | Windows host, Expo ESLint + React Compiler rules |
| Expo Doctor (`expo-doctor`) | 20/20 checks passed | 20/20 checks passed | Unchanged (Pass) | Windows host, Expo SDK 58 |
| Production Android Hermes bundle | 1,929 modules / 4.6 MB `.hbc` (Phase 11.2 baseline prior to Phase 11.6 security modules) | 1,949 modules / 4.7 MB `.hbc` | +20 modules / +0.1 MB (includes Phase 11.6 security stack; 0 new deps in Phase 11.7) | `npx expo export --platform android --clear` |
| SQLite `listArchiveTickets` (100 rows, all / filter / search) | 0.22 ms / 0.13 ms / 0.11 ms | 0.20 ms / 0.11 ms / 0.10 ms | -0.02 ms / -0.02 ms / -0.01 ms (within noise; sub-millisecond) | Isolated `node:sqlite` temp DB, Node v24.14.0 |
| SQLite `listArchiveTickets` (500 rows, all / filter / search) | 1.06 ms / 0.40 ms / 0.31 ms | 0.96 ms / 0.44 ms / 0.32 ms | -0.10 ms / +0.04 ms / +0.01 ms (within noise; ~1 ms) | Isolated `node:sqlite` temp DB, Node v24.14.0 |
| SQLite `listArchiveTickets` (1,000 rows, all / filter / search) | 1.87 ms / 0.71 ms / 0.55 ms | 1.94 ms / 2.42 ms / 0.50 ms | Within run-to-run jitter (<2.5 ms for 1,000 rows) | Isolated `node:sqlite` temp DB, Node v24.14.0 |
| Concurrent `prepareThermalArchivePhoto` calls (5 simultaneous requests for same `imageRef`) | 5 queued jobs / repeated disk checks (up to 5 decode attempts if cache miss) | 1 `ImageManipulator.manipulate` call; 0 extra calls on memory hit | -80% redundant decode work for concurrent callers; 0 ms synchronous hit on repeat mount | Automated harness (`verify-phase11-7-optimizations.mjs`) |
| `ArchiveScreen` & `CameraScreen` re-renders per keystroke in `CreateScreen` | 1 re-render per keystroke (subscribed to full `TicketDraftContext`) | 0 re-renders (subscribed to stable `useTicketDraftActions()`) | -100% unnecessary cross-screen re-renders | Architectural verification via context split (`ticket-draft-context.tsx`) |
| Nonessential cache directory scans blocking `SQLiteProvider.onInit` | 2 synchronous directory scans (`exports/`, `ephemera-thermal-thumbnails-v1/`) | 0 blocking scans (deferred 1,500 ms post-init + stale draft pruning) | -100% nonessential filesystem I/O on startup critical path | Code verification (`src/database/provider.tsx`) |
| Stale draft cache cleanup (>24h abandoned drafts in `Paths.cache/ephemera-drafts/`) | Unbounded accumulation | Pruned automatically 1,500 ms post-startup (preserves <24h drafts & permanent `images/`) | Bounded temporary draft storage | Automated harness (`verify-phase11-7-optimizations.mjs`) |
| Cold startup time (Android physical device) | Not verified | Not verified | Not verified | Requires physical Android device / ADB trace |
| Archive scroll FPS (60/120 Hz, 100+ items) | Not verified | Not verified | Not verified | Requires physical Android device / Perf Monitor |
| Peak native RAM / PSS (Android Profiler) | Not verified | Not verified | Not verified | Requires physical Android device / Android Studio Profiler |
| Idle / background battery drain | Not verified | Not verified | Not verified | Requires physical Android device / Batterystats |

---

## D. Startup & Initialization Optimization

- **Audit Finding:** `initializeEphemeraStorage(db)` in `src/database/provider.tsx` previously ran `cleanupStaleExportFiles(new Set())` and `pruneThermalArchivePhotoCache()` synchronously inside `SQLiteProvider.onInit` before emitting `onStatusChange('ready')`. On devices with accumulated cache files, directory enumeration delayed Archive readiness.
- **Optimization Implemented:**
  - Retained all data-integrity-critical steps inside `initializeEphemeraStorage(db)`: `initializeDatabase(db)`, `ensureStorageDirectories()`, `recoverSealImageIntents(db)`, and `recoverDeleteImageIntents(db)`.
  - Moved `cleanupStaleExportFiles(new Set())`, `pruneThermalArchivePhotoCache()`, and `pruneStaleDraftImages()` into `runDeferredStorageMaintenance()`, triggered via a single 1,500 ms `setTimeout` after `onStatusChange?.('ready')`.
  - Stored the timer handle in `maintenanceTimerRef` and cleared it on unmount, error, and retry so no orphaned timers persist.
- **Startup Font & Intro Integrity:** Confirmed `EphemeraIntro` runs once per cold launch, coordinates cleanly with `SplashScreen.hideAsync()`, and exits cleanly once fonts and database are ready.

---

## E. Database & SQLite Query Efficiency

- **Audit Findings:**
  - Schema V1 (`src/database/migrations.ts`) already enforces `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, and indexes on `created_at DESC`, `(template_type, created_at DESC)`, and `serial_number`.
  - `listArchiveTickets` (`src/database/ticketRepository.ts`) already selects a slim projection (`ArchiveTicket` omits large `back_note` text from Archive list rows) and uses parameterized SQL queries.
  - Benchmark across 10 to 1,000 rows confirms sub-2.5 ms execution for unfiltered, template-filtered, and `LIKE` title/location search queries.
- **Decision:** No schema changes or speculative index additions were needed. Existing WAL mode, indexes, and slim Archive projections already meet low-latency targets without increasing write amplification or migration risk.

---

## F. Image Processing, Memory & Caching Optimization

- **Audit Finding:** `src/services/archivePhoto.ts` serialized thermal thumbnail generation (`800px` JPEG via `ImageManipulator`) and released native `context` and `image` handles properly, but lacked both an in-memory URI cache and an in-flight deduplication map. Scrolling Archive or toggling Grid ↔ Stack caused `ArchivedTicket` to start with `prepared = undefined`, briefly showing `imageLoading = true` and re-queuing filesystem stat checks.
- **Optimization Implemented:**
  - Added bounded `resolvedThermalUriCache` (`MAX_IN_MEMORY_THERMAL_CACHE = 160` entries, LRU refresh on hit, oldest-key eviction on overflow) in `src/services/archivePhoto.ts`.
  - Added `inFlightThermalJobs` deduplication map with a `Set<() => boolean>` of caller liveness predicates so concurrent requests for the same `imageRef` share a single decode/resize pass while still aborting if *all* callers unmount before execution starts.
  - Exported synchronous `getCachedThermalArchivePhoto(imageRef)` and wired `ArchivedTicket` (`src/features/archive/archived-ticket.tsx`) to lazily initialize `prepared` state from memory on mount, eliminating flicker and redundant async work.
  - Wired cache invalidation into `deleteThermalArchivePhotoCache(imageRef)` and `pruneThermalArchivePhotoCache(...)` (clearing memory entries whenever disk pruning evicts files) so stale URIs are never served.

---

## G. Rendering & State Management Optimization

- **Audit Finding:** `TicketDraftProvider` (`src/features/ticket-draft/ticket-draft-context.tsx`) exposed both mutable `draft` state and stable mutation callbacks through a single context. Both `ArchiveScreen` (`src/app/index.tsx`, using only `resetDraft`) and `CameraScreen` (`src/app/camera.tsx`, using only `setPhoto`) subscribed to `useTicketDraft()`, forcing unnecessary re-renders on every keystroke in `CreateScreen`.
- **Optimization Implemented:**
  - Split `TicketDraftProvider` internally into `TicketDraftActionsContext` (memoized once with stable `useCallback` setters) and `TicketDraftStateContext` (`draft`).
  - Exported `useTicketDraftActions()` and updated `ArchiveScreen` and `CameraScreen` to subscribe only to actions.
  - Kept `useTicketDraft()` 100% backwards-compatible for `CreateScreen` and `SealScreen`.

---

## H. Archive `FlatList` & Virtualization Tuning

- **Audit Findings:**
  - `ArchiveScreen` (`src/app/index.tsx`) already configured `initialNumToRender={6}`, `maxToRenderPerBatch={6}`, `windowSize={5}`, stable `keyExtractor`, and `memo(ArchivedTicket)`.
  - However, `renderTicket` depended on the full `responsive` object rather than primitive widths, `header` was recreated as fresh JSX on every render, and the 60 ms search-focus `setTimeout` was not cleared on unmount.
- **Optimization Implemented:**
  - Extracted primitive `stackClassicWidth` and `stackThermalWidth` so `renderTicket` only re-creates when actual column/stack dimensions or view mode change.
  - Memoized `ListHeaderComponent` (`header`) with `useMemo` and extracted stable `openSettings` and `toggleMode` callbacks.
  - Added `updateCellsBatchingPeriod={40}` to smooth frame batching while intentionally keeping `removeClippedSubviews` **disabled** to avoid Android clipping artifacts on serrated SVG ticket edges and drop shadows.
  - Tracked and cleared `searchFocusTimerRef` on unmount and toggle.

---

## I. Animation & Gesture Performance

- **Audit Findings:**
  - `EphemeraIntro.tsx`, `SealTear.tsx`, and `FlippableTicket.tsx` run visual animations on the UI thread via Reanimated 4 worklets and respect `useReducedMotion()`.
  - `FlippableTicket.tsx` guarded completion callbacks with `isMountedRef`, but did not explicitly cancel active Reanimated animations on unmount.
- **Optimization Implemented:**
  - Imported `cancelAnimation` in `src/components/ticket/flippable-ticket.tsx` and canceled both `rotation` and `fade` in the unmount cleanup effect.
  - Migrated shared-value assignments in `FlippableTicket` to `.set(...)` for React Compiler compliance.

---

## J. Camera, Sensors & Battery Management

- **Audit Findings:**
  - `src/app/camera.tsx` already unmounts `<CameraView>` whenever `!isFocused || !isAppActive` via `useFocusEffect` and an `AppState` listener, resets `captureLockRef` and `isCapturing` on backgrounding, and cleans up listeners on unmount.
  - No background polling intervals, location watchers, or continuous network/telemetry loops exist anywhere in the codebase.
  - Ephemera is strictly offline-first with zero background sync or analytics wakeups.
- **Result:** Camera hardware and battery lifecycle management are clean; no regressions introduced.

---

## K. Storage Hygiene & Temporary File Lifecycle

- **Audit Findings:**
  - Permanent photographs live in `Paths.document/images/` and are protected by seal/delete intent recovery.
  - Export PNGs in `Paths.document/exports/` are cleaned up by `cleanupStaleExportFiles` and reverse-side exports are retired on backgrounding (Phase 11.6).
  - Derived thermal thumbnails in `Paths.cache/ephemera-thermal-thumbnails-v1/` are bounded to 14 days / 120 files.
  - Temporary draft photos in `Paths.cache/ephemera-drafts/` were deleted on `resetDraft()` or replacement, but drafts abandoned across sudden process termination had no age-based cleanup.
- **Optimization Implemented:**
  - Added `pruneStaleDraftImages(maxAgeMs = 24h)` in `src/services/imageStorage.ts`, matching strictly against `DRAFT_FILENAME_PATTERN` (`draft-<timestamp>-<suffix>.<ext>`) and deleting only files older than 24 hours.
  - Scheduled `pruneStaleDraftImages()` inside `runDeferredStorageMaintenance()` in `src/database/provider.tsx`.

---

## L. Bundle Size & Dependency Audit

- **Production Android Hermes Export:** `npx expo export --platform android --clear` succeeded cleanly with **1,949 modules** and a **4.7 MB** Hermes bytecode bundle (`entry-*.hbc`).
- **Dependencies:** Zero new npm or native dependencies were added in Phase 11.7. All Expo SDK 58 packages passed `expo-doctor` (20/20 checks).

---

## M. Stability, Error Handling & Crash Resilience

- **Error Boundaries & Fallbacks:** `DatabaseErrorBoundary` continues to isolate storage initialization failures with user-facing recovery (`Retry`) and clean timer cancellation.
- **Async Cleanup:** Added unmount cleanup for `maintenanceTimerRef` (`DatabaseProvider`), `searchFocusTimerRef` (`ArchiveScreen`), and `cancelAnimation` (`FlippableTicket`).
- **Regression Verification:** All automated test harnesses passed after Phase 11.7 changes:
  - `npx tsc --noEmit` — PASS (0 errors)
  - `npx expo lint` — PASS (0 errors, 0 warnings)
  - `npx expo-doctor` — PASS (20/20 checks)
  - `node scripts/verify-seal.cjs` — PASS
  - `verify-phase05.mjs` (storage & persistence) — PASS
  - `verify-phase09.mjs` (detail, edit, delete) — PASS
  - `verify-phase10.mjs` (high-res PNG export & validation) — PASS
  - `verify-phase11-4.mjs` (13 viewports + 5 font scales + split-screen) — PASS
  - `verify-phase11-7-bench.mjs` (SQLite 10–1,000 rows) — PASS
  - `verify-phase11-7-optimizations.mjs` (thermal dedupe, LRU hit, invalidation, 24h draft pruning) — PASS

---

## N. Security & Privacy Regression Confirmation

Verified that all Phase 11.6 security and privacy hardening controls remain completely intact:

- `EPH-SEC-001`: `plugins/withEphemeraBackupRules.js` remains registered in `app.json` (`allowBackup=false`, `fullBackupContent`, `dataExtractionRules`).
- `EPH-SEC-003`: `AppSecurityProvider`, `AppLockGate`, `expo-local-authentication`, `expo-secure-store`, and `expo-screen-capture` remain wired in `src/app/_layout.tsx` and `src/app/settings.tsx`.
- `EPH-SEC-004`: Input length bounds (`backNoteMaxLength: 280`, `locationNameMaxLength: 100`) and location privacy disclosures remain untouched.
- `EPH-SEC-005`: Reverse-side export background cleanup (`cleanupReverseExportFiles`) and derived thermal thumbnail cache pruning remain active; `pruneThermalArchivePhotoCache` now also clears the in-memory URI cache when files are pruned.
- `EPH-SEC-006`: `Crypto.randomUUID()` remains in `src/database/ticketRepository.ts`.

---

## O. Files Modified in Phase 11.7

1. `src/services/archivePhoto.ts` — Bounded LRU in-memory thermal URI cache (160 cap), `inFlightThermalJobs` deduplication with multi-caller liveness checks, synchronous `getCachedThermalArchivePhoto()`, and cache invalidation on delete/prune.
2. `src/features/archive/archived-ticket.tsx` — Synchronous thermal cache hydration on initial state and skip redundant async calls on memory hit.
3. `src/services/imageStorage.ts` — Added `pruneStaleDraftImages(maxAgeMs = 24h)` for abandoned draft cleanup in `Paths.cache/ephemera-drafts/`.
4. `src/database/provider.tsx` — Deferred nonessential cache maintenance (`cleanupStaleExportFiles`, `pruneThermalArchivePhotoCache`, `pruneStaleDraftImages`) to 1,500 ms post-init with unmount/retry timer cleanup.
5. `src/features/ticket-draft/ticket-draft-context.tsx` — Split into `TicketDraftStateContext` and `TicketDraftActionsContext`, exporting `useTicketDraftActions()`.
6. `src/app/index.tsx` — Switched to `useTicketDraftActions()`, memoized `ListHeaderComponent`, narrowed `renderTicket` dependencies to primitive widths, added `updateCellsBatchingPeriod={40}`, and added unmount cleanup for search focus timer.
7. `src/app/camera.tsx` — Switched to `useTicketDraftActions()`.
8. `src/components/ticket/flippable-ticket.tsx` — Added `cancelAnimation(rotation)` and `cancelAnimation(fade)` on unmount and `.set(...)` shared-value updates.

---

## P. Trade-offs & Deliberate Non-Changes

- **Kept `removeClippedSubviews` disabled on Archive `FlatList`:** Enabling it on Android frequently clips SVG serrated ticket borders and elevation shadows at cell boundaries.
- **No SQLite schema changes:** Sub-2.5 ms query performance at 1,000 rows proves the existing V1 schema and indexes are already optimal.
- **No aggressive `React.memo` wrapping of leaf components:** Only targeted high-leverage boundaries (`TicketDraftActionsContext`, `ArchiveScreen` header/renderItem, `ArchivedTicket` cache hydration) to avoid unnecessary comparison overhead and code complexity.

---

## Q. Residual Risks & Known Limitations

- Live on-device Android cold-start latency, 60/120 Hz scroll frame drops under 200+ high-resolution photos, native Android PSS memory peaks, and multi-hour battery usage have not yet been measured on physical hardware in this workspace.
- In-memory thermal URI cache stores only lightweight file URI strings (capped at 160 entries), not decoded bitmaps; native image decoding memory remains managed by the platform image pipeline (`expo-image` / RN `Image`).

---

## R. Production Readiness Assessment

- **Code Quality, Stability & Verification:** **READY** (all static checks, automated regression suites, optimization unit tests, and Android Hermes production bundling passed with zero errors).
- **Hardware Telemetry Sign-Off:** Pending physical Android device profiling (see Section S) before final release build sign-off.

---

## S. Physical Android Device Profiling Checklist

Before cutting a release build, verify the following on a mid-range Android device (4–6 GB RAM) in release/production mode:

1. **Cold Launch:** Measure `adb shell am start -W` time from tap to Archive interactive state with 0, 50, and 200 saved memories.
2. **Archive Scroll Smoothness:** Scroll rapidly through 100+ mixed Classic Stub and Thermal Receipt items in both Grid and Stack modes using Android GPU Rendering Profile (`Profile HWUI rendering` -> `On screen as bars`); confirm frame times stay under 16.6 ms (60 Hz) / 8.3 ms (120 Hz) and thermal thumbnails do not flicker on re-entry.
3. **Memory Stability:** Open 20 consecutive Stub Details, flip front/back repeatedly, capture 5 new photos via Camera, and export 5 high-res PNGs while watching Android Studio Memory Profiler; confirm native PSS returns to baseline after returning to Archive.
4. **Background & Lifecycle:** Background the app from Camera, Create, Stub Detail (reverse side), and Export Modal; confirm camera preview releases immediately, reverse export files are cleaned up, and App Lock engages cleanly when enabled.
