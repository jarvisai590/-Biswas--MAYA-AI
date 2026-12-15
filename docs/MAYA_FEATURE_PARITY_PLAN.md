# MAYA feature-parity implementation plan

This plan tracks the Android app against the original MAYA 5.2.74 reference supplied by the project owner. It is an implementation plan, not a claim that the original APK's proprietary code or models may be copied. Recreate compatible behaviour with independently implemented, redistributable components.

## Release constraints

- Android app only for this release.
- Minimum Android version: Android 7.0 / API 24.
- Primary acceptance device: OPPO CPH2083 running Android 9 / API 28.
- Keep all sensitive actions permission-gated and visibly user-confirmed.
- Never describe a feature as working until it passes a physical-device test.

## Feature parity tracker

| Priority | Feature | Current repository evidence | Work / acceptance criteria | Status |
|---|---|---|---|---|
| P0 | App launch, onboarding and dashboard | App.js contains intro flow, animated orb and dashboard | Match supplied MAYA intro/welcome/permission sequence; test Skip, sound, Back and all navigation buttons on API 24 and API 28 | Needs device QA |
| P0 | Permissions and status | Expo camera, image picker, speech recognition and notifications are configured | Replace any informational-only permission rows with real OS permission requests; show granted/denied/permanently-denied state; request only at point of use | Audit required |
| P0 | Bengali AI chat and history | Gemini chat/API and local chat history are present | Verify send, streaming/loading, retry, errors, persistence, clear history and API-key handling on device | Needs device QA |
| P0 | Bengali voice input/output | expo-speech-recognition and audio playback dependencies; README documents ElevenLabs output | Verify microphone permission, Bengali recognition, playback, stop/cancel, interruption and echo handling on Android 9; provide clear fallback when offline | Needs device QA |
| P1 | Voice Guardian / echo handling | src/voiceGuardian.js is imported by App.js | Verify echo suppression does not swallow user speech; test speaker and earpiece; expose a clear listening/speaking state | Needs tests |
| P1 | Foreground wake phrase | App.js uses wake-phrase refs; README says foreground-only | Make start/stop state explicit and robust to app backgrounding, screen lock, permission denial and speech-service failure. Do not claim always-on/lock-screen activation | Needs audit + device QA |
| P1 | Agent task planning | api/agent.js validates an allowlist and requires confirmation | Test multi-step plans, clarification, malformed model output, denied actions and resume/retry; never auto-send SMS or place calls | Needs tests |
| P1 | Phone actions | src/deviceActions.js supports dialer, SMS composer, app links, Settings, alarm/timer, web search and HTTPS links | Test each supported action on Android 9; add truthful unsupported-state messages; never silently claim an action succeeded | Needs device QA |
| P1 | Camera and gallery vision | expo-image-picker and vision API are present | Verify camera/gallery permission and image selection; show preview; upload only after explicit Analyze; handle cancel/network errors | Needs device QA |
| P1 | Screen understanding | Native MediaProjection service is present; README says Android 10+ only | Keep screen capture disabled on Android 7–9; test consent, foreground notification, stop action and explicit Analyze on Android 10+ | Platform-limited |
| P2 | Memory, notes, skills and macros | App.js imports companion, backup and agent modules; README documents local/cloud storage | Verify create/edit/delete, persistence, backup/restore and account isolation; test without cloud configuration | Needs device QA |
| P2 | Offline voice / local models | No evidence in current package manifest of bundled wake-word or speech models | First establish model licence, size, ABI and RAM requirements. Add only redistributable models with explicit download/storage controls and a cloud/Android speech fallback | Not implemented |
| P2 | Voice Guardian / offline wake-word engine | No verified licensed model artifact or Android-native runtime integration in this branch | Implement an opt-in foreground detector first; measure CPU, battery and false activations on low-end hardware; never run hidden background recording | Not implemented |
| P2 | Visual polish and original interaction details | Current app has a light blue/white dashboard and animated orb | Compare every supplied reference screen; align spacing, typography, icons, motion, onboarding progress and accessibility labels | Needs visual QA |

## Implementation sequence

1. **Stability and permission audit:** inventory every interactive control and permission; fix inert buttons and permission-state handling first.
2. **Core voice loop:** make Bengali listen → transcript → response → speak → stop reliable on Android 9; test echo guard and app lifecycle.
3. **Agent and phone action reliability:** automated unit tests for plan validation and action allowlists, then physical-device checks with explicit confirmation.
4. **Vision and platform gates:** camera/gallery on API 24+, screen capture only where supported; make unsupported features visibly disabled with an explanation.
5. **Memory, backup and visual parity:** test persistence and restore, then compare onboarding/dashboard/settings against the supplied reference.
6. **Optional local models:** evaluate independently licensed wake-word/TTS/STT models only after the core app passes acceptance.

## Required test matrix

- Android 7 / API 24: install, launch, onboarding, chat, microphone, speech input, voice playback, camera/gallery, navigation, notes and backup.
- Android 9 / API 28 (owner's device): full P0/P1 flows, background/foreground transitions, denied permissions, no-network mode and low-memory recovery.
- Android 10+: separately test MediaProjection consent, notification and stop flow.
- Architectures: arm64-v8a and armeabi-v7a APK install/start smoke tests.
- Release gate: CI build success is not device acceptance. Record device model, Android version, tested actions and failures before sharing a release APK.

## Current known platform boundaries

- Android 7–9 cannot use the app's current MediaProjection screen-sharing flow as implemented; screen capture must remain unavailable there.
- The wake phrase is foreground-only; it is not an always-on system hotword.
- Accessibility integration is limited to approved global navigation actions; it does not read screen contents.
- Agent actions are allowlisted and require confirmation; they do not perform private-app automation or silent transactions.
- Original MAYA assets/models must not be extracted and redistributed without permission. Build compatible behaviour from licensed components instead.
