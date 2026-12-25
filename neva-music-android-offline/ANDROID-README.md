# Neva Music Android (offline)

This branch packages the existing Next.js/React player as a local Capacitor Android app. The online API routes and PostgreSQL-backed admin/site features are intentionally excluded from the Android static build. Local library data uses IndexedDB.

## Build
GitHub Actions runs on pushes to `android-offline` or manually via Actions → Build Neva Music APK → Run workflow. Download `neva-music-debug-apk` from the workflow run's Artifacts section.

## Important
The current project uses browser file inputs for manually selecting audio files on Android. This build does not automatically scan the device library. Verify file selection and playback on the target Android device. The browser's IndexedDB quota and Android WebView file access behavior may vary by device. This is a debug APK, not a Play Store-signed release.
