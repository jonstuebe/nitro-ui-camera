package com.margelo.nitro.nitroui.camera

import android.content.Context
import com.margelo.nitro.core.Promise
import com.margelo.nitro.core.resolved
import com.margelo.nitro.renderer.AndroidHost

/** The camera permission, on the main Looper like the rest of the UI. */
class HybridCameraPermissions : HybridCameraPermissionsSpec() {
  // Read lazily: AndroidHost.context throws until the Activity attaches.
  private val context: Context get() = AndroidHost.context.applicationContext
  private val camera = CameraPermission { context }

  override fun getPermission(): Promise<NativePermissionResponse> = Promise.resolved(camera.current())

  override fun requestPermission(): Promise<NativePermissionResponse> = camera.request()

  companion object : HybridCameraPermissionsSpec.Companion {
    override fun constructor() = HybridCameraPermissions()
  }
}
