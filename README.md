# BISWAS MAYA AI

MAYA is a companion project with an Expo SDK 54 Android app, a responsive website, and a shared Gemini chat endpoint.

## Current application
- Android app: Expo SDK 54 / React Native 0.81.
- Website: responsive MAYA landing page at the Vercel root route.
- AI chat: Gemini through the server-side /api/chat endpoint.
- Local Android chat history and a local Notes screen.
- Voice features are intentionally excluded from this build. No microphone permission or speech packages are included.
- Android and website currently share the AI endpoint, but account login and cross-device sync are not yet wired into the user interfaces.

## Secure cloud data foundation
This repository includes:
- supabase/schema.sql: profiles, memories, notes, conversations and messages with Row Level Security.
- api/data.js: authenticated per-user data API. It validates the Supabase access token and never accepts a client-supplied user ID.
- .env.example and docs/CLOUD_SETUP_BN.md: environment and Supabase setup instructions.

Cloud data is not active until a Supabase project is configured, the SQL is applied, and Login/Signup plus sync are connected in both clients. Do not describe cloud memory as live before those steps and end-to-end tests are complete.

## Vercel environment variables
Required:
- GEMINI_API_KEY
- SUPABASE_URL
- SUPABASE_ANON_KEY

Never put the Gemini key or Supabase service-role key in frontend code, Expo public variables, or GitHub.

## Expo environment variables
For local Android development, configure:
- EXPO_PUBLIC_MAYA_API_URL
- EXPO_PUBLIC_SUPABASE_URL
- EXPO_PUBLIC_SUPABASE_ANON_KEY

The Supabase anon key is designed for client use when Row Level Security is enabled. Never expose the service-role key.

## Local development
```bash
npm install
npx expo start
```

## Android APK
The GitHub Actions workflow can build an Android APK. Open the Actions tab and download the artifact from a successful run. A successful cloud build must still be installed and tested on a physical Android device before release.

## Current limitations
- Login/Signup UI and token lifecycle are not yet wired into Android and website.
- Shared cloud memory, notes, and conversation synchronization are not yet enabled in the clients.
- Visual Hub, character/personality controls, and the complete Stonic-inspired navigation still need implementation and device/browser validation.
- Voice is intentionally out of scope.
