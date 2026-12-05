package com.rupya.nativeapp.notification

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule

class OmniNotificationSyncModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "OmniNotificationSync"

  override fun initialize() {
    super.initialize()
    OmniNotificationListenerService.onNewNotificationListener = {
      emitPendingNotificationSignal()
    }
  }

  override fun invalidate() {
    OmniNotificationListenerService.onNewNotificationListener = null
    super.invalidate()
  }

  private fun emitPendingNotificationSignal() {
    if (!reactContext.hasActiveReactInstance()) return
    try {
      val payload = Arguments.createMap().apply {
        putInt("pendingCount", OmniNotificationListenerService.getPendingCount(reactContext))
      }
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(EVENT_PENDING_NOTIFICATIONS, payload)
    } catch (_: Exception) {
      // Ignore if JS catalyst instance is tearing down
    }
  }

  @ReactMethod
  fun isNotificationAccessEnabled(promise: Promise) {
    try {
      promise.resolve(OmniNotificationListenerService.isNotificationAccessEnabled(reactContext))
    } catch (e: Exception) {
      promise.reject("NOTIF_ACCESS_CHECK_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun getListenerStatus(promise: Promise) {
    try {
      OmniNotificationListenerService.requestServiceRebindIfNeeded(reactContext)
      OmniNotificationListenerService.syncActiveNotifications(reactContext)
      val map = Arguments.createMap().apply {
        putBoolean("supported", true)
        putBoolean(
          "permissionGranted",
          OmniNotificationListenerService.isNotificationAccessEnabled(reactContext)
        )
        putBoolean("serviceConnected", OmniNotificationListenerService.isServiceConnected)
        putBoolean("syncEnabled", OmniNotificationListenerService.isSyncEnabled(reactContext))
        putInt("pendingCount", OmniNotificationListenerService.getPendingCount(reactContext))
        putInt(
          "monitoredPackageCount",
          OmniNotificationListenerService.getMonitoredPackages(reactContext).size
        )
      }
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("NOTIF_STATUS_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun openNotificationAccessSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      try {
        val fallbackIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = Uri.fromParts("package", reactContext.packageName, null)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(fallbackIntent)
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("OPEN_SETTINGS_FAILED", e.message, e)
      }
    }
  }

  @ReactMethod
  fun setSyncEnabled(enabled: Boolean, promise: Promise) {
    try {
      OmniNotificationListenerService.setSyncEnabled(reactContext, enabled)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SET_SYNC_ENABLED_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun setMonitoredPackages(packages: ReadableArray, promise: Promise) {
    try {
      val set = HashSet<String>()
      for (i in 0 until packages.size()) {
        val pkg = packages.getString(i)?.trim()
        if (!pkg.isNullOrEmpty()) {
          set.add(pkg)
        }
      }
      OmniNotificationListenerService.setMonitoredPackages(reactContext, set)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SET_MONITORED_PACKAGES_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun scanActiveNotificationsNow(promise: Promise) {
    consumePendingNotifications(promise)
  }

  @ReactMethod
  fun consumePendingNotifications(promise: Promise) {
    try {
      val items = OmniNotificationListenerService.consumePendingNotifications(reactContext)
      val arr = Arguments.createArray()
      for (item in items) {
        val map = Arguments.createMap().apply {
          putString("id", item.id)
          putString("packageName", item.packageName)
          putString("title", item.title)
          putString("text", item.text)
          putDouble("timestamp", item.timestamp.toDouble())
        }
        arr.pushMap(map)
      }
      promise.resolve(arr)
    } catch (e: Exception) {
      promise.reject("CONSUME_NOTIFICATIONS_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) {
    // Required for React Native NativeEventEmitter
  }

  @ReactMethod
  fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Int) {
    // Required for React Native NativeEventEmitter
  }

  companion object {
    const val EVENT_PENDING_NOTIFICATIONS = "OmniNativeNotificationPending"
  }
}
