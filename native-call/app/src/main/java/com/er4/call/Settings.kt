package com.er4.call

import android.content.Context

/** Small settings store: screen-share sound, pen colour, auto drawing, video quality. */
class Settings(ctx: Context) {

    private val prefs = ctx.getSharedPreferences("er4_call", Context.MODE_PRIVATE)

    var audioWithShare: Boolean
        get() = prefs.getBoolean("audio", true)
        set(value) = prefs.edit().putBoolean("audio", value).apply()

    var autoDraw: Boolean
        get() = prefs.getBoolean("autoDraw", true)
        set(value) = prefs.edit().putBoolean("autoDraw", value).apply()

    var penColor: String
        get() = prefs.getString("penColor", "#2dd4bf") ?: "#2dd4bf"
        set(value) = prefs.edit().putString("penColor", value).apply()

    /** high, medium, low */
    var quality: String
        get() = prefs.getString("quality", "high") ?: "high"
        set(value) = prefs.edit().putString("quality", value).apply()

    /** width, height, fps for the camera */
    fun cameraParams(): Triple<Int, Int, Int> = when (quality) {
        "low" -> Triple(320, 240, 15)
        "medium" -> Triple(640, 480, 24)
        else -> Triple(1280, 720, 30)
    }

    /** width, height, fps for the shared screen */
    fun screenParams(): Triple<Int, Int, Int> = when (quality) {
        "low" -> Triple(960, 540, 10)
        "medium" -> Triple(1280, 720, 15)
        else -> Triple(1920, 1080, 20)
    }
}
