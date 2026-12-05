// One screen that uses all of nitro-ui-camera and shows the results: the
// camera permission (functions and hook), a live preview with facing, flash
// and zoom, pictures with a thumbnail, and the typed failures.
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  type CameraFacing,
  type CameraFlashMode,
  type CameraMountError,
  CameraError,
  CameraView,
  type CameraViewRef,
  type CapturedPicture,
  getCameraPermissionsAsync,
  type PermissionResponse,
  requestCameraPermissionsAsync,
  useCameraPermissions,
} from 'nitro-ui-camera'
import { Image, ScrollView, ScrollViewContent, TapGestureRecognizer, Text, useColorScheme, useSafeAreaInsets, View } from 'nitro-ui-renderer'
import { ImageFactory, type Image as NativeImage } from 'nitro-ui-renderer/hybrids'

const flashModes: ReadonlyArray<CameraFlashMode> = ['off', 'on', 'auto']
const zoomSteps: ReadonlyArray<number> = [0, 0.5, 1]

const next = <A,>(values: ReadonlyArray<A>, current: A): A => values[(values.indexOf(current) + 1) % values.length]!

type Status =
  | { tag: 'hidden' }
  | { tag: 'starting' }
  | { tag: 'ready' }
  | { tag: 'failed'; error: CameraMountError }

const describeStatus = (status: Status): string => {
  switch (status.tag) {
    case 'hidden':
      return 'Camera: hidden.'
    case 'starting':
      return 'Camera: starting…'
    case 'ready':
      return 'Camera: ready.'
    case 'failed':
      return `Camera error (${status.error.code}): ${status.error.message}`
  }
}

const describePermission = (response: PermissionResponse | null) =>
  response === null
    ? 'Permission: …'
    : `Permission: ${response.status}, granted: ${response.granted ? 'yes' : 'no'}, can ask again: ${response.canAskAgain ? 'yes' : 'no'}`

const describeError = (error: unknown): string =>
  error instanceof CameraError ? `${error.code}: ${error.message}` : `Unexpected: ${String(error)}`

const loadThumbnail = (uri: string): NativeImage | undefined => {
  try {
    return ImageFactory.loadFromFile(decodeURIComponent(uri.replace(/^file:\/\//, '')))
  } catch {
    return undefined
  }
}

// UI pieces

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const onPressRef = useRef(onPress)
  onPressRef.current = disabled ? () => {} : onPress
  const gestures = useMemo(() => {
    const gesture = new TapGestureRecognizer()
    gesture.onTap = () => onPressRef.current()
    return [gesture]
  }, [])
  return (
    <View
      layout={{ flex: 1, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' }}
      style={{ cornerRadius: 12, background: 'rgba(120, 120, 128, 0.16)', opacity: disabled ? 0.5 : 1 }}
      gestureRecognizers={gestures}
    >
      <Text fontSize={16} color="#0a84ff">
        {label}
      </Text>
    </View>
  )
}

function Row({ children }: { children: React.ReactNode }) {
  return <View layout={{ flexDirection: 'row', gap: 8 }}>{children}</View>
}

function Section({ title }: { title: string }) {
  return (
    <Text fontSize={13} color={0x8e8e93ff} layout={{ marginTop: 12 }}>
      {title}
    </Text>
  )
}

function Line({ text }: { text: string }) {
  const colorScheme = useColorScheme()
  return (
    <Text fontSize={15} color={colorScheme === 'dark' ? 'white' : 'black'}>
      {text}
    </Text>
  )
}

// The screen

export function App() {
  const insets = useSafeAreaInsets()
  const colorScheme = useColorScheme()
  const camera = useRef<CameraViewRef>(null)
  // The last mounted camera's handle, kept after it hides: taking a picture
  // with it then is the NOT_MOUNTED path.
  const lastHandle = useRef<CameraViewRef | null>(null)
  const cameraRef = (handle: CameraViewRef | null) => {
    camera.current = handle
    if (handle !== null) lastHandle.current = handle
  }

  const [permission, requestPermission, getPermission] = useCameraPermissions()
  const [permissionLine, setPermissionLine] = useState('Use the buttons to read or ask for the permission.')
  const [status, setStatus] = useState<Status>({ tag: 'hidden' })
  const [facing, setFacing] = useState<CameraFacing>('back')
  const [flash, setFlash] = useState<CameraFlashMode>('off')
  const [zoom, setZoom] = useState(0)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('No picture yet.')
  const [picture, setPicture] = useState<{ picture: CapturedPicture; image: NativeImage | undefined; quality: number }>()

  const shown = status.tag !== 'hidden'
  // "Show and take now": take a picture as soon as the new view is mounted,
  // before it reports ready (the NOT_READY path).
  const [takeOnMount, setTakeOnMount] = useState(false)

  const run = (label: string, read: () => Promise<PermissionResponse>) => {
    read().then(
      (response) => setPermissionLine(`${label}: ${describePermission(response)}`),
      (error: unknown) => setPermissionLine(`${label} failed: ${describeError(error)}`),
    )
  }

  const take = (ref: React.RefObject<CameraViewRef | null>, quality: number) => {
    setBusy(true)
    const view = ref.current
    const attempt =
      view === null ? Promise.reject(new Error('Show the camera once first.')) : view.takePictureAsync({ quality })
    attempt.then(
      (taken) => {
        setPicture({ picture: taken, image: loadThumbnail(taken.uri), quality })
        setResult(`Took a ${taken.width}×${taken.height} picture: ${taken.uri}`)
      },
      (error: unknown) => setResult(`Couldn't take a picture: ${describeError(error)}`),
    ).finally(() => setBusy(false))
  }

  useEffect(() => {
    if (!takeOnMount || !shown) return
    setTakeOnMount(false)
    take(camera, 1)
  }, [takeOnMount, shown])

  return (
    <ScrollView layout={{ flex: 1 }} style={{ background: colorScheme === 'dark' ? 'black' : '#f2f2f7' }}>
      <ScrollViewContent
        layout={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, gap: 8 }}
      >
        <Text fontSize={28} color={colorScheme === 'dark' ? 'white' : 'black'}>
          nitro-ui-camera
        </Text>
        <Text fontSize={15} color={0x8e8e93ff}>
          A live preview: AVFoundation on iOS, CameraX on Android. The iOS simulator has no camera, so it shows an
          unavailable error.
        </Text>

        <Section title="PERMISSION" />
        <Line text={`useCameraPermissions: ${describePermission(permission)}`} />
        <Line text={permissionLine} />
        <Row>
          <Button label="Get" onPress={() => run('getCameraPermissionsAsync', getCameraPermissionsAsync)} />
          <Button label="Request" onPress={() => run('requestCameraPermissionsAsync', requestCameraPermissionsAsync)} />
        </Row>
        <Row>
          <Button label="Hook: get" onPress={() => run('hook get', getPermission)} />
          <Button label="Hook: request" onPress={() => run('hook request', requestPermission)} />
        </Row>

        <Section title="PREVIEW" />
        <Row>
          <Button
            label={shown ? 'Hide camera' : 'Show camera'}
            onPress={() => setStatus(shown ? { tag: 'hidden' } : { tag: 'starting' })}
          />
        </Row>
        <Line text={describeStatus(status)} />
        {shown && (
          <CameraView
            // A new permission state mounts a new camera, which starts with it.
            key={`camera-${permission?.status ?? 'unknown'}`}
            ref={cameraRef}
            layout={{ height: 360 }}
            style={{ cornerRadius: 12 }}
            facing={facing}
            flash={flash}
            zoom={zoom}
            onCameraReady={() => setStatus({ tag: 'ready' })}
            onMountError={(error) => setStatus({ tag: 'failed', error })}
          />
        )}
        <Row>
          <Button
            label={`Facing: ${facing}`}
            onPress={() => {
              setFacing(facing === 'back' ? 'front' : 'back')
              // The preview restarts on the other camera and reports ready again.
              if (shown) setStatus({ tag: 'starting' })
            }}
          />
          <Button label={`Flash: ${flash}`} onPress={() => setFlash(next(flashModes, flash))} />
          <Button label={`Zoom: ${zoom}`} onPress={() => setZoom(next(zoomSteps, zoom))} />
        </Row>

        <Section title="PICTURES" />
        <Row>
          <Button label="Take q=1" disabled={busy} onPress={() => take(camera, 1)} />
          <Button label="Take q=0.3" disabled={busy} onPress={() => take(camera, 0.3)} />
          <Button label="Take q=2" disabled={busy} onPress={() => take(camera, 2)} />
        </Row>
        <Row>
          <Button label="Take after hiding" disabled={busy || shown} onPress={() => take(lastHandle, 1)} />
          <Button
            label="Show and take now"
            disabled={busy || shown}
            onPress={() => {
              setStatus({ tag: 'starting' })
              setTakeOnMount(true)
            }}
          />
        </Row>
        <Row>
          <Button
            label="Take then hide"
            disabled={busy || !shown}
            onPress={() => {
              take(camera, 1)
              setStatus({ tag: 'hidden' })
            }}
          />
        </Row>
        <Line text={busy ? 'Taking a picture…' : result} />
        {picture !== undefined && <Line text={`Quality ${picture.quality}, thumbnail ${picture.image === undefined ? 'failed to load' : 'loaded'}`} />}
        {picture?.image !== undefined && (
          <Image
            image={picture.image}
            layout={{ height: 200 }}
            style={{ cornerRadius: 12 }}
            resizeMode="contain"
          />
        )}
      </ScrollViewContent>
    </ScrollView>
  )
}
