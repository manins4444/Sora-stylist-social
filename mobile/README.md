# Salon Sora for iPhone

Native Expo client for the Salon Sora stylist social app. Stylists sign in with the same staff code and PIN, see today's book, capture before-and-after photos or short videos, collect a signed consent, pick a caption, and hand the reel or photos to Instagram through the iOS share sheet.

The web app on Render stays the source of truth. This folder does not change the Render deploy.

## Why a native client

The capture APIs already return JSON. A native client is a better fit than wrapping the web UI:

- `expo-camera` uses the iPhone camera pipeline, including tap-for-photo and hold-to-record.
- The after shot can keep a faint native overlay of the before still.
- Instagram sharing uses the system share sheet with a local file, which is more reliable than `navigator.share` inside a WebView.
- Session cookies are a poor fit for React Native, so the phone stores a bearer token from the same login.

## Run

```bash
npm install
npx expo start
```

The app calls `https://sora-stylist-social.onrender.com`. For a local Next.js server:

```bash
EXPO_PUBLIC_API_URL=http://127.0.0.1:3000 npx expo start
```

The live Render API must include the mobile auth update (`issueToken: true` on login, bearer sessions, `/api/today`) before a production phone build can sign in. Until that deploy lands, point the app at a local server that has this branch.

Native uploads send an `expo-file-system` `File` in `FormData`. Expo SDK 58 `fetch` rejects the older React Native `{ uri, name, type }` part. Protected photos download with `File.downloadFileAsync` and an `Authorization` header, then the ghost overlay and share sheet use the local file.

## Permissions

The iOS build asks for camera, microphone, and photo library access. Videos are recorded muted, matching the web camera. The microphone prompt is still required by iOS when the camera session can record video.

## Checks

```bash
npm test
npm run typecheck
npx expo-doctor
npx expo export --platform ios
```

## TestFlight

This repo does not submit to Apple. To produce a TestFlight build you still need:

1. An Apple Developer Program team.
2. Bundle id `com.salonsora.stylist` (or a replacement you own) registered on that team.
3. An Expo account, then `npx eas-cli@latest init` in this folder so `extra.eas.projectId` is a real id.
4. iOS credentials: `npx eas-cli@latest build --platform ios --profile preview` (or production), letting EAS create a distribution certificate and provisioning profile.
5. App Store Connect app record, then `npx eas-cli@latest submit --platform ios` only when you are ready. Do not submit from this task.

`eas.json` already has development, preview, and production iOS profiles.
