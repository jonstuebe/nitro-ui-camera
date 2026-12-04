import { createElement, useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import { CameraPermissions as NativeCameraPermissions, CameraView as NativeCameraView } from './CameraView.nitro'
import type {
  CameraFacing,
  CameraFlashMode,
  CameraMountError,
  CameraMountErrorCode,
  CapturedPicture,
  NativePermissionResponse,
  PermissionStatus,
} from './types/CameraTypes'

export type { CameraFacing, CameraFlashMode, CameraMountError, CameraMountErrorCode, CapturedPicture, PermissionStatus }

// Types

/** The camera permission, in the shape Expo's permission APIs use. */
export interface PermissionResponse {
  status: PermissionStatus
  /** `status === 'granted'`. */
  granted: boolean
  /** False once only the system Settings can grant it. */
  canAskAgain: boolean
  /** Always `'never'`: the camera permission doesn't expire. */
  expires: 'never'
}

export interface TakePictureOptions {
  /** JPEG quality, from 0 (smallest) to 1 (best). Default 1. Values outside are clamped. */
  quality?: number
}

/** What a `ref` on a {@link CameraView} gives you. */
export interface CameraViewRef {
  /**
   * Takes a picture with the view's current flash and zoom and writes it as
   * a JPEG to the app's cache directory. Rejects with a {@link CameraError}.
   * Take one picture at a time per view.
   */
  takePictureAsync(options?: TakePictureOptions): Promise<CapturedPicture>
}

export interface CameraViewProps extends Omit<SharedViewProps, 'children'> {
  /** Which camera to show. Default `'back'`. Switching restarts the preview, which calls `onCameraReady` again. */
  facing?: CameraFacing
  /** The flash for pictures. Default `'off'`. Ignored by cameras without one. */
  flash?: CameraFlashMode
  /** From 0 (no zoom, the default) to 1 (the camera's maximum; capped at 10x on iOS). Values outside are clamped. */
  zoom?: number
  /** Called each time the preview starts showing frames: on mount, after switching cameras, and after coming back on screen. */
  onCameraReady?: () => void
  /** Called when the camera can't start, or stops on an error. */
  onMountError?: (error: CameraMountError) => void
  ref?: Ref<CameraViewRef>
}

// Errors

/**
 * - `NOT_MOUNTED`: the view isn't on screen (the ref has no native view).
 * - `NOT_READY`: the camera isn't running or isn't showing frames yet. Wait for `onCameraReady`.
 * - `TIMEOUT`: the capture didn't finish within 15 seconds (Android).
 * - `CAPTURE_FAILED`: the camera or the file write failed.
 * - `PERMISSION_FAILED`: the permission couldn't be read or asked for, for
 *   example because the app doesn't declare it.
 */
export type CameraErrorCode = 'NOT_MOUNTED' | 'NOT_READY' | 'TIMEOUT' | 'CAPTURE_FAILED' | 'PERMISSION_FAILED'

/** Every rejection from this package. `message` is the native reason. */
export class CameraError extends Error {
  readonly code: CameraErrorCode

  constructor(code: CameraErrorCode, message: string) {
    super(message)
    this.name = 'CameraError'
    this.code = code
  }
}

/**
 * The native error's own message. Nitro prefixes it with the method
 * (`CameraView.takePicture(...): `) on iOS, and on Android it's the
 * exception's whole description, its class name and stack trace included.
 */
const nativeReason = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error)
  const firstLine = message.split('\n')[0] ?? message
  return firstLine.replace(/^\w+\.\w+\(\.\.\.\):\s*/, '').replace(/^[\w.$]+(Exception|Error):\s*/, '')
}

const captureCodes = ['NOT_READY', 'TIMEOUT', 'CAPTURE_FAILED'] as const

/** Native capture rejections start with `CODE: ` when the cause is known. */
const captureError = (error: unknown): CameraError => {
  const reason = nativeReason(error)
  const match = /^([A-Z_]+):\s*(.*)$/.exec(reason)
  const code = captureCodes.find((c) => c === match?.[1])
  return code === undefined ? new CameraError('CAPTURE_FAILED', reason) : new CameraError(code, match?.[2] ?? reason)
}

const clamp = (value: number, fallback: number): number =>
  Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : fallback

// Permissions

let permissions: NativeCameraPermissions | undefined
const getPermissions = (): NativeCameraPermissions => (permissions ??= new NativeCameraPermissions())

const toResponse = ({ status, canAskAgain }: NativePermissionResponse): PermissionResponse => ({
  status,
  granted: status === 'granted',
  canAskAgain,
  expires: 'never',
})

const callPermission = async (
  run: (p: NativeCameraPermissions) => Promise<NativePermissionResponse>,
): Promise<PermissionResponse> => {
  try {
    return toResponse(await run(getPermissions()))
  } catch (error) {
    throw new CameraError('PERMISSION_FAILED', nativeReason(error))
  }
}

/** The camera permission, without prompting. */
export const getCameraPermissionsAsync = (): Promise<PermissionResponse> => callPermission((p) => p.getPermission())

/**
 * Asks for the camera permission, prompting when the system still can, and
 * resolves with the answer. Already granted or permanently denied resolves
 * at once. Rejects with `PERMISSION_FAILED` when the app doesn't declare
 * the permission (see the README's native setup).
 */
export const requestCameraPermissionsAsync = (): Promise<PermissionResponse> =>
  callPermission((p) => p.requestPermission())

/**
 * The camera permission as React state: `[permission, request, get]`.
 * `permission` is `null` until the first read finishes; `request` and `get`
 * update it.
 */
export function useCameraPermissions(): [
  PermissionResponse | null,
  () => Promise<PermissionResponse>,
  () => Promise<PermissionResponse>,
] {
  const [permission, setPermission] = useState<PermissionResponse | null>(null)
  const mounted = useRef(true)
  const update = useCallback(async (read: () => Promise<PermissionResponse>) => {
    const response = await read()
    if (mounted.current) setPermission(response)
    return response
  }, [])
  const get = useCallback(() => update(getCameraPermissionsAsync), [update])
  const request = useCallback(() => update(requestCameraPermissionsAsync), [update])
  useEffect(() => {
    mounted.current = true
    get().catch(() => {})
    return () => {
      mounted.current = false
    }
  }, [get])
  return [permission, request, get]
}

// View

type NativeCameraViewProps = Omit<CameraViewProps, 'ref'>

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    NitroUICameraView: { view: NativeCameraView; props: NativeCameraViewProps }
  }
}

const NativeCameraViewHost = registerView('NitroUICameraView', () => new NativeCameraView(), {
  ...viewPropsSetters,
  facing: (view, facing) => {
    view.facing = facing ?? 'back'
  },
  flash: (view, flash) => {
    view.flash = flash ?? 'off'
  },
  zoom: (view, zoom) => {
    view.zoom = clamp(zoom ?? 0, 0)
  },
  onCameraReady: (view, onCameraReady) => {
    view.onReady = onCameraReady === undefined ? undefined : () => onCameraReady()
  },
  onMountError: (view, onMountError) => {
    view.onError =
      onMountError === undefined ? undefined : (error) => onMountError({ code: error.code, message: error.message })
  },
})

/**
 * A live camera preview: AVFoundation on iOS, CameraX on Android. The camera
 * runs while the view is on screen and stops when it's covered or removed.
 * It never asks for permission: call `requestCameraPermissionsAsync()` first,
 * or the view reports a `permission` mount error. Give it a size (`flex`, a
 * `height`, or a `width` with an `aspectRatio`).
 *
 * Take pictures through a ref: `ref.current?.takePictureAsync({ quality: 0.8 })`.
 */
export function CameraView({ ref, ...props }: CameraViewProps) {
  const native = useRef<NativeCameraView | null>(null)
  useImperativeHandle(
    ref,
    (): CameraViewRef => ({
      takePictureAsync: async (options = {}) => {
        const view = native.current
        if (view === null) throw new CameraError('NOT_MOUNTED', "The camera view isn't on screen.")
        try {
          const { uri, width, height } = await view.takePicture({ quality: clamp(options.quality ?? 1, 1) })
          return { uri, width, height }
        } catch (error) {
          throw captureError(error)
        }
      },
    }),
    [],
  )
  return createElement(NativeCameraViewHost, { ...props, ref: native })
}
