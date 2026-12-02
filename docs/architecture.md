# Ephemera architecture

## Phase 08 baseline

- Expo SDK 58 with Continuous Native Generation; native folders stay generated and uncommitted.
- Expo Router owns navigation. Route files live only in `src/app`.
- Strict TypeScript and the `@/` alias cover application code under `src`.
- A single token module establishes semantic color, typography, spacing, radius, and layout values without introducing a UI framework.
- Safe-area handling is provided at the root and used by every screen that reaches device edges.
- Runtime-loaded, locally packaged Google Font files provide Instrument Serif, Inter, and IBM Plex Mono consistently in Expo Go while the splash screen prevents a typography flash.
- Focused UI primitives cover screen layout, headers, buttons, filters, fields, empty states, and guarded unavailable states.
- The root Stack owns Archive, Customizer, seal, detail, and edit navigation. Native Back pops the Stack; direct-entry fallbacks navigate safely to Archive.
- A feature-scoped `TicketDraftProvider` owns one unsaved draft across camera, gallery, and Customizer routes. Template switching changes only `templateType`; photo and entered metadata remain shared.
- Captured and selected photos are validated and copied into app-owned temporary draft storage. Renderers receive resolved local URIs and never query storage or request permissions.
- `TicketRenderModel` normalizes draft and saved-record data for presentation. `TicketRenderer` selects either `ClassicTicket` or `ThermalReceipt` without duplicating form state.
- Classic Stub retains its cream cardstock, color photograph, serrated edges, perforation, and separate counterfoil.
- Thermal Receipt uses a narrow warm-paper silhouette, receipt typography, native SVG grayscale/contrast filtering, deterministic print lines and grain, and a separate lower strip. The filter is render-time only, so the source photograph is never replaced and no derived image lifecycle is required.

## Application boundaries

The following structure remains the architectural direction. Some later-phase feature folders are intentionally absent until their phase begins.

```text
src/
  app/                         Expo Router route composition only
  components/
    ticket/                    Reusable, presentation-only ticket renderers
  features/
    capture/                   Camera and photo-library orchestration
    ticket-draft/              Draft state and customization workflow
    seal/                      Tear gesture and completion validation
    archive/                   Archive queries and collection presentation
    ticket-detail/             Read/edit orchestration for a saved ticket
    export/                    PNG rendering and native share orchestration
  data/
    database/                  SQLite connection, migrations, repositories
    media/                     Permanent local image-file ownership
  domain/
    ticket/                    Ticket entities, template IDs, validation rules
  theme/                       Shared visual tokens
```

## Design decisions

### Ticket rendering

Ticket templates are pure React Native presentation components fed by a normalized `TicketRenderModel`. The shared `TicketRenderer` is used by the inline and modal live previews and is ready for future archive thumbnails, detail views, and off-screen PNG capture. Screen-specific controls and persistence stay outside the renderers so exports cannot drift visually from the in-app ticket.

### Persistence and media

SQLite will be the source of truth for ticket metadata, template configuration, archive order, and schema versions. Imported or captured photographs will first be copied into an application-owned permanent directory; the database will store stable relative paths rather than temporary picker or camera URIs. Repository operations will coordinate file and row lifecycle so deletion and failed saves can be recovered safely.

### Draft and sealing

A feature-scoped draft store gives each draft a UUID. The Seal route validates it, then snapshots its data when a swipe, hold or explicit confirmation completes. Gesture Handler and Reanimated track an 88% left-to-right swipe within a 52-point touch target centered on the measured seam. Progress stays transient. Both templates reuse their existing body and counterfoil and render the saved serial and validation time on the retained paper.

The save service coalesces requests for the same UUID. It records a private image intent keyed by the UUID and destination filename, then copies and verifies the photo before opening a SQLite transaction. The transaction checks the UUID, advances the serial sequence and inserts the ticket with its device-clock validation time. The screen clears the draft after the confirmed record is available.

SQLite and the filesystem have separate commit boundaries. On an ambiguous save, retries first look up the UUID. Startup reconciliation only inspects journaled destinations and removes a file after SQLite confirms no ticket references it. Committed files survive failed marker cleanup. An interrupted process can lose its in-memory draft fields, and startup recovery does not resume uncommitted saves automatically.

### Archive

The Archive reads a narrow metadata projection from the existing `stubs` table. Grid and Stack use the same virtualized collection and refresh on navigation focus or pull-to-refresh. Results sort by validation time and serial. Search trims input, debounces for 180 ms, and combines literal SQLite substring matching across title and location with the selected template. SQLite's default case handling is primarily ASCII.

Each mounted ticket resolves its photo through the existing permanent-image service. Classic thumbnails use native resize and decode error handling. Thermal thumbnails queue one bounded decode at a time and cache up to 800-pixel copies in the OS-managed cache, keyed by source filename, modification time, and size. The existing SVG grayscale and contrast filter runs on the cached copy. Saved-photo references remain unchanged. A missing image keeps its ticket visible.

The Archive routes by UUID to a read-only preview. Android OS backup behavior remains governed by the platform and app build configuration. The app's private documents storage has no explicit Android backup exclusion in `app.json`.

### Detail, editing, and export

Detail and edit routes will load through repository interfaces rather than reading SQLite directly. Edits will retain the stable ticket identifier and replace media only after a successful copy. Export will render the same ticket component at a fixed output size, capture it to PNG, and pass the resulting local file to the native share sheet.

### Offline-first constraint

All user content and operations remain local. No authentication, analytics, remote database, cloud storage, or backend boundary is planned for the MVP.
