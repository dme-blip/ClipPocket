# ClipPocket — Android APK (Capacitor)

This zip contains the complete **Capacitor 7 Android project** for **ClipPocket** (`com.clippocket.app`), pre-synced with the compiled ad-free web app (`dist/`), custom ClipPocket launcher icons, and bundled open test media samples.

## Option 1: Build APK with Android Studio (Local)

1. Extract this zip folder.
2. Open the `android/` subfolder in **Android Studio** (or run `npx cap open android` after `npm install`).
3. Wait for Gradle sync to finish.
4. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. Your installable APK will be saved at:
   `android/app/build/outputs/apk/debug/app-debug.apk`

## Option 2: Build APK Automatically on GitHub (No Android Studio Needed)

1. Push the extracted project to a GitHub repository.
2. Open the **Actions** tab on GitHub.
3. Run the **Build Android APK** workflow (`.github/workflows/build-apk.yml`).
4. When the run finishes (~2 minutes), download the **ClipPocket-debug-apk** artifact zip and install `app-debug.apk` on your Android phone.

## Rebuilding Web Changes

```bash
npm install
npm run cap:sync
```

Then rebuild the APK in Android Studio or via Gradle (`cd android && ./gradlew assembleDebug`).
