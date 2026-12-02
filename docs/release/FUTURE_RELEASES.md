# Ephemera — Repeatable Android Release & Update Procedure

This guide documents how to ship future standalone Android updates (`v1.0.1`, `v1.1.0`, `v2.0.0`, etc.) without breaking in-place upgrades or risking user memories.

## Non-Negotiable Compatibility Invariants

Every future Android release **must** preserve:

1. **Android Package Identifier:** `com.accelvivas.ephemera` (never change).
2. **Release Signing Key:** Keep using the same EAS-managed Android keystore associated with `@accelvivas/ephemera` (`projectId: 818b1d85-07c5-4345-830a-c9ef99dd5165`). Changing the signing key prevents in-place APK upgrades and would force users to uninstall (erasing local memories).
3. **Database Schema Migrations:** Only add forward-compatible SQLite migrations in `src/database/migrations.ts` (`PRAGMA user_version`). Never drop or recreate the `tickets` table or alter existing `serial_number`, `validated_at`, or `image_uri` references.
4. **Private Storage Layout:** Keep permanent photographs under `Paths.document/images/` using relative `images/<id>.<ext>` references.

## Signing-Key Retention Strategy

- The Android release keystore is generated and managed securely by EAS Credentials under the `accelvivas` Expo account.
- Never commit `.jks`, `.keystore`, `credentials.json`, passwords, or tokens to Git (enforced by `.gitignore`).
- Back up the EAS Android keystore and its credentials into a secure offline password manager / encrypted vault using `npx eas-cli@latest credentials --platform android` so the signing identity can always be restored if needed.

## Version Progression

- `v1.0.0` (`versionCode: 1`) — Initial standalone Android release.
- `v1.0.1` (`versionCode: 2`) — Bug fixes and minor patches.
- `v1.1.0` (`versionCode: 3`) — Backwards-compatible features.
- `v2.0.0` (`versionCode: 4`) — Major changes with forward SQLite migrations.

Always increment `expo.android.versionCode` strictly by `+1` (or higher integer) in `app.json` for every distributable APK.

## Release Checklist

1. Update `expo.version` and increment `expo.android.versionCode` in `app.json` (and `version` in `package.json`).
2. Run verification checks:
   ```bash
   npx tsc --noEmit
   npx expo lint
   npx expo-doctor
   npx expo install --check
   node scripts/verify-seal.cjs
   ```
3. Commit and push the verified release commit to `main` (never force-push).
4. Build the signed standalone APK via EAS:
   ```bash
   npx eas-cli@latest build --platform android --profile release-apk
   ```
5. Download the generated APK as `Ephemera-v<version>-android.apk` outside the tracked source tree (or in a gitignored path) and generate `Ephemera-v<version>-android.apk.sha256`.
6. Verify the APK signature, manifest, and in-place upgrade over the previous signed version on an Android test device (confirming existing memories, serial numbers, and photos remain intact).
7. Publish `Ephemera-v<version>-android.apk` and `Ephemera-v<version>-android.apk.sha256` to GitHub Releases under tag `v<version>`, and update `README.md` release links.
