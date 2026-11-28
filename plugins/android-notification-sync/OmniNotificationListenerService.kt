package com.omniwealth.nativeapp.notification

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

data class CapturedNativeNotification(
  val id: String,
  val packageName: String,
  val title: String,
  val text: String,
  val timestamp: Long
)

/**
 * On-device Android NotificationListenerService for OmniWealth.
 * Listens exclusively to user-selected bank and e-wallet packages and buffers
 * financial mutation notifications locally in SharedPreferences — zero third-party
 * automation apps (no MacroDroid/Tasker) and zero network transmission.
 */
class OmniNotificationListenerService : NotificationListenerService() {

  override fun onListenerConnected() {
    super.onListenerConnected()
    isServiceConnected = true
  }

  override fun onListenerDisconnected() {
    isServiceConnected = false
    super.onListenerDisconnected()
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val ctx = applicationContext
    if (!isSyncEnabled(ctx)) return

    val notification = sbn.notification ?: return
    if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return
    if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

    val pkg = sbn.packageName ?: return
    if (pkg == ctx.packageName) return

    val monitored = getMonitoredPackages(ctx)
    if (!monitored.contains(pkg)) return

    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val shortText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val body = if (bigText.isNotEmpty()) bigText else shortText

    val combined = when {
      body.isEmpty() -> title
      title.isEmpty() -> body
      body.contains(title, ignoreCase = true) -> body
      else -> "$title: $body"
    }.trim()

    if (combined.length < 4) return

    // Rapid duplicate guard (within 5 seconds for identical package + text)
    val now = System.currentTimeMillis()
    val dedupKey = "$pkg|$combined"
    val lastPosted = recentPosts[dedupKey]
    if (lastPosted != null && now - lastPosted < RAPID_DEDUP_WINDOW_MS) {
      return
    }
    recentPosts[dedupKey] = now
    if (recentPosts.size > 100) {
      recentPosts.entries.removeIf { now - it.value > RAPID_DEDUP_WINDOW_MS }
    }

    val postTime = if (sbn.postTime > 0L) sbn.postTime else now
    enqueueNotification(ctx, pkg, title, combined, postTime)
    onNewNotificationListener?.invoke()
  }

  companion object {
    private const val PREFS_NAME = "omniwealth_native_notif_sync_v1"
    private const val KEY_SYNC_ENABLED = "sync_enabled"
    private const val KEY_MONITORED_PACKAGES = "monitored_packages"
    private const val KEY_PENDING_QUEUE = "pending_queue"
    private const val MAX_QUEUE_SIZE = 100
    private const val RAPID_DEDUP_WINDOW_MS = 5_000L

    private val queueLock = Any()
    private val seqCounter = AtomicInteger(0)
    private val recentPosts = ConcurrentHashMap<String, Long>()

    @Volatile
    var isServiceConnected: Boolean = false

    @Volatile
    var onNewNotificationListener: (() -> Unit)? = null

    val DEFAULT_MONITORED_PACKAGES: Set<String> = setOf(
      "com.bca",
      "com.bca.mybca.omni.android",
      "id.co.mandiri.livin",
      "id.co.bri.brimo",
      "src.com.bni",
      "id.co.bni.wondr",
      "com.jago.digitalbanking",
      "com.gojek.app",
      "com.gopay.app",
      "ovo.id",
      "id.dana",
      "com.shopee.id",
      "com.shopeepay.id"
    )

    fun isNotificationAccessEnabled(context: Context): Boolean {
      return try {
        NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
      } catch (_: Exception) {
        false
      }
    }

    fun isSyncEnabled(context: Context): Boolean {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      return prefs.getBoolean(KEY_SYNC_ENABLED, true)
    }

    fun setSyncEnabled(context: Context, enabled: Boolean) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putBoolean(KEY_SYNC_ENABLED, enabled).apply()
    }

    fun getMonitoredPackages(context: Context): Set<String> {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val saved = prefs.getStringSet(KEY_MONITORED_PACKAGES, null)
      return saved?.toSet() ?: DEFAULT_MONITORED_PACKAGES
    }

    fun setMonitoredPackages(context: Context, packages: Set<String>) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putStringSet(KEY_MONITORED_PACKAGES, HashSet(packages)).apply()
    }

    fun enqueueNotification(
      context: Context,
      packageName: String,
      title: String,
      text: String,
      timestamp: Long
    ) {
      synchronized(queueLock) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING_QUEUE, "[]") ?: "[]"
        val arr = try {
          JSONArray(raw)
        } catch (_: Exception) {
          JSONArray()
        }

        val item = JSONObject().apply {
          put("id", "nat-${timestamp}-${seqCounter.incrementAndGet()}")
          put("packageName", packageName)
          put("title", title)
          put("text", text)
          put("timestamp", timestamp)
        }
        arr.put(item)

        // Trim oldest entries if queue exceeds MAX_QUEUE_SIZE
        val bounded = if (arr.length() > MAX_QUEUE_SIZE) {
          val trimmed = JSONArray()
          val start = arr.length() - MAX_QUEUE_SIZE
          for (i in start until arr.length()) {
            trimmed.put(arr.getJSONObject(i))
          }
          trimmed
        } else {
          arr
        }

        prefs.edit().putString(KEY_PENDING_QUEUE, bounded.toString()).apply()
      }
    }

    fun getPendingCount(context: Context): Int {
      synchronized(queueLock) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING_QUEUE, "[]") ?: "[]"
        return try {
          JSONArray(raw).length()
        } catch (_: Exception) {
          0
        }
      }
    }

    fun consumePendingNotifications(context: Context): List<CapturedNativeNotification> {
      synchronized(queueLock) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING_QUEUE, "[]") ?: "[]"
        val arr = try {
          JSONArray(raw)
        } catch (_: Exception) {
          JSONArray()
        }

        if (arr.length() == 0) return emptyList()

        val result = ArrayList<CapturedNativeNotification>(arr.length())
        for (i in 0 until arr.length()) {
          val obj = arr.optJSONObject(i) ?: continue
          result.add(
            CapturedNativeNotification(
              id = obj.optString("id"),
              packageName = obj.optString("packageName"),
              title = obj.optString("title"),
              text = obj.optString("text"),
              timestamp = obj.optLong("timestamp", System.currentTimeMillis())
            )
          )
        }

        prefs.edit().putString(KEY_PENDING_QUEUE, "[]").apply()
        return result
      }
    }
  }
}
