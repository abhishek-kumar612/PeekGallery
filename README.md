# PeekGallery

<img src="assets/peekgallery-color-icon.png" alt="PeekGallery icon" width="96" height="96">

PeekGallery brings an Instagram Reels–style swipe experience to the videos already on your Android phone. Browse your folders, save favourites, and swipe through videos offline.

## Features

- Browse folders, **All** videos, or **Favourites**.
- Swipe up or down, tap to pause, and pinch to zoom.
- Choose playback speed, portrait full screen, or Auto scroll from the player.

## Getting started

Requires Node.js 22.13+ (Node 22), pnpm, and an Android device or emulator. For a local build, set up Android Studio and the Android SDK.

```sh
pnpm install --frozen-lockfile
pnpm android
pnpm dev
```

For an Expo cloud development build, run `pnpm build:dev`, install the APK, then run `pnpm dev`.

## Android preview APK

The preview APK runs without Metro. If you forked the project, remove the existing EAS project ID from [`app.json`](app.json) and link your own project with `npx eas-cli@latest init` first.

```sh
pnpm build:preview
```

## Contributing

Issues and pull requests are welcome. For playback bugs, include your device model and steps to reproduce.

## License

See the [MIT license and copyright notice](LICENSE).
