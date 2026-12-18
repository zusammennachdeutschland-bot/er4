package com.er4.call

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue

/** ER4 look: dark ground, thin borders, 16dp cards, gold and teal, Alexandria type. */
object Ui {
    val BG = Color.parseColor("#07080c")
    val CARD = Color.parseColor("#10131a")
    val CARD_SOFT = Color.parseColor("#161a23")
    val BORDER = Color.parseColor("#1e2430")
    val GOLD = Color.parseColor("#d4b26a")
    val TEAL = Color.parseColor("#2dd4bf")
    val TXT = Color.parseColor("#ffffff")
    val MUTED = Color.parseColor("#94a3b8")
    val DANGER = Color.parseColor("#ef4444")
    val ON_DARK = Color.parseColor("#06231f")

    fun dp(ctx: Context, value: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), ctx.resources.displayMetrics).toInt()

    fun font(ctx: Context, bold: Boolean = false): Typeface = try {
        ctx.resources.getFont(if (bold) R.font.alexandria_bold else R.font.alexandria)
    } catch (e: Exception) {
        Typeface.DEFAULT
    }

    fun card(ctx: Context, fill: Int = CARD, radiusDp: Int = 16, border: Int = BORDER): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(ctx, radiusDp).toFloat()
            setColor(fill)
            setStroke(dp(ctx, 1).coerceAtLeast(1), border)
        }

    fun circle(ctx: Context, fill: Int = CARD_SOFT, border: Int = BORDER): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(fill)
            setStroke(dp(ctx, 1).coerceAtLeast(1), border)
        }
}
