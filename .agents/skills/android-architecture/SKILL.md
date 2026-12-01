---
name: android-architecture
description: Design maintainable, reliable, resource-efficient Android app architecture and lifecycle behavior.
---

# Android Architecture Skill

Trace the full path from user action through UI, domain logic, services, persistence and feedback.

Define:
- domain objects, stable IDs, source of truth and schema version;
- UI / domain / data / service / audio / export boundaries;
- foreground-service lifecycle, permission model, notification actions and process-death recovery;
- monotonic time for elapsed duration, persisted wall-clock anchor for labels, and explicit timezone;
- bounded memory, CPU, disk, battery, thread and thermal budgets;
- local-first privacy and minimal dependency/license footprint;
- safe file writes, cancellation, flush/close, recovery and data migration.

Never perform long file I/O, waveform extraction, audio encoding or report aggregation on the main thread. Missing data must remain missing. Do not infer time from array indexes. Preserve source evidence and make export transformations non-destructive.
