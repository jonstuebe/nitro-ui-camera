import { Android, iOS, type HybridObject } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'
import type {
  CameraFacing,
  CameraFlashMode,
  CameraMountError,
  CapturedPicture,
  NativePermissionResponse,
  TakePictureOptions,
} from './types/CameraTypes'

export * from '#nitro/CameraView'
export * from '#nitro/CameraPermissions'

/**
 * A live camera preview that takes pictures: AVFoundation on iOS, CameraX on
 * Android. Modelled on Expo's `CameraView`.
 *
 * The camera runs while the view is in a window. It never asks for
 * permission: call `requestCameraPermissionsAsync()` first, or the view
 * reports a `permission` error.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridCameraView' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridCameraView' } })
export declare class CameraView extends View {
  public constructor()
  facing: CameraFacing
  flash: CameraFlashMode
  /** From 0 (no zoom) to 1 (the camera's maximum). */
  zoom: number
  /** Called each time the preview starts showing frames. */
  onReady: (() => void) | undefined
  /** Called when the camera can't start, or stops on an error. */
  onError: ((error: CameraMountError) => void) | undefined
  /**
   * Takes a picture with the current flash and zoom. Rejects when the camera
   * isn't running or showing frames, or the capture doesn't finish in time.
   * The rejection's message starts with `NOT_READY:`, `TIMEOUT:` or
   * `CAPTURE_FAILED:` when the native side knows the cause.
   */
  takePicture(options: TakePictureOptions): Promise<CapturedPicture>
}

/**
 * The camera permission: `NSCameraUsageDescription` on iOS,
 * `android.permission.CAMERA` on Android.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridCameraPermissions' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridCameraPermissions' } })
export declare class CameraPermissions extends HybridObject {
  public constructor()
  /** The permission as it stands, without prompting. */
  getPermission(): Promise<NativePermissionResponse>
  /**
   * Asks for the permission, prompting when the system still can. Rejects
   * when the app doesn't declare it or there's no screen to prompt over.
   */
  requestPermission(): Promise<NativePermissionResponse>
}
