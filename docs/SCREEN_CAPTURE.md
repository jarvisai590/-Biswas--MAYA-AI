# MAYA consent-based Android screen sharing

## How it works

1. Open **Visual Hub → Start Screen Sharing**.
2. Android displays its system MediaProjection consent dialog. The user must approve each session.
3. A native foreground service captures a reduced-size frame locally every 2.5 seconds and shows an ongoing Android notification.
4. MAYA keeps the latest frame in app memory. Frames are not continuously uploaded to Gemini.
5. The user taps **Analyze Current Screen** to send the current frame to the configured MAYA Vision API.
6. Stop sharing from the in-app Stop button or the Android foreground notification's **Stop sharing** action.

## Privacy and safety

- No screen capture begins without Android's explicit MediaProjection approval.
- The foreground service notification remains visible while capture is active.
- The app has a visible Stop control and the notification has a Stop action.
- Screen frames are captured locally; Gemini receives a frame only after the user taps Analyze.
- The app does not attempt to bypass Android secure-window protections.
- The service is not a hidden recorder and is not started at boot.

## Compatibility and limitations

- Uses Android MediaProjection, available on Android 10 and newer.
- Android asks for consent for each new session.
- The captured frame is reduced to a maximum width of 720 pixels and JPEG-compressed.
- The service captures a current frame for user-requested analysis; it is not continuous AI interpretation or automatic UI clicking.
- Physical testing is still required on TECNO KE5 / Android 10, including consent, notification, orientation changes, battery use, and Stop behavior.
- A new native Android build is required; this module is not available in an already-installed APK or Expo Go.
