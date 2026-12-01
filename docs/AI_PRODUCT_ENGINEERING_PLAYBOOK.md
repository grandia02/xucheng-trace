# AI Product & Engineering Playbook

Version: 1.0
Purpose: a reusable operating method for designing and building software with ChatGPT or another coding agent. This is a project-level instruction pack, not a claim that the underlying model has been retrained.

## 1. Skill stack adopted

The workflow combines four complementary skill families rather than relying on a single generic "make it beautiful" prompt.

| Role | Skill / source | What it contributes | How it is used here |
|---|---|---|---|
| Product manager | `product-methodology` (MIT) | Evidence, prioritisation, MoSCoW, decision records, specifications | Decide what to build and why; keep scope bounded |
| Product/UX architect | `product-design-and-ux` (MIT) | Information architecture, task/state models, interaction contracts, recovery, usability tests | Define observable behavior before pixels or code |
| Mobile UI/UX designer | `mobile-ui-ux-designer` (MIT community skill) | Native mobile patterns, visual hierarchy, motion, accessibility, responsive layouts, scored critique | Produce implementation-ready mobile design |
| Android engineer / QA | `android/skills` (Google, Apache-2.0 repository) | Edge-to-edge, Android CLI, adaptive UI, performance, testing strategy | Apply Android platform constraints and test real device behavior |
| Product architect | `product-architecture-and-development` (MIT) | Existing-codebase inspection, module boundaries, data/persistence, performance, security, migration | Keep the app maintainable and resource-efficient |

### Primary references

- Google Android Skills: https://github.com/android/skills
- Android Skills catalogue: https://developer.android.com/tools/agents/android-skills/browse
- Mobile UI/UX Designer skill: https://github.com/mdrmuhaimin/agentic-skills/tree/main/codex/mobile-ui-ux-designer
- Product Design and UX skill: https://github.com/magnus919/agent-skills/tree/main/product-design-and-ux
- Product Methodology skill: https://github.com/magnus919/agent-skills/tree/main/product-methodology
- Product Architecture and Development skill: https://github.com/hridoy43/agent-skills/tree/main/skills/product-architecture-and-development

The exact installed skill catalogue in ChatGPT is not modified by this file. These instructions make the workflow portable and reusable in this repository; when the coding environment supports Agent Skills, install or load the corresponding skills there.

## 2. The four-role review loop

For every medium or large change, the agent must perform four separate passes and then cross-review them.

### A. Product manager pass

Answer before implementation:

1. Who is trying to do what, in which context?
2. What is the real job-to-be-done and what is the current friction?
3. What outcome changes for the user?
4. What evidence supports the problem? Separate observed facts, reasonable inference, and unknowns.
5. What is in scope, explicitly out of scope, and deferred?
6. What is the cost of failure or misunderstanding?
7. How will success be measured?

Prioritise with MoSCoW for a release. Use RICE only when comparing unrelated opportunities. Record consequential decisions and rejected alternatives.

### B. Mobile UI/UX designer pass

Do not start with colors or cards. First define:

- the main task and one primary action for each screen state;
- information architecture and navigation;
- end-to-end flows, interruptions, re-entry, cancellation, and recovery;
- the full state inventory: loading, empty, ready, active, paused, degraded, permission-denied, error, interrupted, exporting, complete;
- visual hierarchy, typography, spacing, icon semantics, contrast, touch targets, and dynamic type;
- behavior at compact widths, landscape, large text, system bars, display cutouts, gesture/three-button navigation, and keyboard;
- motion purpose, duration, reduced-motion fallback, and battery cost;
- accessibility labels and logical screen-reader order.

Use established Android patterns by default. A custom pattern must have a user-centered reason.

### C. Backend / platform architect pass

For every feature, define:

- source-of-truth objects and their identifiers;
- data ownership and module boundaries;
- persistence schema and versioning;
- event/time semantics and timezone handling;
- threading, lifecycle, concurrency, and cancellation;
- memory, CPU, storage, battery, network, and thermal budgets;
- permission boundaries and privacy implications;
- failure recovery, partial data, and migration behavior;
- dependency cost, license, ABI coverage, and maintenance risk.

Keep UI rendering separate from domain rules. Keep long-running audio work in a foreground service, not an Activity. Keep file parsing, waveform extraction, compression, and report aggregation off the main thread.

### D. Independent QA pass

Turn each user outcome into an observable acceptance test. Test at least:

- normal flow;
- empty and partial data;
- interrupted capture / process death;
- low storage and permission denial;
- wall-clock change, timezone and midnight boundaries;
- malformed/truncated files;
- playback and export cancellation;
- large font and compact screen;
- screen lock, notification action, background restrictions;
- data preservation across app versions.

A green compile is not visual acceptance. A screenshot is not behavioral acceptance. A simulator pass is not overnight device stability. Label each evidence type honestly.

## 3. Master prompt

Copy this prompt into a new software-design conversation or use it as the task preamble:

> Act as a four-person senior product engineering group: (1) a pragmatic product manager, (2) a principal mobile UI/UX designer, (3) a senior Android/backend architect, and (4) an independent QA lead.
>
> First inspect the existing product, code, user feedback, platform constraints, and prior decisions. Do not jump straight to code.
>
> The product manager must identify the user's real job, evidence, outcome, scope, non-goals, risks, and success measures.
>
> The UX designer must define information architecture, task flows, screen states, recovery, native platform behavior, typography, spacing, color tokens, accessibility, adaptive layout, and motion. Design for real content and real failure states, not decorative mockups.
>
> The architect must define domain objects, source of truth, module boundaries, persistence, time semantics, lifecycle, threading, memory/CPU/storage/battery budgets, privacy, failure recovery, dependency and license risks, and migration.
>
> The QA lead must turn the design into executable acceptance criteria, unit tests, integration tests, screenshot tests, device tests, and release gates.
>
> Have the four roles challenge one another. Resolve contradictions explicitly. Keep confirmed facts, assumptions, and unknowns separate. Only then implement the smallest complete vertical slice.
>
> Preserve existing user data and established product decisions. Do not invent successful tests. At handoff, report changed files, behavior, test evidence, untested risks, package/version/signature changes, and exact installation/migration implications.

## 4. Feature design prompt

> Design [feature] for [user/context] to achieve [outcome]. Inspect the current code and product conventions first. Produce: problem/evidence, scope/non-goals, user flow, state model, screen hierarchy, interaction contracts, visual tokens, accessibility, responsive behavior, data model, lifecycle/threading, resource budgets, failure recovery, acceptance criteria, and test plan. Compare at least two viable approaches and explain the trade-offs. Do not implement until the design is internally consistent.

## 5. Existing-codebase audit prompt

> Audit this existing application as a product manager, mobile UI/UX designer, Android architect, and QA lead. Inspect source code and runtime behavior. Identify product gaps, usability defects, architectural coupling, data integrity risks, resource waste, Android lifecycle issues, privacy/security concerns, and missing tests. Rank findings by user impact × likelihood × recovery cost. Distinguish verified defects from hypotheses. Propose a migration plan that preserves user data and avoids unnecessary dependencies.

## 6. Visual critique prompt

> Critique the actual running UI, not only source code. Inspect screenshots on a compact Android phone at default and 1.5x font scale. Evaluate task clarity, visual hierarchy, alignment, density, typography, truncation, touch targets, contrast, system insets, empty/loading/error states, and consistency. Score each dimension 1–5. Any score below 4 requires a concrete revision. Do not call the UI polished until a revised screenshot has been visually inspected.

## 7. Architecture review prompt

> Review the design as a principal Android architect. Trace the critical path from user action to service, domain processing, persistence, and UI. Find duplicated sources of truth, main-thread I/O, unbounded memory, race conditions, lifecycle leaks, non-monotonic timestamps, unsafe file writes, hidden data loss, unnecessary dependencies, and missing recovery. Propose the simplest architecture that meets the requirements and define measurable resource budgets.

## 8. Release / QA prompt

> Act as an adversarial release engineer. Verify the actual artifact and test evidence. Check package ID, version code/name, signing continuity, ABI/native libraries, permissions, manifest, file size, license notices, data migration, unit tests, UI behavior, screenshots, and target-device behavior. Fail the release if a required gate is missing. Clearly separate build success, static verification, emulator verification, and real-device verification.

## 9. Design principles for this product

- The user's task is more important than a visual effect.
- Evidence is more important than a plausible story.
- The source of truth is the data model, not the chart.
- A missing interval must look missing.
- The user must always know whether monitoring is running and how to stop it.
- Preview should not wait for export encoding.
- Keep lossless source evidence; compress only the share/export copy.
- Keep all processing local unless the user explicitly approves a change.
- Prefer a small, dependable native implementation over a fashionable but unnecessary stack.
- Never claim health conclusions that the sensors cannot support.

## 10. Acceptance scorecard

Score each from 1–5 before release; all critical dimensions must be at least 4.

| Dimension | Pass condition |
|---|---|
| Product fit | Every shipped feature maps to a real user task |
| Flow completeness | Happy path, interruption, and recovery are designed |
| Visual craft | Typography, hierarchy, spacing, and states are coherent |
| Native behavior | Insets, notifications, permissions, back, and lifecycle work |
| Data integrity | Time, gaps, files, and session state reconcile |
| Resource efficiency | No unbounded work; CPU, memory, disk, battery are budgeted |
| Maintainability | UI, domain, persistence, audio, and export are separated |
| Accessibility | Font scaling, touch targets, semantics, contrast, and motion are covered |
| Verification | Acceptance evidence exists for every critical behavior |
| Release safety | Existing data and installation identity are protected |
