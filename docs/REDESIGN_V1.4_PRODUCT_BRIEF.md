# 序程·安眠 V1.4.0 — Product Redesign Brief

## Product intent

序程·安眠 is a local-first Android sleep-sound observation and evidence-review tool. It helps a person understand what the phone microphone actually captured overnight, inspect candidate sound events, listen to relevant clips, and compare nights. It is not a sleep-stage tracker or medical diagnostic device.

## Confirmed user feedback

1. Audio clips are exported as large WAV files; provide compressed MP3 export.
2. Preview takes too long to become audible; playback needs immediate feedback, a waveform, and a visible seek/progress state.
3. The report lacks one intuitive whole-night visual overview.
4. Some chart time labels do not match the monitoring interval.
5. During monitoring, the user needs an unmistakable state indicator and simple continuation/stop controls, including a lock-screen-accessible control path.

## Core product journey

Prepare phone → start monitoring → lock phone / leave app → see persistent system monitoring status → reopen / end safely → review a complete night overview → inspect event → preview with waveform and progress → export compressed MP3 → compare nights / add diary.

## V1.4 Must ship

- A clear home state for not-started, permission-blocked, preparing, monitoring, degraded, stopping, interrupted, and completed.
- A low-light in-app night-monitor view with subtle status animation, elapsed time, signal state, and one-tap stop. It must not keep the screen awake by default.
- A persistent foreground-service notification with minimal lock-screen-safe information, an action to reopen the monitor, and an immediate stop action. Android's system lock screen remains controlled by Android; the app does not replace it.
- A single session time model. Capture order and duration use monotonic elapsed time anchored to a wall-clock start. All chart x positions, event positions, labels, and playback metadata derive from session timestamps.
- Full-night overview: session start/end, valid capture duration, capture gaps, event markers, and a full-night sound-level curve. Missing data remains visibly missing.
- A clip player with cached waveform peaks, tap/drag seeking, play/pause, elapsed/total time, and clear preparing/playing/paused/completed/error states.
- MP3 export at a documented mono bitrate (default 64 kbps) using an LGPL-licensed LAME encoder. WAV remains the local lossless source and is still available as an advanced export.
- Export progress and cancellation; encoding runs off the main thread.
- Local-first operation; no network permission; no automatic audio upload.
- A coherent dark forest-green design system with low visual noise, high legibility, restrained motion, and robust system insets.

## Explicit non-goals

- No sleep score, sleep-stage inference, apnea count, AHI, hypopnea claim, oxygen estimate, or diagnosis.
- No cloud account, cloud backup, analytics SDK, ads, or network dependency.
- No full rewrite to Flutter or an unnecessary UI framework.
- No automatic all-night screen-on lock-screen animation. The Android lock screen is system-owned; use a public, low-detail ongoing notification plus an optional in-app night view.
- No destructive upgrade or silent migration. V1.4 uses a distinct application ID until a stable release signing key and migration path are established.

## Design decisions

| Decision | Choice | Reason |
|---|---|---|
| Internal event audio | 16 kHz / 16-bit / mono PCM WAV | Lossless evidence and stable analysis source |
| Export format | MP3, 64 kbps mono | Practical size reduction and broad compatibility |
| Preview path | Play local WAV directly | Do not wait for MP3 conversion to hear a clip |
| Waveform | Compute/cache amplitude envelope off main thread | Fast first preview and low memory use |
| Chart timeline | Epoch timestamps anchored to monotonic capture clock | Correct labels and proportional x-axis |
| Whole-night view | Timeline + event markers + sound-level curve + gaps | One source-of-truth visual summary |
| Lock-screen control | Ongoing foreground notification with open/stop actions | Respects Android lock-screen/security rules |
| Night animation | Subtle in-app pulse, no default screen-on | Clear state without wasting battery |
| Architecture | Native Java + small modular components + LAME shared library | Preserve current stack and avoid framework rewrite |

## Success measures

- The entire session interval is represented by the chart; first and last x-axis labels equal the session's actual start and end (within one sample window).
- Event markers fall at the corresponding wall-clock times on the same timeline.
- A gap in metrics is rendered as a visible discontinuity, not interpolated.
- Opening a local clip shows its player immediately; playback begins after local MediaPlayer preparation without waiting for MP3 encoding.
- The player displays a waveform, current position, total duration, and seek response.
- MP3 export is a valid MPEG Layer III file, mono, 16 kHz input, 64 kbps target; a one-minute export is materially smaller than the source WAV (target at least 3× smaller).
- The ongoing notification remains visible while monitoring; its stop action ends capture and finalizes data.
- No data is deleted or overwritten by installation of V1.4.
- Build, unit tests, static checks, and artifact inspection pass. Real Honor-device and overnight tests remain explicitly labelled until run.

## Risks / open technical validation

- Verify LAME's selected encoder source, LGPL notices, native ABI and 16 KB page-size compatibility.
- Verify 64 kbps MP3 at 16 kHz is supported by the selected LAME build and by target playback devices.
- Verify the foreground service and notification actions on the user's Honor devices / OS build.
- Verify waveform generation on long event clips stays within memory and latency budgets.
- Verify timezone changes, wall-clock corrections, and midnight-crossing sessions.


## Reference-product review

Sleep Secret on F-Droid was reviewed as a product and interaction reference for the night overview, event timeline, waveform-based clip review, local recording workflow and report structure. Those patterns informed the requirements, but this project keeps its own forest-green visual language, native Android implementation, data model and interaction details. No Sleep Secret source code, assets or branding were copied. Its published project license is GPL-3.0; the V1.4 MP3 encoder is separately sourced from LGPL-2.0 LAME and carries its own notices.
