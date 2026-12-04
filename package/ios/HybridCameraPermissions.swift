internal import AVFoundation
internal import Foundation
internal import NitroModules

/// The camera permission, read and asked through `AVCaptureDevice`. iOS
/// prompts once: after any answer, a denial can only be changed in Settings.
final class HybridCameraPermissions: HybridCameraPermissionsSpec {
  private var pendingRequest: (any Promise<NativePermissionResponse>)?

  private static var current: NativePermissionResponse {
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized: return NativePermissionResponse(status: .granted, canAskAgain: true)
    case .notDetermined: return NativePermissionResponse(status: .undetermined, canAskAgain: true)
    // `.restricted` is a device policy (parental controls, MDM): the app can't ask.
    default: return NativePermissionResponse(status: .denied, canAskAgain: false)
    }
  }

  func getPermission() throws -> any Promise<NativePermissionResponse> {
    Promise___NitroCamera__NativePermissionResponse.resolved(with: Self.current)
  }

  func requestPermission() throws -> any Promise<NativePermissionResponse> {
    guard Bundle.main.object(forInfoDictionaryKey: "NSCameraUsageDescription") != nil else {
      // iOS ends the app if it prompts without one.
      throw RuntimeError(
        "This app's Info.plist has no NSCameraUsageDescription, which iOS requires before asking for the camera."
      )
    }
    if AVCaptureDevice.authorizationStatus(for: .video) != .notDetermined {
      return Promise___NitroCamera__NativePermissionResponse.resolved(with: Self.current)
    }
    if let pendingRequest { return pendingRequest }
    let promise = Promise___NitroCamera__NativePermissionResponse.pending()
    pendingRequest = promise
    AVCaptureDevice.requestAccess(for: .video) { _ in
      DispatchQueue.main.async { [weak self] in
        self?.pendingRequest = nil
        promise.resolve(result: Self.current)
      }
    }
    return promise
  }
}
