package com.margelo.nitro.nitroui.camera

import android.Manifest
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.FragmentActivity
import com.margelo.nitro.core.Promise
import com.margelo.nitro.core.resolved
import com.margelo.nitro.renderer.AndroidHost
import java.util.UUID

/**
 * The `CAMERA` permission, asked through the Activity's result
 * registry. Android doesn't say whether a denied permission can still
 * prompt, so this tracks it the way react-native-permissions does: a denial
 * while the system wanted a rationale shown, or a second denial, means
 * "don't ask again". That's kept in SharedPreferences. Lives on the main
 * Looper.
 */
class CameraPermission(private val context: () -> Context) {
  private var pending: Promise<NativePermissionResponse>? = null
  private var launcher: ActivityResultLauncher<String>? = null

  private val prefs: SharedPreferences
    get() = context().getSharedPreferences("nitro-ui-camera.permissions", Context.MODE_PRIVATE)

  private val activity: FragmentActivity?
    get() = try {
      AndroidHost.activity
    } catch (_: IllegalStateException) {
      null
    }

  val isGranted: Boolean
    get() = context().checkSelfPermission(PERMISSION) == PackageManager.PERMISSION_GRANTED

  fun current(): NativePermissionResponse {
    if (isGranted) return NativePermissionResponse(PermissionStatus.GRANTED, true)
    val rationale = activity?.shouldShowRequestPermissionRationale(PERMISSION) ?: false
    return when (prefs.getString(PERMISSION, null)) {
      BLOCKED -> NativePermissionResponse(PermissionStatus.DENIED, rationale)
      DENIED -> NativePermissionResponse(PermissionStatus.DENIED, true)
      else ->
        if (rationale) NativePermissionResponse(PermissionStatus.DENIED, true)
        else NativePermissionResponse(PermissionStatus.UNDETERMINED, true)
    }
  }

  fun request(): Promise<NativePermissionResponse> {
    if (isGranted) return Promise.resolved(current())
    if (!declared()) {
      // Android denies an undeclared permission without showing anything.
      return Promise.rejected(
        IllegalStateException("This app's AndroidManifest.xml doesn't declare $PERMISSION, which the camera needs.")
      )
    }
    pending?.let { return it }
    val activity = activity
      ?: return Promise.rejected(IllegalStateException("There's no screen to show the permission dialog over."))
    val rationaleBefore = activity.shouldShowRequestPermissionRationale(PERMISSION)
    val promise = Promise<NativePermissionResponse>()
    pending = promise
    try {
      val registered = activity.activityResultRegistry.register(
        "nitro-ui-camera.camera.${UUID.randomUUID()}",
        ActivityResultContracts.RequestPermission()
      ) { granted -> finish(promise, granted, rationaleBefore) }
      launcher = registered
      registered.launch(PERMISSION)
    } catch (error: RuntimeException) {
      launcher?.unregister()
      launcher = null
      pending = null
      return Promise.rejected(error)
    }
    return promise
  }

  private fun finish(promise: Promise<NativePermissionResponse>, granted: Boolean, rationaleBefore: Boolean) {
    if (pending !== promise) return
    launcher?.unregister()
    launcher = null
    pending = null
    val rationaleAfter = activity?.shouldShowRequestPermissionRationale(PERMISSION) ?: false
    val before = prefs.getString(PERMISSION, null)
    val editor = prefs.edit()
    when {
      granted || isGranted -> editor.remove(PERMISSION)
      // Denied once: the system will prompt again, with a rationale first.
      rationaleAfter -> editor.putString(PERMISSION, DENIED)
      // Denied again, or "Don't ask again": the system won't prompt.
      rationaleBefore || before != null -> editor.putString(PERMISSION, BLOCKED)
      // Neither: the dialog was dismissed, which doesn't count as an answer.
      else -> {}
    }
    editor.apply()
    promise.resolve(current())
  }

  private fun declared(): Boolean {
    val ctx = context()
    val info = if (Build.VERSION.SDK_INT >= 33) {
      ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong()))
    } else {
      @Suppress("DEPRECATION")
      ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.GET_PERMISSIONS)
    }
    return info.requestedPermissions?.contains(PERMISSION) ?: false
  }

  companion object {
    const val PERMISSION = Manifest.permission.CAMERA
    private const val DENIED = "denied"
    private const val BLOCKED = "blocked"
  }
}
