---
name: qa-release
description: Create adversarial acceptance tests and verify Android builds, behavior, screenshots and release safety.
---

# QA & Release Skill

Translate each user-visible outcome into a reproducible acceptance test.

Cover:
- parser and domain unit tests;
- timestamp ordering, midnight, timezone changes, clock corrections and capture gaps;
- audio playback, waveform seek, MP3 validity, export progress and cancellation;
- permission denial, low storage, interrupted recording, process death and foreground notification actions;
- compact display, 1.5x font scale, insets, accessibility and screenshot comparison;
- APK ID, version, signature continuity, ABIs, native libraries, permissions and data migration.

Separate evidence into: source/static check, unit test, successful build, emulator behavior, real-device behavior, and overnight field test. Never claim a higher evidence level than was actually performed. Fail a release when required data-preservation or privacy checks are missing.
