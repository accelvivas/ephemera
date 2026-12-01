# Ephemera architecture

## Phase 02 baseline

- Expo SDK 58 with Continuous Native Generation; native folders stay generated and uncommitted.
- Expo Router owns navigation. Route files live only in `src/app`.
- Strict TypeScript and the `@/` alias cover application code under `src`.
- A single token module establishes semantic color, typography, spacing, radius, and layout values without introducing a UI framework.
- Safe-area handling is provided at the root and used by every screen that reaches device edges.
- Runtime-loaded, locally packaged Google Font files provide Instrument Serif, Inter, and IBM Plex Mono consistently in Expo Go while the splash screen prevents a typography flash.
- Focused UI primitives cover screen layout, headers, buttons, filters, fields, empty states, and guarded unavailable states.
- The root Stack owns Archive, Customizer, seal, detail, and edit navigation. Native Back pops the Stack; direct-entry fallbacks navigate safely to Archive.

## Planned boundaries

The following structure is the architecture target for later phases. These modules are not implemented in Phase 01.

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

Ticket templates will be pure React Native presentation components fed by a normalized `TicketRenderModel`. A shared render surface will be used by live preview, archive thumbnails, detail views, and off-screen PNG capture. Screen-specific controls and persistence will stay outside the renderer so exports cannot drift visually from the in-app ticket.

### Persistence and media

SQLite will be the source of truth for ticket metadata, template configuration, archive order, and schema versions. Imported or captured photographs will first be copied into an application-owned permanent directory; the database will store stable relative paths rather than temporary picker or camera URIs. Repository operations will coordinate file and row lifecycle so deletion and failed saves can be recovered safely.

### Draft and sealing

A feature-scoped draft store will own unsaved customization state. Tear-to-Seal will validate the complete draft, persist the owned image and ticket record as one application operation, and only then clear the draft. Gesture progress remains transient UI state and will never be persisted as ticket data.

### Detail, editing, and export

Detail and edit routes will load through repository interfaces rather than reading SQLite directly. Edits will retain the stable ticket identifier and replace media only after a successful copy. Export will render the same ticket component at a fixed output size, capture it to PNG, and pass the resulting local file to the native share sheet.

### Offline-first constraint

All user content and operations remain local. No authentication, analytics, remote database, cloud storage, or backend boundary is planned for the MVP.
