package com.er4.call

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PointF
import android.graphics.drawable.GradientDrawable
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import org.json.JSONArray
import org.json.JSONObject

data class Stroke(val color: Int, val width: Float, val points: MutableList<PointF> = mutableListOf())

/**
 * A transparent layer that floats above whatever app is on screen, so the person sharing the
 * whole screen can draw on it. Strokes leave as normalised points through [onStroke].
 */
@SuppressLint("ViewConstructor")
class DrawView(ctx: Context) : View(ctx) {
    val strokes = ArrayList<Stroke>()
    private var current: Stroke? = null
    var penColor: Int = Ui.TEAL
    var penWidth: Float = 6f
    var drawingEnabled: Boolean = true
    var onStrokeDone: ((Stroke) -> Unit)? = null

    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }

    override fun onDraw(canvas: Canvas) {
        for (s in strokes) drawStroke(canvas, s)
        current?.let { drawStroke(canvas, it) }
    }

    private fun drawStroke(canvas: Canvas, s: Stroke) {
        if (s.points.size < 2) {
            s.points.firstOrNull()?.let {
                paint.color = s.color
                paint.strokeWidth = s.width
                canvas.drawPoint(it.x, it.y, paint)
            }
            return
        }
        val path = Path()
        path.moveTo(s.points[0].x, s.points[0].y)
        for (i in 1 until s.points.size) path.lineTo(s.points[i].x, s.points[i].y)
        paint.color = s.color
        paint.strokeWidth = s.width
        canvas.drawPath(path, paint)
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (!drawingEnabled) return false
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                current = Stroke(penColor, penWidth).apply { points.add(PointF(event.x, event.y)) }
                invalidate()
            }
            MotionEvent.ACTION_MOVE -> {
                current?.points?.add(PointF(event.x, event.y))
                invalidate()
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                val done = current
                current = null
                if (done != null && done.points.isNotEmpty()) {
                    strokes.add(done)
                    onStrokeDone?.invoke(done)
                }
                invalidate()
            }
        }
        return true
    }

    fun clearAll() {
        strokes.clear()
        invalidate()
    }
}

/** The remote side: draws the strokes someone else sent, scaled to this view. */
class StrokeLayerView(ctx: Context) : View(ctx) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val strokes = ArrayList<Stroke>()
    private val normalized = ArrayList<Boolean>()

    fun add(stroke: Stroke, isNormalized: Boolean) {
        strokes.add(stroke)
        normalized.add(isNormalized)
        invalidate()
    }

    fun clearAll() {
        strokes.clear()
        normalized.clear()
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        for (i in strokes.indices) {
            val s = strokes[i]
            val norm = normalized[i]
            if (s.points.size < 2) continue
            val path = Path()
            val first = s.points[0]
            path.moveTo(if (norm) first.x * width else first.x, if (norm) first.y * height else first.y)
            for (k in 1 until s.points.size) {
                val p = s.points[k]
                path.lineTo(if (norm) p.x * width else p.x, if (norm) p.y * height else p.y)
            }
            paint.color = s.color
            paint.strokeWidth = s.width
            canvas.drawPath(path, paint)
        }
    }
}

class AnnotationOverlay(
    private val activity: android.app.Activity,
    private val defaultPenColor: Int,
    private val onStroke: (JSONObject) -> Unit,
    private val onCleared: () -> Unit,
    private val onClosed: () -> Unit,
) {
    private val wm: WindowManager = activity.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private var toolbar: LinearLayout? = null
    private var layer: DrawView? = null
    private var toolbarParams: WindowManager.LayoutParams? = null
    private var layerParams: WindowManager.LayoutParams? = null

    companion object {
        private val PALETTE = intArrayOf(
            Color.parseColor("#2dd4bf"),
            Color.parseColor("#d4b26a"),
            Color.parseColor("#ffffff"),
            Color.parseColor("#ef4444"),
        )
        fun canDrawOver(activity: android.app.Activity): Boolean = Settings.canDrawOverlays(activity)
    }

    fun show() {
        if (layer != null) return
        val ctx = activity
        val draw = DrawView(ctx)
        draw.penColor = defaultPenColor
        draw.onStrokeDone = { stroke -> onStroke(strokeToJson(stroke, draw.width, draw.height)) }
        layer = draw

        val layerLp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            android.graphics.PixelFormat.TRANSLUCENT,
        )
        layerParams = layerLp
        wm.addView(draw, layerLp)

        val bar = LinearLayout(ctx)
        bar.orientation = LinearLayout.HORIZONTAL
        bar.gravity = Gravity.CENTER_VERTICAL
        bar.background = GradientDrawable().apply {
            cornerRadius = Ui.dp(ctx, 24).toFloat()
            setColor(Color.parseColor("#cc10131a"))
            setStroke(Ui.dp(ctx, 1), Ui.BORDER)
        }
        bar.setPadding(Ui.dp(ctx, 8), Ui.dp(ctx, 6), Ui.dp(ctx, 8), Ui.dp(ctx, 6))

        val pen = toolbarButton(ctx, R.drawable.ic_artist_palette, Ui.TEAL)
        pen.setOnClickListener {
            draw.drawingEnabled = !draw.drawingEnabled
            pen.background = Ui.circle(ctx, if (draw.drawingEnabled) Ui.TEAL else Ui.CARD_SOFT, Ui.BORDER)
        }
        bar.addView(pen)

        for (c in PALETTE) {
            val dot = View(ctx)
            dot.background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(c)
                setStroke(Ui.dp(ctx, 1), Color.parseColor("#33ffffff"))
            }
            val lp = LinearLayout.LayoutParams(Ui.dp(ctx, 22), Ui.dp(ctx, 22))
            lp.marginStart = Ui.dp(ctx, 6)
            dot.setOnClickListener { draw.penColor = c }
            bar.addView(dot, lp)
        }

        val clear = toolbarButton(ctx, R.drawable.ic_cross_mark, Color.WHITE)
        clear.setOnClickListener {
            draw.clearAll()
            onCleared()
        }
        bar.addView(clear)

        val close = toolbarButton(ctx, R.drawable.ic_bell_with_slash, Color.WHITE)
        close.setOnClickListener {
            hide()
            onClosed()
        }
        bar.addView(close)

        val barLp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            android.graphics.PixelFormat.TRANSLUCENT,
        )
        barLp.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        barLp.y = Ui.dp(ctx, 96)
        toolbarParams = barLp
        toolbar = bar
        wm.addView(bar, barLp)
    }

    fun hide() {
        toolbar?.let { runCatching { wm.removeView(it) } }
        layer?.let { runCatching { wm.removeView(it) } }
        toolbar = null
        layer = null
    }

    fun isShown(): Boolean = layer != null

    /** Every stroke so far, normalised, so someone joining late sees the same drawing. */
    fun history(): JSONArray {
        val out = JSONArray()
        val view = layer ?: return out
        val w = view.width
        val h = view.height
        if (w == 0 || h == 0) return out
        for (stroke in view.strokes) out.put(strokeToJson(stroke, w, h))
        return out
    }

    private fun toolbarButton(ctx: Context, icon: Int, tint: Int): ImageView {
        val iv = ImageView(ctx)
        iv.setImageResource(icon)
        iv.setColorFilter(tint)
        iv.setPadding(Ui.dp(ctx, 10), Ui.dp(ctx, 10), Ui.dp(ctx, 10), Ui.dp(ctx, 10))
        iv.background = Ui.circle(ctx, Ui.CARD_SOFT, Ui.BORDER)
        val lp = LinearLayout.LayoutParams(Ui.dp(ctx, 44), Ui.dp(ctx, 44))
        lp.marginStart = Ui.dp(ctx, 6)
        iv.layoutParams = lp
        return iv
    }

    private fun strokeToJson(stroke: Stroke, w: Int, h: Int): JSONObject {
        val arr = JSONArray()
        val step = if (stroke.points.size > 120) stroke.points.size / 120 else 1
        var i = 0
        while (i < stroke.points.size) {
            val p = stroke.points[i]
            arr.put(JSONArray().put(Math.round(p.x / w.toFloat() * 10000f) / 10000.0).put(Math.round(p.y / h.toFloat() * 10000f) / 10000.0))
            i += step
        }
        return JSONObject()
            .put("t", "s")
            .put("c", String.format("#%06X", 0xFFFFFF and stroke.color))
            .put("w", stroke.width)
            .put("p", arr)
    }
}
