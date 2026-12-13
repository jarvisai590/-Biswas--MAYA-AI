# MAYA Android Assistant Setup

## What this build adds
- Declares an Android `ACTION_ASSIST` intent filter on MAYA's main activity.
- This makes MAYA eligible for the Android assistant role on devices whose system supports that role, because Android accepts apps that handle `android.intent.action.ASSIST`.
- In Android Settings, choose **Apps → Default apps → Digital assistant app** (wording varies by phone) and select **MAYA**. The assistant gesture/button can then launch MAYA.

## Important limitations
- This does **not** implement an always-listening hotword or a full `VoiceInteractionService`.
- A normal app cannot promise continuous background microphone access. Android applies foreground-service and while-in-use microphone restrictions; the exact behavior depends on Android version and OEM battery management.
- This is an assistant-entry integration, not proof that MAYA can yet hear a wake phrase while the screen is off.
- Calls, SMS, purchases, deleting data, and other sensitive actions must remain behind a clear confirmation or the relevant Android system UI.
- User approval in chat does not grant Android runtime/system permissions. The phone owner must grant them in Android settings.

## Verification
After generating/installing a fresh native Android build:
1. Open Android Settings and check whether MAYA appears under the Digital assistant app selector.
2. Select MAYA.
3. Press and hold the assistant gesture/button to verify that Android launches MAYA.
4. Test on the actual target device; some OEM builds expose different settings labels or restrict assistant roles.
