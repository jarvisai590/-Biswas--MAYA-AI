# BISWAS MAYA AI

MAYA is an Android-first AI companion. **Current development and release scope: Android mobile app only, with Android 7.0 (API 24) as the minimum target.** The companion website is outside the current release scope.

## Features implemented in code
- Expo SDK 54 Android app with intro, animated MAYA orb, Gemini chat and local history.
- Bengali speech recognition and ElevenLabs multilingual voice output.
- Supabase email authentication and account-scoped cloud chat history.
- Account-scoped cloud notes, user-added memories, Character profile and Skills settings (after the SQL setup below).
- Local JSON backup and restore for chat, notes, memories, character, custom Markdown skills and voice preferences (Memory → Backup & Restore).
- User-created Markdown skills with per-skill enable/disable, deletion, and safe prompt guidance in chat.
- Optional foreground-only “Hey Maya” wake phrase session; not an always-on or lock-screen hotword.
- Saved task macros that replay a task through MAYA Agent planning, with per-action confirmation.
- Camera capture and user-selected gallery screenshots analyzed through Gemini Vision, plus an opt-in one-photo facial-expression check that reports uncertainty rather than claiming to know a user's feelings.
- Agent task planning with explicit confirmation for allowlisted Android intents (dialer, SMS composer, selected apps, HTTPS URLs, Android Settings, Clock alarm and timer review screens).
- Daily local reminder notification and a Your World dashboard.
- Current release target is the Android mobile app; website work is out of scope for this development phase.

## Required service configuration
Vercel Environment Variables:
- `GEMINI_API_KEY`
- `ELEVENLABS_API_KEY`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Expo environment variables:
- `EXPO_PUBLIC_MAYA_API_URL=https://mayaai10.vercel.app`
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

Never add Gemini, ElevenLabs, or Supabase service-role secrets to client code or GitHub.

## Supabase setup
1. Create a Supabase project and enable email authentication.
2. Run `supabase/schema.sql` in the SQL Editor.
3. Run `supabase/migrations/20261213_companion_settings.sql` in the SQL Editor.
4. Add the Vercel variables above and redeploy.
5. For an Android release build, configure the three Expo public variables in the EAS build environment.

The same Supabase project and user account must be used on Android and the website for cloud data to sync. The app retains local-only mode when cloud configuration is absent.

## Local development
```bash
npm install
npx expo start
```

## Android packaging
The repository contains EAS preview APK configuration. APK creation and physical-device verification are separate steps and are intentionally not run as part of the current coding update.

## Known limitations before device acceptance
- Live Screen Sharing is implemented with Android MediaProjection consent and a foreground notification. Frames are captured on-device; they are sent to Gemini only when the user explicitly taps Analyze Current Screen. Android version/device behavior still requires physical-device verification. Always-on or lock-screen wake word is not implemented; the optional wake phrase works only while the app remains in the foreground.
- The Agent only executes the allowlisted Android intents shown in the app, with a separate confirmation for each action; it is not unrestricted autonomous control.
- Website Agent currently plans tasks; it does not control the user's phone.
- Cross-device cloud features require the Supabase SQL setup and environment variables above.
- Microphone permission is requested only when the user starts voice input; notification permission is requested only when the user enables reminders. Audio playback is released when the app screen is unmounted.
- Voice playback, notifications, permissions, camera and Android 10 behaviour must be verified on the target phone.
