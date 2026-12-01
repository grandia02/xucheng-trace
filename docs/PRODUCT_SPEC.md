# 序程·安眠 Product Specification

## 1. Product definition

A local-first Android tool for observing overnight acoustic activity, preserving reviewable sound evidence, and helping a person understand what the phone microphone captured. It is not a sleep-stage tracker, medical device, or diagnostic service.

## 2. Primary user jobs

- Start and stop an overnight recording intentionally.
- Know with confidence whether monitoring is actually active.
- Lock the phone and let the foreground service continue safely.
- Review the whole session on one coherent timeline.
- Locate candidate sound events and play their original clips quickly.
- Export a compact MP3 copy for sharing while retaining the original WAV.
- Review recording gaps and signal quality instead of mistaking missing data for silence.

## 3. Product principles

1. Local-first and offline by default.
2. The user owns the microphone lifecycle and can stop monitoring immediately.
3. Raw evidence is immutable; transformations create export copies.
4. One session time model is shared by every visualization.
5. Missing data is explicit and never presented as normal silence.
6. Sound observations are not medical conclusions.
7. Prefer reliable native Android behavior over unnecessary frameworks.

## 4. Information architecture

### Tonight
- Current monitoring state, elapsed duration, live sound level, candidate count.
- One primary action: start when inactive; stop when active.
- Optional low-light night-monitor view while active.
- Clear microphone, notification, storage and battery prerequisites.

### Night report
- Session start/end and duration.
- One integrated overview: event markers and sound-level curve share the same real-time axis.
- Capture gaps visibly interrupt the curve and are marked on the timeline.
- Hourly candidate distribution includes zero-count hours.
- Event list with type, timestamp, duration, completeness and waveform preview.

### Clip player
- Original local WAV is the preview source.
- Preview starts automatically after asynchronous local preparation.
- Waveform envelope, playhead, elapsed/total time and drag-to-seek.
- Export MP3 action; compression never blocks preview.

### History
- Night-by-night list, duration, candidate counts and diary.
- CSV/report export and explicit deletion confirmation.

### Settings
- Microphone and notification permissions.
- Local storage and retention controls.
- Privacy explanation and medical-use boundary.

## 5. State model

Monitoring states:
- NOT_STARTED
- PERMISSION_REQUIRED
- PREPARING
- RUNNING
- DEGRADED
- STOPPING
- COMPLETE
- INTERRUPTED
- FAILED

Player states:
- LOADING
- READY
- PLAYING
- PAUSED
- COMPLETED
- ERROR

Export states:
- DESTINATION_SELECTION
- ENCODING
- COPYING
- COMPLETE
- CANCELLED
- FAILED

Each state must have an explicit user-visible message and valid next actions. The UI must not infer RUNNING merely from a previous button tap; it must reflect the foreground service's actual state.

## 6. Domain objects

- NightSession: stable session ID, schema version, start/end epoch, monotonic duration, original timezone, state, valid capture duration.
- MetricPoint: epoch timestamp, dBFS, peak and signal-quality metadata.
- AcousticEvent: stable event ID, type, start/end timestamp, confidence/completeness metadata, local source WAV path.
- CaptureGap: detected timestamp, estimated duration and reason.
- AudioAsset: immutable source WAV and derived export MP3.
- DiaryEntry: optional user-authored context.

## 7. Time semantics

- Capture sequencing and elapsed duration are derived from Android monotonic elapsed realtime.
- At session start, persist one wall-clock epoch anchor and timezone ID.
- Every sample timestamp is computed from the wall-clock anchor plus monotonic elapsed delta.
- Session end is computed the same way.
- Chart x positions, labels, event positions and hourly bins use the persisted session time range and timezone.
- A clock correction or timezone change must not reorder capture samples.
- Out-of-order legacy data is surfaced as a timestamp anomaly, not silently repaired.

## 8. Audio policy

- Capture source: local PCM WAV, 16 kHz, 16-bit, mono for candidate event clips.
- Preview: play source WAV directly using asynchronous MediaPlayer preparation; waveform extraction runs on a worker thread.
- Export: LAME MPEG Layer III, 64 kbps mono, 16 kHz. The export is a separate file and never replaces source audio.
- Export must report real progress, support cancellation, and clean up partial output.
- No audio is uploaded; no network permission is requested.

## 9. Platform behavior

- Foreground microphone service with required Android permissions and ongoing notification.
- Notification exposes a low-detail reopen action and immediate stop action.
- Optional in-app night view uses a restrained pulse and does not keep the screen awake by default.
- Android owns the actual lock screen; the app does not draw over or replace it.
- Handle system bars, display cutouts, gesture/three-button navigation and font scaling.

## 10. Medical and privacy boundary

The app observes microphone sound only. It does not measure airflow, respiratory effort, oxygen saturation, body position, or sleep stages. It must not calculate AHI, count apneas/hypopneas, diagnose, rule out, or assign medical severity to sleep apnea. Candidate event labels must remain explicitly acoustic and non-clinical.
