# nitro-ui-camera

A live camera preview for NitroUI apps on iOS and Android: front and back cameras, flash, zoom, still pictures and camera permission.

Modelled on [`expo-camera`](https://docs.expo.dev/versions/latest/sdk/camera/)'s `CameraView`, with a plain React and Promise API.

## Platforms

| Platform | Minimum | Built on |
| --- | --- | --- |
| iOS | 16.0 | AVFoundation (`AVCaptureSession`, `AVCapturePhotoOutput`) |
| Android | 8.0 (API 26) | CameraX 1.4 (`PreviewView`, `ImageCapture`) |

Requires NitroUI 0.3 (`nitro-ui-renderer` >= 0.3.0), `nitro-core` 1.0 alpha and React 19.

## Install

```sh
bun add nitro-ui-camera
# or
npm install nitro-ui-camera
```

Then link the native module and rebuild the app:

```sh
bun run nitro-ui prepare
bun run nitro-ui ios      # or: bun run nitro-ui android
```

`nitro-ui prepare` links every dependency whose `nitro.json` is a bare Nitro module, so nothing else needs registering.

## Native setup

The camera needs its permission declared on both platforms. No entitlements, delegates or activity initializers are needed.

### iOS: `ios/<App>/Info.plist`

Required. iOS terminates the app if it asks for the camera without this key; `requestCameraPermissionsAsync` rejects instead of prompting when it is missing.

```xml
<key>NSCameraUsageDescription</key>
<string>Take pictures with the camera.</string>
```

### Android: `android/app/src/main/AndroidManifest.xml`

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.CAMERA" />
  <!-- Keeps the app installable on devices without a camera. -->
  <uses-feature android:name="android.hardware.camera" android:required="false" />
  ...
</manifest>
```

The package's `android/build.gradle` adds CameraX (`camera-core`, `camera-camera2`, `camera-lifecycle`, `camera-view` 1.4.2) to the NitroUI runtime library for you.

## Usage

```tsx
import { useRef, useState } from 'react'
import { CameraError, CameraView, type CameraViewRef, useCameraPermissions } from 'nitro-ui-camera'
import { Text, View } from 'nitro-ui-renderer'

export function CameraScreen() {
  const camera = useRef<CameraViewRef>(null)
  const [permission, requestPermission] = useCameraPermissions()
  const [ready, setReady] = useState(false)

  if (permission === null) return null
  if (!permission.granted) {
    // Call requestPermission() from a button; when canAskAgain is false, send people to Settings.
    return <Text>Camera access: {permission.status}</Text>
  }

  const take = async () => {
    try {
      const picture = await camera.current?.takePictureAsync({ quality: 0.8 })
      console.log(picture?.uri, picture?.width, picture?.height)
    } catch (error) {
      if (error instanceof CameraError && error.code === 'NOT_READY') return // wait for onCameraReady
      throw error
    }
  }

  return (
    <View layout={{ flex: 1 }}>
      <CameraView
        ref={camera}
        layout={{ flex: 1 }}
        facing="back"
        flash="auto"
        zoom={0}
        onCameraReady={() => setReady(true)}
        onMountError={(error) => console.warn(error.code, error.message)}
      />
    </View>
  )
}
```

The view must have a size: `flex`, a `height`, or a `width` with an `aspectRatio`. An `aspectRatio` alone gives it no height.

## API

### `<CameraView />`

A live camera preview. The camera runs while the view is in a window and stops when its screen is covered, closed or the app goes to the background. It never asks for permission: request it first, or the view reports a `permission` mount error. A view mounted before the permission was granted doesn't retry; remount it (for example with a `key` that includes the permission status).

Props (plus the usual view props such as `layout`, `style` and `gestureRecognizers`; it takes no children):

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `facing` | `'front' \| 'back'` | `'back'` | Switching restarts the preview, which calls `onCameraReady` again. |
| `flash` | `'off' \| 'on' \| 'auto'` | `'off'` | Flash for pictures. Ignored by cameras without one (most front cameras). |
| `zoom` | `number` | `0` | 0 (none) to 1 (the camera's maximum; capped at 10x on iOS). Clamped. |
| `onCameraReady` | `() => void` | | Each time the preview starts showing frames: on mount, after switching cameras, after coming back on screen. |
| `onMountError` | `(error: CameraMountError) => void` | | The camera couldn't start, or stopped on an error. |
| `ref` | `Ref<CameraViewRef>` | | Takes pictures. |

#### `CameraViewRef.takePictureAsync(options?: TakePictureOptions): Promise<CapturedPicture>`

Takes a picture with the view's current flash and zoom, writes it as a JPEG to the app's cache directory (`<caches>/Camera/<uuid>.jpg`) and resolves with:

```ts
interface CapturedPicture {
  uri: string    // file:// URI
  width: number  // pixels, upright (rotation applied)
  height: number
}
```

`options.quality` is the JPEG quality from 0 to 1 (default 1, clamped). Take one picture at a time per view. Rejects with a `CameraError`: `NOT_MOUNTED`, `NOT_READY`, `TIMEOUT` or `CAPTURE_FAILED`.

#### `CameraMountError`

```ts
interface CameraMountError {
  code: 'unavailable' | 'permission' | 'configuration' | 'timeout'
  message: string
}
```

- `unavailable`: the device has no camera facing that way. The iOS simulator has none at all.
- `permission`: the app isn't allowed to use the camera.
- `configuration`: the system refused the camera (another app holds it, a device policy) or it failed while running.
- `timeout` (Android): the camera opened but sent no frames within 10 seconds. It stays open, so `onCameraReady` still follows if frames arrive late.

### Permission

#### `getCameraPermissionsAsync(): Promise<PermissionResponse>`

The camera permission, without prompting.

#### `requestCameraPermissionsAsync(): Promise<PermissionResponse>`

Asks for the camera permission, prompting when the system still can. Already granted, or permanently denied, resolves at once. Rejects with `PERMISSION_FAILED` when the app doesn't declare the permission (see Native setup) or, on Android, when there's no screen to show the dialog over.

#### `useCameraPermissions(): [PermissionResponse | null, request, get]`

The permission as React state. It reads the permission on mount (`null` until then); `request()` and `get()` return the new response and update the state.

```ts
interface PermissionResponse {
  status: 'granted' | 'denied' | 'undetermined'
  granted: boolean        // status === 'granted'
  canAskAgain: boolean    // false once only the system Settings can grant it
  expires: 'never'
}
```

### Errors

Every rejection is a `CameraError` with a `code` and the native reason as `message`:

| `code` | When |
| --- | --- |
| `NOT_MOUNTED` | The ref's view isn't on screen any more. |
| `NOT_READY` | The camera isn't running or isn't showing frames yet. Wait for `onCameraReady`. |
| `TIMEOUT` | The capture didn't finish within 15 seconds (Android). |
| `CAPTURE_FAILED` | The camera or the file write failed. |
| `PERMISSION_FAILED` | The permission couldn't be read or asked for. |

### Exported types

`CameraViewProps`, `CameraViewRef`, `CameraFacing`, `CameraFlashMode`, `CameraMountError`, `CameraMountErrorCode`, `CapturedPicture`, `TakePictureOptions`, `PermissionResponse`, `PermissionStatus`, `CameraErrorCode`, and the `CameraError` class.

## Platform differences and limitations

- **iOS simulator**: has no camera. The view reports an `unavailable` mount error; use a device.
- **Android emulator**: a back camera set to a host webcam (`hw.camera.back=webcam0`) often never sends frames, so the view reports a `timeout` mount error (with a hint) and captures fail. Set the AVD's back camera to "Emulated", or use a device. The front camera is unaffected.
- **Ready and capture timeouts** exist on Android only (10 s for the first frames, 15 s for a capture). iOS's `AVCaptureSession` reports its failures as `configuration` errors instead.
- **Zoom**: Android maps 0–1 linearly to CameraX's zoom range. iOS maps it to the device's zoom factors and caps the maximum at 10x, past which a wide camera's digital zoom is only blur.
- **Camera choice**: both platforms use the primary wide-angle camera on each side; there's no lens selection (ultra-wide, telephoto).
- **Orientation**: pictures come out upright for the screen's orientation. iOS writes the sensor pixels with an EXIF orientation; Android rotates the pixels before writing, so its files have none. `width` and `height` are upright on both.
- **Android permission tracking**: Android doesn't say whether a denied permission can still prompt, so `canAskAgain` follows the react-native-permissions approach (a denial while a rationale was due, or a second denial, means "don't ask again"), kept in SharedPreferences.
- **Not included** (compared with expo-camera): video recording, barcode scanning, the torch, `pictureSize`, mirroring, `onPictureSaved`, base64 and EXIF output, and pausing the preview.

## Expo equivalent

This package covers the picture-taking subset of `expo-camera`: `<CameraView facing flash zoom onCameraReady onMountError />`, `ref.takePictureAsync({ quality })`, `Camera.getCameraPermissionsAsync`, `Camera.requestCameraPermissionsAsync` and `useCameraPermissions`. Mount errors carry a typed `code` in addition to the message.

## License

MIT
