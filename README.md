# BISWAS MAYA AI

MAYA AI is a companion project with an Expo SDK 54 Android app, a responsive web experience, and a shared server-side Gemini chat endpoint.

## Web experience

- Responsive dark galaxy-inspired MAYA landing page.
- Animated orb, product sections, and floating chat panel.
- Bengali and English chat through the existing `/api/chat` endpoint.
- Browser-local chat history using localStorage.
- The website is served from `api/index.js`; the Vercel root route serves the website.

## Android app

- Expo SDK 54 / React Native.
- Android application ID: `com.biswas.mayaai`.
- Local chat history, speech recognition and speech playback are being developed.
- The mobile app calls the same `/api/chat` endpoint.

## Vercel deployment

1. Import this repository into Vercel.
2. In Vercel Project Settings → Environment Variables, set `GEMINI_API_KEY`.
3. Deploy the project.
4. The website is served at `/` and the chat API at `/api/chat`.

Never put Gemini API keys or other private credentials in frontend code, the Android app, or GitHub source files.

## Current limitations

- Website chat history is stored only in that browser. It does not yet sync with Android or another browser.
- Secure user registration/login and cross-device memory require an authentication provider and database; they are not claimed as implemented yet.
- Voice experience depends on browser/device speech support and is not part of this first website release.
- Android features must be tested on a physical device before calling the app production-ready.

## Android APK

The repository's GitHub Actions workflow can build an Android APK. Open the Actions tab, select the Android build workflow, and download its artifact after a successful run.

## Local development

```bash
npm install
npx expo start
```
