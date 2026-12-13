# BISWAS MAYA AI

Expo SDK 54 / React Native Android app for the Maya assistant, based on the 73 supplied reference screenshots.

## Current app screens

- Home dashboard and quick actions
- Chat interface (currently demo replies; live AI provider is not configured)
- Scanner screen (camera capture is not wired yet)
- Voice assistant screen (speech services are not configured yet)
- Settings, privacy, automation and connector preference screens

## Build an Android APK with GitHub Actions

Every push to `main`, and every manual workflow run, starts the **Build Android APK** workflow.

1. Open the repository's **Actions** tab.
2. Select **Build Android APK**.
3. Wait for the workflow to finish successfully.
4. Open the completed run and download the `maya-ai-android-apk` artifact.
5. Extract the ZIP and install the APK on an Android device.

The workflow generates the native Android project with Expo Prebuild, builds a release APK using Gradle, and stores the APK as a GitHub Actions artifact for 14 days. No computer or local Android Studio installation is needed for this cloud build.

## Local development

```bash
npm install
npx expo start
```

## Android app identity

- App name: BISWAS MAYA AI
- Android application ID: `com.biswas.mayaai`
- Expo SDK: 54

## Implementation status

This repository is an actively developing app scaffold, not yet a complete production AI assistant. Chat replies are local demo responses. Live AI requires a provider and a secure backend; camera scanning, speech recognition/synthesis, face authentication, SOS delivery and third-party OAuth connectors still require native integration, provider configuration and device testing.

Never put private API keys or OAuth client secrets in the mobile app source. Use GitHub/hosting secrets and a secure backend for credentials.


## Live Gemini chat setup

The mobile app calls a secure server endpoint; the Gemini key must never be embedded in the APK.

1. Import this repository into Vercel and deploy it. The `api/chat.js` file becomes `/api/chat`.
2. In Vercel Project Settings → Environment Variables, add `GEMINI_API_KEY` with the key from Google AI Studio. Redeploy after adding it.
3. Copy the deployed project URL (for example, `https://your-project.vercel.app`).
4. In GitHub repository Settings → Secrets and variables → Actions → Variables, add a repository variable named `MAYA_API_URL` with that URL (no trailing slash).
5. Run the **Build Android APK** workflow again and download the new artifact.

The API endpoint accepts chat history and returns a Gemini response. Do not commit API keys, paste them into source code, or send them in chat.

## Features not yet implemented

The cinematic animated intro/orb, live speech recognition and speech synthesis, native scanner, Android device automation, and Windows PC companion are not yet implemented in this repository. The existing Voice and Scanner screens are UI placeholders. PC control will require a separately installed Windows companion and explicit user approval for each sensitive operation.