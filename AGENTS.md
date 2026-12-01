# Repository Agent Instructions — 序程·安眠

This repository is a privacy-first Android sleep-sound observation app. Before changing product behavior, UI, data, or Android lifecycle code, read:

1. `docs/AI_PRODUCT_ENGINEERING_PLAYBOOK.md`
2. `docs/REDESIGN_V1.4_PRODUCT_BRIEF.md`
3. `docs/PRODUCT_SPEC.md`
4. `docs/VALIDATION_PLAN.md`
5. The role-specific skills in `.agents/skills/product-manager`, `.agents/skills/mobile-ui-ux`, `.agents/skills/android-architecture`, and `.agents/skills/qa-release`

## Mandatory working method

Treat every substantial change as a product-and-engineering task, not a code-edit request.

1. **Product manager:** state the user problem, target context, desired outcome, scope, non-goals, success measures, and user-visible failure costs.
2. **UX designer:** model the journey and all relevant states before layout; define information hierarchy, platform conventions, accessibility, responsive behavior, and motion.
3. **Architect:** define source-of-truth data, module ownership, lifecycle, time semantics, storage, concurrency, resource budgets, failure recovery, and migration.
4. **QA reviewer:** derive observable acceptance criteria and tests before implementation. Review the implementation independently against them.

Do not begin implementation until the four views have been reconciled in a short decision record. Do not ask the user to repeat constraints already documented.

## Non-negotiable product rules

- Local-first, offline, no ads, no account, no upload of audio. Do not add INTERNET permission without explicit approval.
- A user explicitly starts microphone monitoring. It runs only in a correctly declared foreground service with a visible ongoing notification and an immediate stop action.
- Never imply the app diagnoses, screens for, rules out, or grades sleep apnea. No AHI, hypopnea, apnea, oxygen, sleep-stage, or medical severity claims from microphone-only data.
- Preserve original PCM/WAV evidence locally. MP3 is a compressed **export copy**, never the only stored source.
- All charts, event markers, playback positions, and labels must derive from one session time model. Never infer elapsed time from array indices.
- Use monotonic elapsed time for duration and capture sequencing; use a persisted wall-clock anchor for human-readable local timestamps.
- Missing samples and capture gaps must remain visible as gaps. Never interpolate them into apparently normal data.
- No UI may show fake progress, stale monitoring status, or success before the underlying operation succeeds.
- Never silently delete, overwrite, migrate, or orphan a user's existing recordings.
- Keep dependencies small and justify every runtime dependency by user value and maintenance cost.

## UI quality floor

- Respect Android system bars, display cutouts, navigation modes, font scaling, and keyboard insets.
- Use a coherent token system for color, spacing, typography, radii, and motion. Avoid arbitrary one-off values.
- One dominant primary action per state; all controls have accessible names and adequate touch targets.
- Design loading, empty, permission-denied, low-storage, interrupted, exporting, playback, and recovery states—not only the happy path.
- Use actual Chinese copy and realistic data in previews and tests.
- Motion communicates state; it is subtle, battery-conscious, and reducible.
- Do not claim visual QA without inspecting screenshots from an emulator or target device.

## Architecture and reliability floor

- Keep UI, domain logic, persistence/parsing, audio capture, encoding/export, and playback responsibilities separate.
- Keep blocking file I/O, waveform extraction, MP3 encoding, and report aggregation off the main thread.
- Bound memory and work per frame; never decode an entire long audio file into RAM.
- Make audio export cancellable and report progress based on actual encoded bytes/samples.
- Ensure service shutdown flushes and closes files, repairs recoverable metadata, and records the final state.
- Use stable session IDs and explicit schema/version metadata for persisted data.
- Prefer pure Java/Kotlin domain functions that can be tested without Android framework objects.

## Release gate

A build is not accepted merely because Gradle produced an APK. Verify:

- core tests, parser/time-axis tests, waveform tests, MP3 round-trip/format tests, and static permission checks;
- APK package/version/signature/ABI/native library metadata;
- install/upgrade/data-preservation behavior;
- UI screenshots at compact width and 1.5x font scale;
- a real-device lock-screen foreground-service test and an overnight capture test before claiming field stability.

Report exactly what passed, what was not run, and what remains a user/device acceptance test.
