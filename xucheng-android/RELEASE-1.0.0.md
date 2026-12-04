# XUCHENG OS 1.0.0 — Product release

## Product direction
A local-first personal life operating system for reducing life-management burden and supporting body/life quality, capability growth, economic autonomy, family operations and life continuity/handover.

## Implemented in this release
- Multi-domain natural-language capture: a single item may be linked to BodyFix, MoneyFlow, Legacy, HomeFlow, SkillGarden, MindForge and Relation simultaneously.
- Capture-first interaction; tap the central dock button to open the editor, long-press it to invoke native Chinese speech recognition, then review and confirm before saving. No duplicate in-app voice/keyboard buttons.
- Compact capture editor: smart domain chips, record/task/reminder/event type selector, advanced date/time/amount/priority fields collapsed by default.
- Task lifecycle: open/completed state, completion timestamp and user-entered completion reply; re-open supported.
- Personal and Family local spaces, with spaceId isolation for records and legacy records.
- Detailed analytics: configurable 7/30/90/365-day ranges, activity trend, domain distribution, finance aggregates, body observation metrics, tags and data completeness.
- Android biometric unlock: device-bound Android Keystore AES-GCM wrapper, strong biometric prompt; master password remains the encryption root and fallback.
- Automatic encrypted backup: snapshot after every vault write, WorkManager periodic rolling backup, retention, optional user-selected SAF folder. Backup contents are already AES-GCM encrypted.
- Active reminder rules and native notifications through WorkManager; default important-only; quiet-hours fields reserved in policy data.
- AI Provider gateway: OpenAI-compatible local/private endpoint or HTTPS cloud endpoint, encrypted API key storage, explicit cloud consent, native HTTP bridge bypasses WebView CORS; private HTTP endpoints are limited to local/private hosts.
- Versioned vault migration from schema 3 to 4; preserves encrypted backup format v2 and existing data.

## Boundaries and future work
- Local AI means a user-configured local/LAN OpenAI-compatible inference service (e.g. Ollama/LM Studio/vLLM), not a bundled on-device LLM. No model is downloaded by the app.
- Cloud AI is off by default and requires explicit consent. Health, finance and Legacy text triggers an additional confirmation.
- Automatic backup copies encrypted snapshots to app-private storage and, if selected, a folder granted by Android Storage Access Framework. It does not silently upload to a cloud drive.
- Family space is a local workspace in this build; multi-device shared sync and role-based remote collaboration require a separately deployed sync server and are not represented as complete.
- Automatic detection of insurance contracts/subscriptions in other apps, health sensor ingestion, document OCR, full goal/project workflows, and life-handover release policies remain staged extensions.
- Fingerprint is a local convenience gate for the master password; it does not replace the master password or independently encrypt the data.
