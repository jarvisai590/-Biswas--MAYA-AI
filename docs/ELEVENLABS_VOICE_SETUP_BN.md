# MAYA ElevenLabs Voice Setup (বাংলা)

MAYA chat replies can be spoken using the selected ElevenLabs voice.

- Voice ID: `bAflOx3qWJ0dSskWpOUH`
- Model: `eleven_multilingual_v2`
- API endpoint: `/api/tts`

## Required Vercel setting

In the Vercel project settings, add the environment variable:

- Name: `ELEVENLABS_API_KEY`
- Value: your ElevenLabs API key (keep it private; never put it in the app or GitHub)

Enable it for Production and Preview as needed, then redeploy the website/API. The Android app calls this server endpoint; the API key remains on Vercel.

## App behavior

- Maya replies are spoken automatically when voice output is enabled (speaker icon in chat toggles it).
- Bengali speech input remains the existing microphone button.
- Voice output requires network access and ElevenLabs account quota/credits.
- This change adds source code only. Build and physical-device playback testing are separate steps.
