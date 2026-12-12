# BISWAS MAYA AI

Expo React Native starter for the Maya assistant, based on the 73 supplied reference screenshots.

## Included in this first code drop

- Home dashboard with Maya assistant identity and quick actions
- Chat interface with local demo replies
- Scanner screen and scan-mode selector
- Voice assistant screen with demo session toggle
- Settings navigation for Theme, Appearance, Behaviour, Typing, Voice Guardian, Face Lock/App Lock, Emergency SOS, Permissions, Event triggers, Optional actions, Battery saver and Connectors
- Responsive native layout and bottom navigation

## Run locally

1. Install Node.js LTS and Expo tooling.
2. Clone this repository.
3. Run `npm install`.
4. Run `npx expo start`.
5. Use Expo Go for a development preview, or build a native Android package with EAS Build.

## Android APK build

Configure an EAS project, then run `eas build -p android --profile preview`. EAS may require a free account and project setup.

## Important implementation status

This is the first UI/navigation scaffold, not a finished production AI assistant. Chat replies are demo responses. Camera capture, speech recognition/synthesis, face authentication, SOS delivery, OAuth connectors, cloud sync, payments, booking, maps, push notifications and admin services still need provider configuration, backend implementation, permissions and testing. Do not store API secrets in the app; use a secure backend.

## Reference

The app structure and visual direction are based on the 73 Maya screenshots supplied by the project owner.
