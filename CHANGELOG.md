# Changelog

## 0.1.0 — initial release

- `<CameraView />`: a live preview of the front or back camera with `flash` and `zoom`, `onCameraReady` and typed `onMountError` (`unavailable`, `permission`, `configuration`, `timeout`).
- `ref.takePictureAsync({ quality })`: a JPEG in the cache directory, with its upright width and height.
- Camera permission: `getCameraPermissionsAsync`, `requestCameraPermissionsAsync` and the `useCameraPermissions` hook, returning a `PermissionResponse`.
- Typed failures: every rejection is a `CameraError` with a `code` (`NOT_MOUNTED`, `NOT_READY`, `TIMEOUT`, `CAPTURE_FAILED`, `PERMISSION_FAILED`).
- iOS 16+ (AVFoundation) and Android 8.0 / API 26+ (CameraX 1.4).
