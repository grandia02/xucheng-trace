# 序程·安眠 Validation Plan

## 1. Evidence levels

Do not conflate:
1. Static/source inspection
2. Pure-Java unit tests
3. Host-JVM native/JNI smoke test
4. Android APK build and static artifact checks
5. Android emulator behavior and screenshots
6. Target Honor device behavior
7. Overnight field stability

A lower level never proves a higher one.

## 2. Automated tests

### Domain / time axis
- Parse session properties, metrics, event index and capture gaps.
- Validate session start/end and persisted timezone.
- Verify first/last chart buckets map to actual session start/end.
- Verify zero-data buckets remain empty.
- Verify an explicit capture gap masks its time bucket even when samples exist on either side.
- Verify event timestamps and gaps use the same session axis.
- Verify out-of-order legacy timestamps are flagged.

### Audio / export
- Build the LAME JNI shared library from the pinned upstream source.
- Run host-JVM JNI smoke test with a generated 16 kHz mono PCM WAV.
- Verify a valid MPEG audio frame sync is present.
- Verify MP3 output is materially smaller than source WAV.
- Verify source WAV remains unchanged.
- Verify cancellation and native-load errors are reported cleanly.

### Android build / artifact
- Verify package ID, version code/name and app label.
- Verify APK signature.
- Verify arm64-v8a native library packaging for the supported Honor handset target.
- Verify no INTERNET permission.
- Verify Android foreground microphone service declaration.
- Verify app icon and notification assets.
- Verify LAME license file and third-party notice are included in source release.

## 3. Manual UI acceptance

### Home / monitoring
- Start only after required permissions are granted.
- RUNNING state appears only after service actually starts.
- Pulse is subtle and stops when app is backgrounded or monitoring ends.
- Elapsed monitoring time does not jump when wall clock changes.
- Stop action closes audio resources and finalizes session metadata.

### Lock-screen / foreground service
- Lock phone while monitoring.
- Confirm the ongoing notification remains visible.
- Confirm notification opens the night-monitor view.
- Confirm notification stop action ends recording and finalizes files.
- Confirm screen is not kept awake by default.
- Repeat after reboot / process death if the service is expected to recover.

### Night report
- The integrated event track and sound curve share the same x-axis.
- First and last labels match the actual session interval.
- Midnight crossing and timezone formatting are correct.
- Gaps are visible as red duration segments and curve discontinuities.
- Zero-count hours remain present in hourly chart.
- Candidate events align with their displayed clock time.

### Clip preview
- Opening a WAV clip displays a preparing state immediately.
- Audio begins automatically after local MediaPlayer preparation.
- Waveform appears without blocking audio playback.
- Playhead moves continuously and elapsed/total time is visible.
- Dragging waveform seeks to the corresponding position.
- Completion, replay, error and dismissal release MediaPlayer resources.

### MP3 export
- Export action opens a destination picker with .mp3 extension.
- Output is MPEG Layer III, mono, 64 kbps target.
- File is materially smaller than the WAV source.
- Progress reflects actual encoding work.
- Cancel removes partial output where the document provider allows it.
- Original WAV remains available and unchanged.

## 4. Target device matrix

- Honor X70
- Honor 90 GT
- Android gesture navigation and three-button navigation
- Default font scale and 1.5x font scale
- Screen lock and notification permission allowed/denied
- Low storage and microphone permission denied
- Overnight recording, including midnight boundary

## 5. Release status

V1.4.0 code-level evidence:
- CoreLogicTest: 6 tests passed.
- SessionDataTest: timeline, timezone fallback, event and gap parsing passed.
- Host-JVM LAME JNI smoke test passed: 64,044-byte WAV produced a 16,704-byte MP3 (about 3.8× smaller).
- Android Gradle build passed in the verified run.
- APK identity: package `com.xucheng.anmian.v14`, versionCode 140, versionName 1.4.0.
- The first artifact verification run used an outdated source grep for the pre-integration chart component; the build itself succeeded. The workflow was corrected to verify the integrated NightOverviewView and is being rerun.

Not yet proven:
- Visual screenshot acceptance on a running emulator.
- Real Honor device lock-screen notification actions.
- Long overnight battery/thermal/storage behavior.
- Repeated install/update behavior with a stable release signing key.

Do not describe V1.4.0 as field-validated until the target-device checks are completed.
