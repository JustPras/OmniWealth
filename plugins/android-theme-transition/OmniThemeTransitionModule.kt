package com.omniwealth.nativeapp.theme

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RadialGradient
import android.graphics.Shader
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.View
import android.view.ViewGroup
import android.view.animation.PathInterpolator
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import kotlin.math.hypot
import kotlin.math.max

class OmniThemeTransitionModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var activeOverlay: ThemeRevealOverlayView? = null

  override fun getName(): String = "OmniThemeTransition"

  override fun invalidate() {
    val activity = reactContext.currentActivity
    if (activity != null) {
      activity.runOnUiThread { removeOverlayLocked(activity) }
    } else {
      activeOverlay = null
    }
    super.invalidate()
  }

  @ReactMethod
  fun captureSnapshot(promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null || activity.isFinishing || activity.isDestroyed) {
      promise.resolve(false)
      return
    }

    activity.runOnUiThread {
      try {
        removeOverlayLocked(activity)
        val decorView = activity.window?.decorView as? ViewGroup
        if (decorView == null || decorView.width <= 0 || decorView.height <= 0) {
          promise.resolve(false)
          return@runOnUiThread
        }

        val width = decorView.width
        val height = decorView.height
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)

        val attachOverlay = { captured: Bitmap ->
          val overlay = ThemeRevealOverlayView(activity, captured)
          overlay.layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
          )
          overlay.isClickable = false
          overlay.isFocusable = false
          decorView.addView(overlay)
          activeOverlay = overlay
          promise.resolve(true)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          PixelCopy.request(
            activity.window,
            bitmap,
            { copyResult ->
              if (copyResult == PixelCopy.SUCCESS) {
                attachOverlay(bitmap)
              } else {
                try {
                  decorView.draw(Canvas(bitmap))
                  attachOverlay(bitmap)
                } catch (_: Exception) {
                  if (!bitmap.isRecycled) bitmap.recycle()
                  promise.resolve(false)
                }
              }
            },
            Handler(Looper.getMainLooper())
          )
        } else {
          decorView.draw(Canvas(bitmap))
          attachOverlay(bitmap)
        }
      } catch (_: Exception) {
        promise.resolve(false)
      }
    }
  }

  @ReactMethod
  fun startReveal(originX: Double, originY: Double, durationMs: Double, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null || activity.isFinishing || activity.isDestroyed) {
      promise.resolve(false)
      return
    }

    activity.runOnUiThread {
      val overlay = activeOverlay
      if (overlay == null) {
        promise.resolve(false)
        return@runOnUiThread
      }

      val density = activity.resources.displayMetrics.density
      val px = (originX * density).toFloat()
      val py = (originY * density).toFloat()
      val duration = durationMs.toLong().coerceIn(250L, 1500L)

      overlay.startReveal(px, py, duration) {
        removeOverlayLocked(activity)
      }
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun cancelOverlay(promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      activeOverlay = null
      promise.resolve(true)
      return
    }

    activity.runOnUiThread {
      removeOverlayLocked(activity)
      promise.resolve(true)
    }
  }

  private fun removeOverlayLocked(activity: Activity) {
    val overlay = activeOverlay ?: return
    activeOverlay = null
    overlay.cancelAndCleanup()
    (overlay.parent as? ViewGroup)?.removeView(overlay)
  }
}

private class ThemeRevealOverlayView(
  context: Context,
  private val snapshot: Bitmap
) : View(context) {

  private val erasePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT)
  }

  private var centerX = 0f
  private var centerY = 0f
  private var currentRadius = 0f
  private var animator: ValueAnimator? = null

  init {
    setLayerType(LAYER_TYPE_HARDWARE, null)
  }

  fun startReveal(cx: Float, cy: Float, durationMs: Long, onComplete: () -> Unit) {
    animator?.cancel()
    centerX = cx
    centerY = cy

    val w = width.toFloat().coerceAtLeast(snapshot.width.toFloat())
    val h = height.toFloat().coerceAtLeast(snapshot.height.toFloat())
    val maxRadius = max(
      max(hypot(cx, cy), hypot(w - cx, cy)),
      max(hypot(cx, h - cy), hypot(w - cx, h - cy))
    )
    // Expand beyond maxRadius so the 72% solid core clears every corner completely
    val targetRadius = max(16f, maxRadius * 1.40f)

    animator = ValueAnimator.ofFloat(1f, targetRadius).apply {
      duration = durationMs
      interpolator = PathInterpolator(0.42f, 0f, 0.58f, 1f)
      addUpdateListener { anim ->
        currentRadius = anim.animatedValue as Float
        invalidate()
      }
      addListener(object : AnimatorListenerAdapter() {
        private var cancelled = false

        override fun onAnimationCancel(animation: Animator) {
          cancelled = true
        }

        override fun onAnimationEnd(animation: Animator) {
          if (!cancelled) {
            onComplete()
          }
        }
      })
      start()
    }
  }

  fun cancelAndCleanup() {
    animator?.cancel()
    animator = null
    if (!snapshot.isRecycled) {
      snapshot.recycle()
    }
  }

  override fun onDraw(canvas: Canvas) {
    if (snapshot.isRecycled) return
    canvas.drawBitmap(snapshot, 0f, 0f, null)

    if (currentRadius > 0f) {
      erasePaint.shader = RadialGradient(
        centerX,
        centerY,
        currentRadius,
        intArrayOf(
          0xFF000000.toInt(),
          0xFF000000.toInt(),
          0x99000000.toInt(),
          0x00000000
        ),
        floatArrayOf(0f, 0.72f, 0.88f, 1f),
        Shader.TileMode.CLAMP
      )
      canvas.drawCircle(centerX, centerY, currentRadius, erasePaint)
    }
  }
}
