# nitro-ui-camera

`package/` is the published npm package; `example/` is a NitroUI app that uses it.

## Layout

- `package/src/CameraView.nitro.ts`: the Nitro specs (`CameraView`, a native view, and `CameraPermissions`). `package/src/types/CameraTypes.ts`: the spec's types. `package/src/index.ts`: the public API (the React `CameraView` component, permission functions and hook, `CameraError`).
- `package/ios/`: Swift (`HybridCameraView`, `CameraSession`, `PhotoCapture`, `HybridCameraPermissions`). `package/android/src/main/java/com/margelo/nitro/nitroui/camera/`: Kotlin (`HybridCameraView`, `CameraBinding`, `CameraPermission`).
- `package/nitrogen/generated/`: generated bindings. Committed and shipped; never edit by hand.
- `package/nitro.json`: cxxNamespace `nitroui::camera`, Swift module `NitroCamera`, Kotlin package `com.margelo.nitro.nitroui.camera`.
- `package/android/build.gradle`: CameraX, applied by NitroUI to its runtime library.
- Native capture rejections start with `NOT_READY:`, `TIMEOUT:` or `CAPTURE_FAILED:`; `index.ts` turns that prefix into the `CameraError` code. Keep the prefixes when changing those messages.

## Regenerate nitrogen

After changing the spec or `nitro.json`:

```sh
cd package
bun install
bun run specs        # nitrogen . --out nitrogen/generated
bun run typecheck
```

Commit the regenerated `nitrogen/generated/`.

## Example app

The example depends on `"nitro-ui-camera": "file:../package"`. Bun copies a `file:` dependency, so reinstall after changing the package:

```sh
cd example
rm -rf node_modules/nitro-ui-camera && bun install   # runs nitro-ui prepare
bun run typecheck
bun run nitro-ui ios --build-only
bun run nitro-ui android --build-only
```

The iOS simulator has no camera; test the preview and pictures on a device. Native builds are large (about 13 GB). Remove `example/.nitro/build`, `example/.nitro/android`, `example/android/app/build`, `example/android/.gradle`, `example/ios/build` and the `CameraExample-*` DerivedData folder when done.

## Checks before a release

- `bun run typecheck` in `package/` and `example/`.
- Both native builds pass.
- `npm pack --dry-run` in `package/` lists the spec, `src/index.ts`, `ios/`, `android/`, `nitrogen/generated/`, `nitro.json`, `Package.swift`, `README.md` and `LICENSE`, and nothing else.
- `package/README.md` is a copy of the root `README.md`.
